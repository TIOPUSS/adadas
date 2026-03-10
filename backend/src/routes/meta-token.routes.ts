import { Router } from 'express';
import axios from 'axios';
import { prisma } from '../lib/prisma';
import { encrypt, decryptIfNeeded } from '../lib/crypto';
import { AuthRequest } from '../middleware/auth.middleware';
import logger from '../lib/logger';

const router = Router();
const metaTokenLogger = logger.child({ service: 'meta-token' });

router.get('/status', async (req: AuthRequest, res) => {
    try {
        if (!req.user || req.user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Apenas administradores podem verificar o token Meta' });
        }

        const tenant = await prisma.tenant.findUnique({
            where: { id: req.user.tenantId },
            select: { metaAccessToken: true, metaPhoneId: true, metaWabaId: true, metaAppSecret: true, metaAppId: true },
        });

        if (!tenant?.metaAccessToken) {
            return res.json({
                configured: false,
                valid: false,
                message: 'Nenhum token Meta configurado',
            });
        }

        let token: string | null = null;
        try {
            token = decryptIfNeeded(tenant.metaAccessToken);
        } catch {
            metaTokenLogger.warn({ tenantId: req.user.tenantId }, 'Failed to decrypt Meta token');
        }
        if (!token) {
            return res.json({
                configured: true,
                valid: false,
                message: 'Token não pôde ser decriptado',
            });
        }

        const hasPhoneId = !!tenant.metaPhoneId;

        const appId = (tenant.metaAppId ? decryptIfNeeded(tenant.metaAppId) : null) || process.env.META_APP_ID || '';
        const appSecret = (tenant.metaAppSecret ? decryptIfNeeded(tenant.metaAppSecret) : null) || process.env.META_APP_SECRET || '';

        if (!appId || !appSecret) {
            try {
                const meRes = await axios.get<any>('https://graph.facebook.com/v22.0/me', {
                    headers: { Authorization: `Bearer ${token}` },
                    timeout: 10000,
                });
                return res.json({
                    configured: true,
                    valid: true,
                    tokenType: 'unknown',
                    hasPhoneId,
                    message: hasPhoneId
                        ? 'Token válido (debug_token não disponível sem APP_ID/APP_SECRET)'
                        : 'Token válido, mas Phone Number ID não configurado',
                    user: meRes.data?.name || meRes.data?.id,
                });
            } catch (err: any) {
                const status = err.response?.status;
                return res.json({
                    configured: true,
                    valid: false,
                    message: status === 401 ? 'Token expirado ou inválido' : `Erro ao validar: ${err.message}`,
                });
            }
        }

        try {
            const debugRes = await axios.get<any>(
                `https://graph.facebook.com/v22.0/debug_token?input_token=${token}&access_token=${appId}|${appSecret}`,
                { timeout: 10000 }
            );

            const data = debugRes.data?.data;
            if (!data) {
                return res.json({ configured: true, valid: false, message: 'Resposta inválida do debug_token' });
            }

            const expiresAt = data.expires_at ? new Date(data.expires_at * 1000) : null;
            const isExpired = expiresAt ? expiresAt < new Date() : false;
            const isNeverExpires = data.expires_at === 0;

            return res.json({
                configured: true,
                valid: data.is_valid && !isExpired,
                appId: data.app_id,
                type: data.type,
                scopes: data.scopes,
                expiresAt: isNeverExpires ? null : expiresAt?.toISOString(),
                isNeverExpires,
                isExpired,
                granularScopes: data.granular_scopes,
                message: data.is_valid
                    ? (isNeverExpires ? 'Token permanente (System User)' : `Token válido até ${expiresAt?.toLocaleDateString('pt-BR')}`)
                    : 'Token inválido ou expirado',
            });
        } catch (err: any) {
            metaTokenLogger.error({ err: err.message }, 'debug_token failed');
            return res.json({
                configured: true,
                valid: false,
                message: `Erro ao verificar: ${err.response?.data?.error?.message || err.message}`,
            });
        }
    } catch (error: any) {
        metaTokenLogger.error({ err: error.message }, 'Token status check failed');
        res.status(500).json({ error: 'Erro ao verificar status do token' });
    }
});

