import { env } from './config/env';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { apiLimiter } from './middleware/rate-limit.middleware';
import helmet from 'helmet';
import compression from 'compression';
import { setSocketIOForAll } from './services/whatsapp';
import { authMiddleware, verifyToken } from './middleware/auth.middleware';
import { requireFeature } from './middleware/feature.middleware';
import { prisma } from './lib/prisma';
import { sanitizeInputMiddleware } from './middleware/sanitize.middleware';
import { followupScheduler } from './services/followup-scheduler.service';
import { messageQueue } from './services/message-queue.service';
import { initializeBackgroundJobs } from './workers';
import { errorHandler } from './middleware/error.middleware';
import { requestIdMiddleware } from './middleware/request-id.middleware';
import logger from './lib/logger';

import authRoutes from './routes/auth.routes';
import whatsappWebhookRoutes from './routes/whatsapp-webhook.routes';
import whatsappRoutes from './routes/whatsapp.routes';
import adminRoutes from './routes/admin.routes';
import dashboardRoutes from './routes/dashboard.routes';
import reportsRoutes from './routes/reports.routes';
import activityRoutes from './routes/activity.routes';
import auditRoutes from './routes/audit.routes';
import contactsRoutes from './routes/contacts.routes';
import departmentsRoutes from './routes/departments.routes';
import positionsRoutes from './routes/positions.routes';
import hierarchyRoutes from './routes/hierarchy.routes';
import flowRoutes from './routes/flow.routes';
import teamRoutes from './routes/team.routes';
import presenceRoutes from './routes/presence.routes';
import botRoutes from './routes/bot.routes';
import aiAgentRoutes from './routes/ai-agent.routes';
import intentRulesRoutes from './routes/intent-rules.routes';
import knowledgeBaseRoutes from './routes/knowledge-base.routes';
import commercialRoutes from './routes/commercial.routes';
import tenantRoutes from './routes/tenant.routes';
import webhooksRoutes, { setPaymentWebhookIO } from './routes/webhooks.routes';
import botSimulatorRoutes from './routes/bot-simulator.routes';
import productsRoutes from './routes/products.routes';
import fcertaRoutes from './routes/fcerta.routes';
import superadminRoutes from './routes/superadmin.routes';
import vacanciesRoutes from './routes/vacancies.routes';
import vehiclesRoutes from './routes/vehicles.routes';
import metaTokenRoutes from './routes/meta-token.routes';
import pricingRoutes from './routes/pricing.routes';
import { fcertaPollingService } from './services/fcerta-polling.service';

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled Promise Rejection — terminating');
  process.exit(1);
});

process.on('uncaughtException', async (error) => {
  logger.fatal({ err: error }, 'Uncaught Exception');
  try { await prisma.$disconnect(); } catch { }
  process.exit(1);
});

const app = express();
const port = env.PORT;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const DEFAULT_PROVIDER = (process.env.WHATSAPP_PROVIDER || 'meta') as 'meta' | 'baileys';

app.set('trust proxy', 1);
app.use(requestIdMiddleware);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(compression());

app.use('/uploads', express.static(path.join(process.cwd(), 'uploads'), {
  maxAge: '7d',
  etag: true,
}));

app.use('/media', express.static(path.join(__dirname, '../public/media'), {
  maxAge: '1d',
  etag: true,
}));

app.get('/dl/:filename', (_req, res) => {
  const fs = require('fs');
  const fname = _req.params.filename;
  const allowed: Record<string, { dir: string; ct: string }> = {
    'install-fc.ps1': { dir: 'fc-agent/scripts/install-remoto.ps1', ct: 'text/plain; charset=utf-8' },
    'node-win.zip': { dir: 'fc-agent/node-win.zip', ct: 'application/zip' },
    'products.js': { dir: 'fc-agent/dist/routes/products.js', ct: 'application/javascript' },
    'orders.js': { dir: 'fc-agent/dist/routes/orders.js', ct: 'application/javascript' },
  };
  const entry = allowed[fname];
  if (!entry) return res.status(404).send('Not found');
  const candidates = [
    path.join(process.cwd(), entry.dir),
    path.resolve(__dirname, '..', '..', entry.dir),
  ];
  const filePath = candidates.find(f => fs.existsSync(f));
  if (filePath) {
    res.setHeader('Content-Type', entry.ct);
    res.sendFile(filePath);
  } else {
    res.status(404).send('File not found');
  }
});

