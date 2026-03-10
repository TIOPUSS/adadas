import axios from 'axios';
import { Server } from 'socket.io';
import { prisma } from '../lib/prisma';
import { encrypt, decryptIfNeeded } from '../lib/crypto';
import logger from '../lib/logger';

const refreshLogger = logger.child({ service: 'meta-token-refresh' });

const RENEW_THRESHOLD_DAYS = 15;
const ALERT_THRESHOLD_DAYS = 7;
const META_GRAPH_URL = 'https://graph.facebook.com/v22.0';

interface DebugTokenResult {
  valid: boolean;
  expiresAt: Date | null;
  neverExpires: boolean;
  daysRemaining: number | null;
}

async function debugToken(token: string, appId: string, appSecret: string): Promise<DebugTokenResult> {
  const res = await axios.get<any>(
    `${META_GRAPH_URL}/debug_token?input_token=${token}&access_token=${appId}|${appSecret}`,
    { timeout: 15000 },
  );

  const data = res.data?.data;
  if (!data) {
    throw new Error('Resposta inválida do debug_token');
  }

  const neverExpires = data.expires_at === 0;
  const expiresAt = data.expires_at ? new Date(data.expires_at * 1000) : null;
  const daysRemaining = expiresAt
    ? Math.floor((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;

  return {
    valid: !!data.is_valid,
    expiresAt,
    neverExpires,
    daysRemaining,
  };
}

async function exchangeToken(currentToken: string, appId: string, appSecret: string): Promise<{ newToken: string; expiresIn: number | null }> {
  const res = await axios.get<any>(`${META_GRAPH_URL}/oauth/access_token`, {
    params: {
      grant_type: 'fb_exchange_token',
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: currentToken,
    },
    timeout: 15000,
  });

  const newToken = res.data?.access_token;
  if (!newToken) {
    throw new Error('Meta não retornou um novo token');
  }

  return {
    newToken,
    expiresIn: res.data?.expires_in ?? null,
  };
}

export async function refreshAllTenantTokens(io?: Server): Promise<void> {
  refreshLogger.info('Iniciando verificação de tokens Meta de todos os tenants');

  const globalAppId = process.env.META_APP_ID || '';
  const globalAppSecret = process.env.META_APP_SECRET || '';

  const tenants = await prisma.tenant.findMany({
    where: {
      active: true,
      whatsappProvider: 'meta',
      metaAccessToken: { not: null },
    },
    select: {
      id: true,
      name: true,
      metaAccessToken: true,
      metaAppSecret: true,
      metaAppId: true,
    },
  });

  refreshLogger.info({ count: tenants.length }, 'Tenants com Meta token encontrados');

  for (const tenant of tenants) {
    try {
      const effectiveAppId = (tenant.metaAppId ? decryptIfNeeded(tenant.metaAppId) : null) || globalAppId;
      const effectiveAppSecret = (tenant.metaAppSecret ? decryptIfNeeded(tenant.metaAppSecret) : null) || globalAppSecret;

      if (!effectiveAppId || !effectiveAppSecret) {
        refreshLogger.warn({ tenantId: tenant.id, tenantName: tenant.name }, 'Tenant sem metaAppId/metaAppSecret configurados — refresh de token ignorado');
        continue;
      }

      await processTenantToken(tenant, effectiveAppId, effectiveAppSecret, io);
    } catch (err: any) {
      refreshLogger.error({ tenantId: tenant.id, tenantName: tenant.name, error: err.message }, 'Erro ao processar token do tenant');
    }
  }

  refreshLogger.info('Verificação de tokens Meta concluída');
}

async function processTenantToken(
  tenant: { id: string; name: string; metaAccessToken: string | null; metaAppSecret: string | null; metaAppId?: string | null },
  appId: string,
  appSecret: string,
  io?: Server,
): Promise<void> {
  const token = decryptIfNeeded(tenant.metaAccessToken);
  if (!token) {
    refreshLogger.warn({ tenantId: tenant.id }, 'Token não pôde ser decriptado');
    return;
  }

  const debug = await debugToken(token, appId, appSecret);

  if (debug.neverExpires) {
    refreshLogger.info({ tenantId: tenant.id, tenantName: tenant.name }, 'Token permanente (System User) — sem necessidade de renovação');
    return;
  }

  if (!debug.valid) {
    refreshLogger.warn({ tenantId: tenant.id, tenantName: tenant.name }, 'Token inválido/expirado — renovação automática não é possível');
    if (io) {
      io.to(`tenant:${tenant.id}`).emit('metaTokenExpiringSoon', {
        tenantId: tenant.id,
        daysRemaining: 0,
        message: 'Token Meta expirado ou inválido. É necessário configurar um novo token manualmente.',
        expired: true,
      });
    }
    return;
  }

  if (debug.daysRemaining === null) {
    refreshLogger.warn({ tenantId: tenant.id }, 'Não foi possível determinar a expiração do token');
    return;
  }

  refreshLogger.info({ tenantId: tenant.id, tenantName: tenant.name, daysRemaining: debug.daysRemaining }, 'Status do token verificado');

  if (debug.daysRemaining <= RENEW_THRESHOLD_DAYS) {
    try {
      const { newToken, expiresIn } = await exchangeToken(token, appId, appSecret);
      const encryptedToken = encrypt(newToken);

      await prisma.tenant.update({
        where: { id: tenant.id },
        data: { metaAccessToken: encryptedToken },
      });

      const newExpiresAt = expiresIn
        ? new Date(Date.now() + expiresIn * 1000).toLocaleDateString('pt-BR')
        : 'permanente';

      refreshLogger.info(
        { tenantId: tenant.id, tenantName: tenant.name, daysRemaining: debug.daysRemaining, newExpiresAt },
        'Token Meta renovado automaticamente com sucesso',
      );
    } catch (err: any) {
      refreshLogger.error(
        { tenantId: tenant.id, tenantName: tenant.name, daysRemaining: debug.daysRemaining, error: err.message },
        'Falha ao renovar token automaticamente',
      );

      if (debug.daysRemaining <= ALERT_THRESHOLD_DAYS && io) {
        io.to(`tenant:${tenant.id}`).emit('metaTokenExpiringSoon', {
          tenantId: tenant.id,
          daysRemaining: debug.daysRemaining,
          message: `Token Meta expira em ${debug.daysRemaining} dia(s) e a renovação automática falhou. Renove manualmente no painel.`,
          expired: false,
        });
        refreshLogger.info({ tenantId: tenant.id, daysRemaining: debug.daysRemaining }, 'Alerta Socket.IO enviado para o tenant');
      }
    }
  }
}