router.post('/exchange', async (req: AuthRequest, res) => {
    try {
        if (!req.user || req.user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Apenas administradores podem trocar o token Meta' });
        }

        const tenant = await prisma.tenant.findUnique({
            where: { id: req.user.tenantId },
            select: { metaAccessToken: true, metaAppSecret: true, metaAppId: true },
        });

        if (!tenant?.metaAccessToken) {
            return res.status(400).json({ error: 'Nenhum token Meta configurado' });
        }

        const currentToken = decryptIfNeeded(tenant.metaAccessToken);
        if (!currentToken) {
            return res.status(400).json({ error: 'Token não pôde ser decriptado' });
        }

        const appId = (tenant.metaAppId ? decryptIfNeeded(tenant.metaAppId) : null) || process.env.META_APP_ID || '';
        const appSecret = (tenant.metaAppSecret ? decryptIfNeeded(tenant.metaAppSecret) : null) || process.env.META_APP_SECRET || '';

        if (!appId || !appSecret) {
            return res.status(400).json({
                error: 'App ID e App Secret são necessários para trocar o token. Configure no painel da empresa (Chaves IA > Meta).',
            });
        }

        const exchangeRes = await axios.get<any>(
            `https://graph.facebook.com/v22.0/oauth/access_token`,
            {
                params: {
                    grant_type: 'fb_exchange_token',
                    client_id: appId,
                    client_secret: appSecret,
                    fb_exchange_token: currentToken,
                },
                timeout: 15000,
            }
        );

        const newToken = exchangeRes.data?.access_token;
        const expiresIn = exchangeRes.data?.expires_in;

        if (!newToken) {
            return res.status(400).json({ error: 'Meta não retornou um novo token' });
        }

        const encryptedToken = encrypt(newToken);

        await prisma.tenant.update({
            where: { id: req.user.tenantId },
            data: { metaAccessToken: encryptedToken },
        });

        metaTokenLogger.info({ tenantId: req.user.tenantId }, 'Meta token exchanged successfully');

        const expiresAt = expiresIn
            ? new Date(Date.now() + expiresIn * 1000).toISOString()
            : null;

        res.json({
            success: true,
            message: expiresAt
                ? `Token renovado com sucesso. Expira em ${new Date(expiresAt).toLocaleDateString('pt-BR')}`
                : 'Token renovado com sucesso (permanente)',
            expiresAt,
            expiresIn,
        });
    } catch (error: any) {
        const metaError = error.response?.data?.error;
        metaTokenLogger.error({ err: metaError || error.message }, 'Token exchange failed');
        res.status(400).json({
            error: metaError?.message || 'Erro ao trocar token Meta',
            metaErrorCode: metaError?.code,
            metaErrorType: metaError?.type,
        });
    }
});

router.post('/update', async (req: AuthRequest, res) => {
    try {
        if (!req.user || req.user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Apenas administradores podem atualizar o token Meta' });
        }

        const { token } = req.body;
        if (!token || typeof token !== 'string' || token.length < 10) {
            return res.status(400).json({ error: 'Token inválido' });
        }

        try {
            const validateRes = await axios.get<any>('https://graph.facebook.com/v22.0/me', {
                headers: { Authorization: `Bearer ${token}` },
                timeout: 10000,
            });
            if (!validateRes.data?.id) {
                return res.status(400).json({ error: 'Token fornecido não retornou dados válidos' });
            }
        } catch (err: any) {
            const status = err.response?.status;
            if (status === 401 || status === 400) {
                return res.status(400).json({ error: 'Token fornecido é inválido ou expirado' });
            }
            return res.status(502).json({ error: 'Não foi possível validar o token junto à Meta. Tente novamente.' });
        }

        const encryptedToken = encrypt(token);

        await prisma.tenant.update({
            where: { id: req.user.tenantId },
            data: { metaAccessToken: encryptedToken },
        });

        metaTokenLogger.info({ tenantId: req.user.tenantId }, 'Meta token updated manually');

        res.json({
            success: true,
            message: 'Token Meta atualizado com sucesso',
        });
    } catch (error: any) {
        metaTokenLogger.error({ err: error.message }, 'Token update failed');
        res.status(500).json({ error: 'Erro ao atualizar token' });
    }
});

export default router;