app.get('/health', async (_req, res) => {
  let dbStatus = 'unknown';
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
  } catch {
    dbStatus = 'disconnected';
  }

  let queueStats = null;
  try {
    queueStats = await messageQueue.getQueueStats();
  } catch { }

  const memUsage = process.memoryUsage();

  let diskUsage = null;
  try {
    const { getMediaDiskUsage } = await import('./workers/media-cleanup.worker');
    diskUsage = await getMediaDiskUsage();
  } catch { }

  res.status(dbStatus === 'connected' ? 200 : 503).json({
    status: dbStatus === 'connected' ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    database: dbStatus,
    ai: {
      enabled: process.env.AI_AGENT_ENABLED !== 'false',
      provider: process.env.LLM_PROVIDER || 'gemini',
      fallback: process.env.LLM_FALLBACK_PROVIDER || 'none',
    },
    messageQueue: queueStats ? {
      ready: messageQueue.isReady,
      ...queueStats,
    } : { ready: false },
    memory: {
      rss: Math.round(memUsage.rss / 1024 / 1024),
      heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
      heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
    },
    disk: diskUsage,
  });
});

const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean)
  : [];

if (IS_PRODUCTION && ALLOWED_ORIGINS.length === 0) {
  logger.warn('ALLOWED_ORIGINS not set in production. Requests through the proxy (no Origin header) will work. Direct browser requests may be blocked. Set ALLOWED_ORIGINS env var for direct frontend access.');
}

function isOriginAllowed(origin: string): boolean {
  if (!IS_PRODUCTION) {
    if (origin === 'http://localhost:5000' || origin === 'http://localhost:5001' || origin === 'http://localhost:3000') return true;
    if (origin.endsWith('.replit.dev') || origin.endsWith('.repl.co') || origin.endsWith('.replit.app')) return true;
  }
  if (process.env.FRONTEND_URL && origin === process.env.FRONTEND_URL) return true;
  for (const allowed of ALLOWED_ORIGINS) {
    if (allowed.includes('*')) {
      const escaped = allowed.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      if (new RegExp('^' + escaped + '$').test(origin)) return true;
    } else if (allowed === origin) {
      return true;
    }
  }
  return false;
}

const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    if (!origin) {
      callback(null, true);
      return;
    }
    if (isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      logger.warn({ origin }, 'CORS blocked origin');
      callback(new Error('Origin not allowed by CORS'));
    }
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Setup-Token"],
  credentials: true,
};

const server = createServer(app);
const io = new Server(server, { cors: corsOptions });

// Socket.IO: autenticação e isolamento por tenant
io.use((socket, next) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) {
    // Permite conexão sem token (SuperAdmin / QR scan inicial) mas sem room de tenant
    return next();
  }
  const decoded = verifyToken(token);
  if (decoded) {
    socket.data.tenantId = decoded.tenantId;
    socket.data.userId = decoded.userId;
    socket.join(`tenant:${decoded.tenantId}`);
    logger.debug({ tenantId: decoded.tenantId, userId: decoded.userId }, '[Socket] client joined tenant room');
  } else {
    logger.warn({ socketId: socket.id }, '[Socket] invalid token — connected without tenant room');
  }
  next();
});

setSocketIOForAll(io);
setPaymentWebhookIO(io);
logger.info('WhatsApp providers initialized (multi-tenant)');

app.use(cors(corsOptions));

app.use('/whatsapp', whatsappWebhookRoutes);

