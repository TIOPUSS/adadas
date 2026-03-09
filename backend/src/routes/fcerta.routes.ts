import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { fcertaApiService } from '../services/fcerta-api.service';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import logger from '../lib/logger';

const router = Router();
const fcRouteLogger = logger.child({ route: 'fcerta' });

function isAdmin(user: any): user is { userId: string; tenantId: string; role: string } {
  return !!user && user.role?.toUpperCase() === 'ADMIN';
}

router.get('/config', async (req: AuthRequest, res) => {
  const user = req.user;
  if (!isAdmin(user)) return res.status(403).json({ error: 'Admin only' });

  try {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId: user.tenantId },
      select: {
        fcApiEnabled: true,
        fcMode: true,
        fcApiBaseUrl: true,
        fcApiUsername: true,
        fcTenantId: true,
        fcAgentUrl: true,
        fcAgentApiKey: true,
        fcSyncInterval: true,
        fcAutoSyncOrders: true,
        fcStatusMapping: true,
        fcLastSyncAt: true,
        fcLastSyncStatus: true,
        fcLastSyncError: true,
        fcApiTokenExpiry: true,
      },
    });

    if (!config) {
      return res.json({
        fcApiEnabled: false,
        fcMode: 'agent',
        fcApiBaseUrl: 'https://formulacertaprodv2.fagrontech.com.br',
        fcApiUsername: '',
        fcTenantId: '',
        fcAgentUrl: '',
        fcAgentApiKey: '',
        fcSyncInterval: 5,
        fcAutoSyncOrders: true,
        fcStatusMapping: '{}',
        fcLastSyncAt: null,
        fcLastSyncStatus: '',
        fcLastSyncError: '',
        fcApiTokenExpiry: null,
      });
    }

    res.json(config);
  } catch (error: any) {
    res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.put('/config', async (req: AuthRequest, res) => {
  const user = req.user;
  if (!isAdmin(user)) return res.status(403).json({ error: 'Admin only' });

  try {
    const allowedFields = [
      'fcApiEnabled', 'fcMode', 'fcApiBaseUrl', 'fcApiUsername', 'fcApiPassword',
      'fcTenantId', 'fcAgentUrl', 'fcAgentApiKey',
      'fcSyncInterval', 'fcAutoSyncOrders', 'fcStatusMapping',
    ];

    const data: any = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) data[field] = req.body[field];
    }

    if (data.fcApiPassword !== undefined && data.fcApiPassword === '') {
      delete data.fcApiPassword;
    }

    if (data.fcApiUsername || data.fcApiPassword) {
      data.fcApiToken = '';
      data.fcApiTokenExpiry = null;
    }

    const config = await prisma.commercialConfig.upsert({
      where: { tenantId: user.tenantId },
      update: data,
      create: { tenantId: user.tenantId, ...data },
    });

    res.json({
      fcApiEnabled: config.fcApiEnabled,
      fcMode: config.fcMode,
      fcApiBaseUrl: config.fcApiBaseUrl,
      fcApiUsername: config.fcApiUsername,
      fcTenantId: config.fcTenantId,
      fcAgentUrl: config.fcAgentUrl,
      fcAgentApiKey: config.fcAgentApiKey,
      fcSyncInterval: config.fcSyncInterval,
      fcAutoSyncOrders: config.fcAutoSyncOrders,
      fcStatusMapping: config.fcStatusMapping,
      fcLastSyncAt: config.fcLastSyncAt,
      fcLastSyncStatus: config.fcLastSyncStatus,
      fcLastSyncError: config.fcLastSyncError,
    });
  } catch (error: any) {
    res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.post('/test-connection', async (req: AuthRequest, res) => {
  const user = req.user;
  if (!isAdmin(user)) return res.status(403).json({ error: 'Admin only' });

  try {
    const result = await fcertaApiService.testConnection(user.tenantId);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: sanitizeErrorMessage(error),
      authenticated: false,
      tenantValid: false,
    });
  }
});

router.post('/sync-order/:quoteId', async (req: AuthRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const result = await fcertaApiService.syncOrderToFC(user.tenantId, req.params.quoteId);
    res.json(result);
  } catch (error: any) {
    fcRouteLogger.error({ error: error.message, quoteId: req.params.quoteId }, 'Sync order failed');
    res.status(500).json({ success: false, error: sanitizeErrorMessage(error) });
  }
});

router.post('/retry-failed', async (req: AuthRequest, res) => {
  const user = req.user;
  if (!isAdmin(user)) return res.status(403).json({ error: 'Admin only' });

  try {
    const result = await fcertaApiService.retryFailedSyncs(user.tenantId);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.post('/check-status', async (req: AuthRequest, res) => {
  const user = req.user;
  if (!isAdmin(user)) return res.status(403).json({ error: 'Admin only' });

  try {
    const updated = await fcertaApiService.checkOrderStatusUpdates(user.tenantId);
    res.json({ updated, message: `${updated} pedido(s) atualizado(s)` });
  } catch (error: any) {
    res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get('/orders', async (req: AuthRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const quotes = await prisma.quote.findMany({
      where: {
        tenantId: user.tenantId,
        fcOrderId: { not: '' },
      },
      select: {
        id: true,
        fcOrderId: true,
        fcOrderStatus: true,
        fcSyncedAt: true,
        fcSyncError: true,
        orderTotal: true,
        orderStatus: true,
        paymentStatus: true,
        createdAt: true,
        contact: { select: { name: true, pushName: true, remoteJid: true } },
      },
      orderBy: { fcSyncedAt: 'desc' },
      take: 50,
    });
    res.json(quotes);
  } catch (error: any) {
    res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get('/pending-sync', async (req: AuthRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const quotes = await prisma.quote.findMany({
      where: {
        tenantId: user.tenantId,
        paymentStatus: { in: ['received', 'confirmed'] },
        fcOrderId: '',
        orderStatus: { notIn: ['cancelled'] },
      },
      select: {
        id: true,
        orderTotal: true,
        orderStatus: true,
        fcSyncError: true,
        fcOrderStatus: true,
        createdAt: true,
        contact: { select: { name: true, pushName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(quotes);
  } catch (error: any) {
    res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get('/reference-prices', async (req: AuthRequest, res) => {
  const user = req.user;
  if (!isAdmin(user)) return res.status(403).json({ error: 'Admin only' });

  try {
    const limit = parseInt(String(req.query.limit)) || 100;
    const data = await fcertaApiService.referencePrices(user.tenantId, limit);
    res.json(data);
  } catch (error: any) {
    fcRouteLogger.error({ error: error.message }, 'Reference prices route error');
    res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.post('/simulate-quote', async (req: AuthRequest, res) => {
  const user = req.user;
  if (!isAdmin(user)) return res.status(403).json({ error: 'Admin only' });

  try {
    const { compounds, volume, formType } = req.body;
    if (!compounds || !Array.isArray(compounds) || compounds.length === 0) {
      return res.status(400).json({ error: 'Envie compounds: [{name, dose, unit}], volume' });
    }
    const data = await fcertaApiService.simulateQuote(user.tenantId, compounds, volume || 30, formType);
    res.json(data);
  } catch (error: any) {
    fcRouteLogger.error({ error: error.message }, 'Simulate quote route error');
    res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

export default router;
