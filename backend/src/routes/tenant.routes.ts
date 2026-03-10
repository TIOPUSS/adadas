import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { tenantUpdateSchema, tenantSettingsSchema, testAiSchema } from '../schemas/routes.schema';
import { encrypt, decryptIfNeeded } from '../lib/crypto';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads', 'logos');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const logoStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.png';
        cb(null, `${uuidv4()}${ext}`);
    },
});

const logoUpload = multer({
    storage: logoStorage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
        if (allowed.includes(file.mimetype)) cb(null, true);
        else cb(new Error('Apenas PNG, JPG, WEBP ou SVG são aceitos'));
    },
});

const router = Router();

router.get('/', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    try {
        const tenant = await prisma.tenant.findUnique({
            where: { id: user.tenantId },
            select: { id: true, name: true, slug: true, phone: true, logoUrl: true, active: true, whatsappProvider: true, tenantType: true, createdAt: true },
        });
        res.json(tenant);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/', validate({ body: tenantUpdateSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    const { name, phone, logoUrl, whatsappProvider } = req.body;
    try {
        const data: any = {};
        if (name !== undefined) data.name = name;
        if (phone !== undefined) data.phone = phone;
        if (logoUrl !== undefined) data.logoUrl = logoUrl;
        if (whatsappProvider !== undefined && ['meta', 'baileys'].includes(whatsappProvider)) {
            data.whatsappProvider = whatsappProvider;
        }
        const tenant = await prisma.tenant.update({
            where: { id: user.tenantId },
            data,
        });
        res.json(tenant);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

function deleteOldLogo(urlPath: string | null | undefined) {
    if (!urlPath) return;
    try {
        const filename = path.basename(urlPath);
        const filepath = path.join(UPLOADS_DIR, filename);
        if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
    } catch { }
}

router.post('/upload-logo', logoUpload.single('logo'), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado' });
    try {
        const existing = await prisma.tenant.findUnique({ where: { id: user.tenantId }, select: { logoUrl: true } });
        if (existing?.logoUrl?.includes('/uploads/logos/')) deleteOldLogo(existing.logoUrl);
        const logoUrl = `/uploads/logos/${req.file.filename}`;
        await prisma.tenant.update({ where: { id: user.tenantId }, data: { logoUrl } });
        res.json({ logoUrl });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/upload-sidebar-logo', logoUpload.single('logo'), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado' });
    try {
        const existing = await prisma.tenant.findUnique({ where: { id: user.tenantId }, select: { sidebarLogoUrl: true } });
        if (existing?.sidebarLogoUrl?.includes('/uploads/logos/')) deleteOldLogo(existing.sidebarLogoUrl);
        const sidebarLogoUrl = `/uploads/logos/${req.file.filename}`;
        await prisma.tenant.update({ where: { id: user.tenantId }, data: { sidebarLogoUrl } });
        res.json({ sidebarLogoUrl });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/upload-sidebar-logo', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const existing = await prisma.tenant.findUnique({ where: { id: user.tenantId }, select: { sidebarLogoUrl: true } });
        if (existing?.sidebarLogoUrl?.includes('/uploads/logos/')) deleteOldLogo(existing.sidebarLogoUrl);
        await prisma.tenant.update({ where: { id: user.tenantId }, data: { sidebarLogoUrl: null } });
        res.json({ ok: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

function maskKey(key: string | null | undefined): string {
    if (!key) return '';
    try {
        const decrypted = decryptIfNeeded(key) || '';
        if (!decrypted) return '';
        if (decrypted.length <= 8) return '••••••••';
        return decrypted.substring(0, 4) + '••••••••' + decrypted.substring(decrypted.length - 4);
    } catch {
        return '••••••••';
    }
}

function hasKey(key: string | null | undefined): boolean {
    if (!key) return false;
    try {
        const decrypted = decryptIfNeeded(key);
        return !!decrypted && decrypted.length > 0;
    } catch {
        return false;
    }
}

function encryptIfNew(value: string | undefined | null, field: string): string | null | undefined {
    if (value === undefined) return undefined;
    if (value === null || value === '') return null;
    if (value.includes('••')) return undefined;
    return encrypt(value);
}

router.get('/settings', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const tenant = await prisma.tenant.findUnique({
            where: { id: user.tenantId },
            select: {
                id: true, name: true,
                googleApiKey: true, openaiApiKey: true, groqApiKey: true,
                llmProvider: true, llmFallback: true,
                metaAccessToken: true, metaPhoneId: true, metaWabaId: true,
                metaVerifyToken: true, metaAppSecret: true, metaAppId: true, whatsappProvider: true,
                timezone: true,
            },
        });
        const commercialConfig = await prisma.commercialConfig.findUnique({
            where: { tenantId: user.tenantId },
            select: {
                paymentGatewayProvider: true, paymentGatewayApiKey: true,
                paymentGatewaySecret: true, paymentGatewaySandbox: true,
                paymentWebhookSecret: true,
            },
        });
        res.json({
            ai: {
                googleApiKey: maskKey(tenant?.googleApiKey),
                openaiApiKey: maskKey(tenant?.openaiApiKey),
                groqApiKey: maskKey(tenant?.groqApiKey),
                llmProvider: tenant?.llmProvider || 'gemini',
                llmFallback: tenant?.llmFallback || 'openai',
                hasGoogleKey: hasKey(tenant?.googleApiKey),
                hasOpenaiKey: hasKey(tenant?.openaiApiKey),
                hasGroqKey: hasKey(tenant?.groqApiKey),
            },
            whatsapp: {
                provider: tenant?.whatsappProvider || 'meta',
                metaAccessToken: maskKey(tenant?.metaAccessToken),
                metaPhoneId: tenant?.metaPhoneId || '',
                metaWabaId: tenant?.metaWabaId || '',
                metaVerifyToken: maskKey(tenant?.metaVerifyToken),
                metaAppSecret: maskKey(tenant?.metaAppSecret),
                metaAppId: maskKey(tenant?.metaAppId),
                hasAccessToken: hasKey(tenant?.metaAccessToken),
                hasAppSecret: hasKey(tenant?.metaAppSecret),
                hasVerifyToken: hasKey(tenant?.metaVerifyToken),
                hasAppId: hasKey(tenant?.metaAppId),
            },
            payment: {
                provider: commercialConfig?.paymentGatewayProvider || 'manual',
                apiKey: maskKey(commercialConfig?.paymentGatewayApiKey),
                secret: maskKey(commercialConfig?.paymentGatewaySecret),
                webhookSecret: maskKey(commercialConfig?.paymentWebhookSecret),
                sandbox: commercialConfig?.paymentGatewaySandbox ?? true,
                hasApiKey: hasKey(commercialConfig?.paymentGatewayApiKey),
                hasSecret: hasKey(commercialConfig?.paymentGatewaySecret),
            },
            timezone: tenant?.timezone || 'America/Sao_Paulo',
        });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/settings', validate({ body: tenantSettingsSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const { ai, whatsapp, payment, timezone } = req.body;

        if (ai) {
            const tenantData: any = {};
            const googleKey = encryptIfNew(ai.googleApiKey, 'googleApiKey');
            if (googleKey !== undefined) tenantData.googleApiKey = googleKey;
            const openaiKey = encryptIfNew(ai.openaiApiKey, 'openaiApiKey');
            if (openaiKey !== undefined) tenantData.openaiApiKey = openaiKey;
            const groqKey = encryptIfNew(ai.groqApiKey, 'groqApiKey');
            if (groqKey !== undefined) tenantData.groqApiKey = groqKey;
            if (ai.llmProvider !== undefined) tenantData.llmProvider = ai.llmProvider;
            if (ai.llmFallback !== undefined) tenantData.llmFallback = ai.llmFallback;

            if (Object.keys(tenantData).length > 0) {
                await prisma.tenant.update({
                    where: { id: user.tenantId },
                    data: tenantData,
                });
            }
        }

        if (whatsapp) {
            const waData: any = {};
            if (whatsapp.provider !== undefined && ['meta', 'baileys'].includes(whatsapp.provider)) {
                waData.whatsappProvider = whatsapp.provider;
            }
            const accessToken = encryptIfNew(whatsapp.metaAccessToken, 'metaAccessToken');
            if (accessToken !== undefined) waData.metaAccessToken = accessToken;
            if (whatsapp.metaPhoneId !== undefined) waData.metaPhoneId = whatsapp.metaPhoneId || null;
            if (whatsapp.metaWabaId !== undefined) waData.metaWabaId = whatsapp.metaWabaId || null;
            const verifyToken = encryptIfNew(whatsapp.metaVerifyToken, 'metaVerifyToken');
            if (verifyToken !== undefined) waData.metaVerifyToken = verifyToken;
            const appSecret = encryptIfNew(whatsapp.metaAppSecret, 'metaAppSecret');
            if (appSecret !== undefined) waData.metaAppSecret = appSecret;
            const appId = encryptIfNew(whatsapp.metaAppId, 'metaAppId');
            if (appId !== undefined) waData.metaAppId = appId;

            if (Object.keys(waData).length > 0) {
                await prisma.tenant.update({
                    where: { id: user.tenantId },
                    data: waData,
                });
            }
        }

        if (payment) {
            const payData: any = {};
            if (payment.provider !== undefined) payData.paymentGatewayProvider = payment.provider;
            const payApiKey = encryptIfNew(payment.apiKey, 'paymentGatewayApiKey');
            if (payApiKey !== undefined) payData.paymentGatewayApiKey = payApiKey;
            const paySecret = encryptIfNew(payment.secret, 'paymentGatewaySecret');
            if (paySecret !== undefined) payData.paymentGatewaySecret = paySecret;
            const webhookSecret = encryptIfNew(payment.webhookSecret, 'paymentWebhookSecret');
            if (webhookSecret !== undefined) payData.paymentWebhookSecret = webhookSecret;
            if (payment.sandbox !== undefined) payData.paymentGatewaySandbox = payment.sandbox;

            if (Object.keys(payData).length > 0) {
                await prisma.commercialConfig.upsert({
                    where: { tenantId: user.tenantId },
                    update: payData,
                    create: { tenantId: user.tenantId, ...payData },
                });
            }
        }

        if (timezone !== undefined) {
            await prisma.tenant.update({
                where: { id: user.tenantId },
                data: { timezone },
            });
        }

        const updatedTenant = await prisma.tenant.findUnique({
            where: { id: user.tenantId },
            select: {
                googleApiKey: true, openaiApiKey: true, groqApiKey: true,
                llmProvider: true, llmFallback: true,
                metaAccessToken: true, metaPhoneId: true, metaWabaId: true,
                metaVerifyToken: true, metaAppSecret: true, metaAppId: true, whatsappProvider: true,
                timezone: true,
            },
        });
        const updatedCommercial = await prisma.commercialConfig.findUnique({
            where: { tenantId: user.tenantId },
            select: {
                paymentGatewayProvider: true, paymentGatewayApiKey: true,
                paymentGatewaySecret: true, paymentGatewaySandbox: true,
                paymentWebhookSecret: true,
            },
        });

        res.json({
            ai: {
                googleApiKey: maskKey(updatedTenant?.googleApiKey),
                openaiApiKey: maskKey(updatedTenant?.openaiApiKey),
                groqApiKey: maskKey(updatedTenant?.groqApiKey),
                llmProvider: updatedTenant?.llmProvider || 'gemini',
                llmFallback: updatedTenant?.llmFallback || 'openai',
                hasGoogleKey: hasKey(updatedTenant?.googleApiKey),
                hasOpenaiKey: hasKey(updatedTenant?.openaiApiKey),
                hasGroqKey: hasKey(updatedTenant?.groqApiKey),
            },
            whatsapp: {
                provider: updatedTenant?.whatsappProvider || 'meta',
                metaAccessToken: maskKey(updatedTenant?.metaAccessToken),
                metaPhoneId: updatedTenant?.metaPhoneId || '',
                metaWabaId: updatedTenant?.metaWabaId || '',
                metaVerifyToken: maskKey(updatedTenant?.metaVerifyToken),
                metaAppSecret: maskKey(updatedTenant?.metaAppSecret),
                metaAppId: maskKey(updatedTenant?.metaAppId),
                hasAccessToken: hasKey(updatedTenant?.metaAccessToken),
                hasAppSecret: hasKey(updatedTenant?.metaAppSecret),
                hasVerifyToken: hasKey(updatedTenant?.metaVerifyToken),
                hasAppId: hasKey(updatedTenant?.metaAppId),
            },
            payment: {
                provider: updatedCommercial?.paymentGatewayProvider || 'manual',
                apiKey: maskKey(updatedCommercial?.paymentGatewayApiKey),
                secret: maskKey(updatedCommercial?.paymentGatewaySecret),
                webhookSecret: maskKey(updatedCommercial?.paymentWebhookSecret),
                sandbox: updatedCommercial?.paymentGatewaySandbox ?? true,
                hasApiKey: hasKey(updatedCommercial?.paymentGatewayApiKey),
                hasSecret: hasKey(updatedCommercial?.paymentGatewaySecret),
            },
            timezone: updatedTenant?.timezone || 'America/Sao_Paulo',
        });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/settings/test-ai', validate({ body: testAiSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const { provider } = req.body;
        if (!provider || !['gemini', 'google', 'openai', 'groq'].includes(provider)) {
            return res.status(400).json({ error: 'Provedor inválido' });
        }
        const tenant = await prisma.tenant.findUnique({
            where: { id: user.tenantId },
            select: { googleApiKey: true, openaiApiKey: true, groqApiKey: true },
        });

        let apiKey = '';
        let testResult = { success: false, message: '', provider: provider || 'gemini' };

        if (provider === 'gemini' || provider === 'google') {
            apiKey = decryptIfNeeded(tenant?.googleApiKey) || process.env.GOOGLE_API_KEY || '';
            if (!apiKey) {
                return res.json({ success: false, message: 'Chave Google API não configurada', provider: 'gemini' });
            }
            try {
                const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
                testResult = { success: response.ok, message: response.ok ? 'Conexão com Gemini OK' : `Erro: ${response.status}`, provider: 'gemini' };
            } catch (e: any) {
                testResult = { success: false, message: `Erro de conexão: ${e.message}`, provider: 'gemini' };
            }
        } else if (provider === 'openai') {
            apiKey = decryptIfNeeded(tenant?.openaiApiKey) || process.env.OPENAI_API_KEY || '';
            if (!apiKey) {
                return res.json({ success: false, message: 'Chave OpenAI não configurada', provider: 'openai' });
            }
            try {
                const response = await fetch('https://api.openai.com/v1/models', {
                    headers: { 'Authorization': `Bearer ${apiKey}` },
                });
                testResult = { success: response.ok, message: response.ok ? 'Conexão com OpenAI OK' : `Erro: ${response.status}`, provider: 'openai' };
            } catch (e: any) {
                testResult = { success: false, message: `Erro de conexão: ${e.message}`, provider: 'openai' };
            }
        } else if (provider === 'groq') {
            apiKey = decryptIfNeeded(tenant?.groqApiKey) || process.env.GROQ_API_KEY || '';
            if (!apiKey) {
                return res.json({ success: false, message: 'Chave Groq não configurada', provider: 'groq' });
            }
            try {
                const response = await fetch('https://api.groq.com/openai/v1/models', {
                    headers: { 'Authorization': `Bearer ${apiKey}` },
                });
                testResult = { success: response.ok, message: response.ok ? 'Conexão com Groq OK' : `Erro: ${response.status}`, provider: 'groq' };
            } catch (e: any) {
                testResult = { success: false, message: `Erro de conexão: ${e.message}`, provider: 'groq' };
            }
        }

        res.json(testResult);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/features', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    try {
        const tenant = await prisma.tenant.findUnique({
            where: { id: user.tenantId },
            select: {
                featureBot: true,
                featureCommercial: true,
                featureFinancial: true,
                featureRag: true,
                featureFlowBuilder: true,
                featureReports: true,
                featureSla: true,
                featureTeams: true,
                featureVehicles: true,
                maxUsers: true,
                maxContacts: true,
                maxMessagesMonth: true,
                plan: true,
                planExpiresAt: true,
                tenantType: true,
            },
        });
        if (!tenant) return res.status(404).json({ error: 'Tenant não encontrado' });

        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);

        const [userCount, contactCount, messageCount] = await Promise.all([
            prisma.user.count({ where: { tenantId: user.tenantId } }),
            prisma.contact.count({ where: { tenantId: user.tenantId } }),
            prisma.message.count({ where: { tenantId: user.tenantId, timestamp: { gte: startOfMonth } } }),
        ]);

        res.json({
            featureBot: tenant.featureBot,
            featureCommercial: tenant.featureCommercial,
            featureFinancial: tenant.featureFinancial,
            featureRag: tenant.featureRag,
            featureFlowBuilder: tenant.featureFlowBuilder,
            featureReports: tenant.featureReports,
            featureSla: tenant.featureSla,
            featureTeams: tenant.featureTeams,
            featureVehicles: tenant.featureVehicles,
            tenantType: tenant.tenantType,
            plan: tenant.plan,
            planExpiresAt: tenant.planExpiresAt,
            limits: {
                maxUsers: tenant.maxUsers,
                maxContacts: tenant.maxContacts,
                maxMessagesMonth: tenant.maxMessagesMonth,
            },
            usage: {
                users: userCount,
                contacts: contactCount,
                messagesThisMonth: messageCount,
            },
        });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;