app.use(express.json({
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(sanitizeInputMiddleware);

app.use('/webhook', webhooksRoutes);

app.use('/auth', authRoutes);
app.use('/superadmin', superadminRoutes);

app.get('/tenant/my-branding', authMiddleware, async (req: any, res) => {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: req.user.tenantId },
      select: {
        id: true, name: true, slug: true, logoUrl: true, sidebarLogoUrl: true,
        primaryColor: true, secondaryColor: true, accentColor: true,
        darkMode: true, favicon: true, loginBgUrl: true,
      },
    });
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant não encontrado' });
    }
    res.json({ ...tenant, faviconUrl: tenant.favicon || undefined });
  } catch {
    res.status(500).json({ error: 'Erro interno' });
  }
});

app.get('/tenant/theme/:slug', async (req, res) => {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { slug: req.params.slug },
      select: {
        id: true, name: true, slug: true, logoUrl: true, sidebarLogoUrl: true,
        primaryColor: true, secondaryColor: true, accentColor: true,
        darkMode: true, favicon: true, loginBgUrl: true, active: true,
      },
    });
    if (!tenant || !tenant.active) {
      return res.status(404).json({ error: 'Empresa não encontrada' });
    }
    res.json(tenant);
  } catch {
    res.status(500).json({ error: 'Erro interno' });
  }
});

// Using modular apiLimiter imported from middleware

app.use((req, _res, next) => {
  const start = Date.now();
  _res.on('finish', () => {
    const duration = Date.now() - start;
    if (duration > 1000 || _res.statusCode >= 400) {
      logger.info({
        method: req.method,
        url: req.url,
        status: _res.statusCode,
        duration,
        ip: req.ip,
      }, 'HTTP request');
    }
  });
  next();
});

app.use(apiLimiter);
app.use(authMiddleware);

app.use('/presence', presenceRoutes);
app.use('/whatsapp', whatsappRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/admin', adminRoutes);
app.use('/positions', positionsRoutes);
app.use('/contacts', contactsRoutes);
app.use('/departments', departmentsRoutes);
app.use('/activity', activityRoutes);
app.use('/audit', auditRoutes);
app.use('/ai-agent', aiAgentRoutes);
app.use('/bot-config', requireFeature('featureBot'), botRoutes);
app.use('/intent-rules', requireFeature('featureBot'), intentRulesRoutes);
app.use('/bot-simulator', requireFeature('featureBot'), botSimulatorRoutes);
app.use('/knowledge-base', requireFeature('featureBot'), requireFeature('featureRag'), knowledgeBaseRoutes);
app.use('/flow', requireFeature('featureFlowBuilder'), flowRoutes);
app.use('/commercial-config', requireFeature('featureCommercial'), commercialRoutes);
app.use('/quotes', requireFeature('featureCommercial'), commercialRoutes);
app.use('/products', requireFeature('featureCommercial'), productsRoutes);
app.use('/reports', requireFeature('featureReports'), reportsRoutes);
app.use('/hierarchy', requireFeature('featureTeams'), hierarchyRoutes);
app.use('/team', requireFeature('featureTeams'), teamRoutes);
app.use('/tenant', tenantRoutes);
app.use('/meta/token', metaTokenRoutes);
app.use('/vacancies', requireFeature('featureTeams'), vacanciesRoutes);
app.use('/vehicles', vehiclesRoutes);
app.use('/fcerta', fcertaRoutes);
app.use('/pricing', authMiddleware, pricingRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Rota não encontrada' });
});

app.use(errorHandler);

server.listen(port, () => {
  logger.info(`Backend running on port ${port} (default provider: ${DEFAULT_PROVIDER})`);
  initializeBackgroundJobs(io, DEFAULT_PROVIDER).catch((err: any) => {
    logger.error({ err }, 'Failed to initialize background jobs');
  });
});

async function gracefulShutdown(signal: string) {
  logger.info({ signal }, 'Shutting down gracefully');
  server.close(() => {
    logger.info('HTTP server closed');
  });
  try {
    await followupScheduler.stop();
    await messageQueue.stop();
    await fcertaPollingService.stop();
    await prisma.$disconnect();
    logger.info('Database connection closed');
  } catch (e) {
    logger.error({ err: e }, 'Error during shutdown');
  }
  process.exit(0);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
