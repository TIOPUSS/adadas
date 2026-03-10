import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma';
import { encrypt, encryptIfNeeded, decryptIfNeeded, isEncrypted } from '../lib/crypto';
import { validate } from '../middleware/validate.middleware';
import {
    SuperAdminRequest,
    superadminMiddleware,
    generateSuperAdminToken,
    logSuperAdminAction,
} from '../middleware/superadmin.middleware';
import { generateToken, generateRefreshToken } from '../middleware/auth.middleware';
import {
    superadminLoginSchema,
    superadminBootstrapSchema,
    createTenantSchema,
    updateTenantSchema,
    updateFeaturesSchema,
    updatePlanSchema,
    bootstrapAdminSchema,
} from '../schemas/superadmin.schema';
import logger from '../lib/logger';
import { clearFeatureCache } from '../middleware/feature.middleware';

const router = Router();
const saLogger = logger.child({ service: 'superadmin' });

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: process.env.NODE_ENV === 'production' ? 5 : 50,
    message: { error: 'Muitas tentativas. Tente novamente em 15 minutos.' },
});

const bootstrapLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 3,
    message: { error: 'Muitas tentativas. Tente novamente mais tarde.' },
});

const SA_LOGOS_DIR = path.resolve(process.cwd(), 'uploads', 'logos');
if (!fs.existsSync(SA_LOGOS_DIR)) fs.mkdirSync(SA_LOGOS_DIR, { recursive: true });

const saLogoStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, SA_LOGOS_DIR),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.png';
        cb(null, `${uuidv4()}${ext}`);
    },
});

const saLogoUpload = multer({
    storage: saLogoStorage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
        if (allowed.includes(file.mimetype)) cb(null, true);
        else cb(new Error('Apenas PNG, JPG, WEBP ou SVG são aceitos'));
    },
});

function saDeleteOldLogo(urlPath: string | null | undefined) {
    if (!urlPath || !urlPath.includes('/uploads/logos/')) return;
    try {
        const filename = path.basename(urlPath);
        const filepath = path.join(SA_LOGOS_DIR, filename);
        if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
    } catch { }
}

router.post('/bootstrap', bootstrapLimiter, validate({ body: superadminBootstrapSchema }), async (req, res) => {
    const setupToken = process.env.SUPERADMIN_SETUP_TOKEN || process.env.SETUP_TOKEN;
    const providedToken = req.headers['x-setup-token'] as string;

    if (!setupToken || setupToken !== providedToken) {
        saLogger.warn({ ip: req.ip }, 'Bootstrap attempt without valid setup token');
        return res.status(403).json({ error: 'Token de setup inválido' });
    }

    try {
        const existing = await prisma.superAdmin.count();
        if (existing > 0) {
            return res.status(400).json({ error: 'Superadmin já existe. Use o login.' });
        }

        const { name, email, password } = req.body;
        const hashed = await bcrypt.hash(password, 12);

        const admin = await prisma.superAdmin.create({
            data: { name, email, password: hashed },
        });

        const token = generateSuperAdminToken({ id: admin.id, email: admin.email });

        saLogger.info({ adminId: admin.id, email }, 'Superadmin bootstrap completed');

        res.status(201).json({
            id: admin.id,
            name: admin.name,
            email: admin.email,
            token,
        });
    } catch (error: any) {
        if (error.code === 'P2002') {
            return res.status(400).json({ error: 'Email já cadastrado' });
        }
        saLogger.error({ err: error }, 'Bootstrap error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.post('/login', loginLimiter, validate({ body: superadminLoginSchema }), async (req, res) => {
    const { email, password } = req.body;

    try {
        const admin = await prisma.superAdmin.findUnique({ where: { email } });

        if (!admin) {
            saLogger.warn({ email, ip: req.ip }, 'Superadmin login failed - not found');
            return res.status(401).json({ error: 'Credenciais inválidas' });
        }

        if (!admin.active) {
            return res.status(403).json({ error: 'Conta desativada' });
        }

        const isValid = await bcrypt.compare(password, admin.password);
        if (!isValid) {
            saLogger.warn({ email, ip: req.ip }, 'Superadmin login failed - wrong password');
            return res.status(401).json({ error: 'Credenciais inválidas' });
        }

        const token = generateSuperAdminToken({ id: admin.id, email: admin.email });

        await logSuperAdminAction(admin.id, 'LOGIN', null, 'Login realizado', req.ip);

        saLogger.info({ adminId: admin.id, email }, 'Superadmin login successful');

        res.json({
            id: admin.id,
            name: admin.name,
            email: admin.email,
            token,
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Login error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/check', async (_req, res) => {
    try {
        const count = await prisma.superAdmin.count();
        res.json({ hasSuperAdmin: count > 0 });
    } catch {
        res.json({ hasSuperAdmin: false });
    }
});

router.use(superadminMiddleware);

router.get('/me', async (req: SuperAdminRequest, res: Response) => {
    try {
        const admin = await prisma.superAdmin.findUnique({
            where: { id: req.superadmin!.id },
            select: { id: true, name: true, email: true, createdAt: true },
        });
        res.json(admin);
    } catch {
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/overview', async (req: SuperAdminRequest, res: Response) => {
    try {
        const [totalTenants, activeTenants, totalUsers, totalContacts, totalMessages] = await Promise.all([
            prisma.tenant.count(),
            prisma.tenant.count({ where: { active: true, blockedAt: null } }),
            prisma.user.count(),
            prisma.contact.count(),
            prisma.message.count(),
        ]);

        const recentTenants = await prisma.tenant.findMany({
            take: 5,
            orderBy: { createdAt: 'desc' },
            select: { id: true, name: true, slug: true, active: true, blockedAt: true, plan: true, createdAt: true, _count: { select: { users: true, contacts: true } } },
        });

        const tenantsWithStatus = recentTenants.map((t: any) => ({
            ...t,
            status: t.blockedAt ? 'blocked' : t.active ? 'active' : 'inactive',
        }));

        res.json({
            totalTenants,
            activeTenants,
            totalUsers,
            totalContacts,
            totalMessages,
            recentTenants: tenantsWithStatus,
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Overview error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/tenants', async (req: SuperAdminRequest, res: Response) => {
    try {
        const { search, status, plan, page = '1', limit = '20' } = req.query;
        const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
        const take = parseInt(limit as string);

        const where: any = {};
        if (search) {
            where.OR = [
                { name: { contains: search as string, mode: 'insensitive' } },
                { slug: { contains: search as string, mode: 'insensitive' } },
            ];
        }
        if (status === 'active') { where.active = true; where.blockedAt = null; }
        if (status === 'inactive') { where.active = false; }
        if (status === 'blocked') { where.blockedAt = { not: null }; }
        if (plan) where.plan = plan;

        const [tenants, total] = await Promise.all([
            prisma.tenant.findMany({
                where,
                skip,
                take,
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true, name: true, slug: true, phone: true, logoUrl: true,
                    active: true, plan: true, maxUsers: true, maxContacts: true,
                    maxMessagesMonth: true, primaryColor: true, blockedAt: true,
                    blockedReason: true, lastActivityAt: true, createdAt: true, updatedAt: true,
                    _count: { select: { users: true, contacts: true, messages: true } },
                },
            }),
            prisma.tenant.count({ where }),
        ]);

        res.json({ tenants, total, page: parseInt(page as string), limit: take });
    } catch (error: any) {
        saLogger.error({ err: error }, 'List tenants error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.post('/tenants', validate({ body: createTenantSchema }), async (req: SuperAdminRequest, res: Response) => {
    try {
        const existingSlug = await prisma.tenant.findUnique({ where: { slug: req.body.slug } });
        if (existingSlug) {
            return res.status(400).json({ error: 'Slug já está em uso' });
        }

        const createData = { ...req.body };
        if (createData.isTrial) {
            const days = createData.trialDays || 3;
            const expiry = new Date();
            expiry.setDate(expiry.getDate() + days);
            createData.planExpiresAt = expiry;
        }

        const tenant = await prisma.tenant.create({ data: createData });

        await prisma.department.create({
            data: { tenantId: tenant.id, name: 'Geral', color: '#2563EB', description: 'Departamento geral' },
        });

        await logSuperAdminAction(req.superadmin!.id, 'CREATE_TENANT', tenant.id, `Tenant criado: ${tenant.name}`, req.ip);
        saLogger.info({ tenantId: tenant.id, slug: tenant.slug }, 'Tenant created by superadmin');

        res.status(201).json(tenant);
    } catch (error: any) {
        if (error.code === 'P2002') {
            return res.status(400).json({ error: 'Slug já está em uso' });
        }
        saLogger.error({ err: error }, 'Create tenant error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/tenants/:id', async (req: SuperAdminRequest, res: Response) => {
    try {
        const tenant = await prisma.tenant.findUnique({
            where: { id: req.params.id },
            include: {
                _count: { select: { users: true, contacts: true, messages: true, departments: true, products: true } },
                botConfig: { select: { enabled: true, botName: true } },
                commercialConfig: { select: { enabled: true } },
            },
        });

        if (!tenant) {
            return res.status(404).json({ error: 'Tenant não encontrado' });
        }

        res.json(tenant);
    } catch (error: any) {
        saLogger.error({ err: error }, 'Get tenant error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.put('/tenants/:id', validate({ body: updateTenantSchema }), async (req: SuperAdminRequest, res: Response) => {
    try {
        const existing = await prisma.tenant.findUnique({ where: { id: req.params.id } });
        if (!existing) {
            return res.status(404).json({ error: 'Tenant não encontrado' });
        }

        const data = { ...req.body };
        if (data.isTrial === true && !existing.isTrial) {
            const days = data.trialDays || existing.trialDays || 3;
            const expiry = new Date();
            expiry.setDate(expiry.getDate() + days);
            data.planExpiresAt = expiry;
        } else if (data.isTrial === false) {
            data.planExpiresAt = null;
        } else if (data.planExpiresAt) {
            data.planExpiresAt = new Date(data.planExpiresAt);
        } else if (data.planExpiresAt === '') {
            data.planExpiresAt = null;
        }

        const tenant = await prisma.tenant.update({
            where: { id: req.params.id },
            data,
        });

        await logSuperAdminAction(req.superadmin!.id, 'UPDATE_TENANT', tenant.id, `Tenant atualizado: ${JSON.stringify(req.body)}`, req.ip);

        res.json(tenant);
    } catch (error: any) {
        saLogger.error({ err: error }, 'Update tenant error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.post('/tenants/:id/upload-logo', saLogoUpload.single('logo'), async (req: SuperAdminRequest, res: Response) => {
    if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado' });
    try {
        const existing = await prisma.tenant.findUnique({ where: { id: req.params.id }, select: { logoUrl: true } });
        if (!existing) return res.status(404).json({ error: 'Tenant não encontrado' });
        saDeleteOldLogo(existing.logoUrl);
        const logoUrl = `/uploads/logos/${req.file.filename}`;
        await prisma.tenant.update({ where: { id: req.params.id }, data: { logoUrl } });
        await logSuperAdminAction(req.superadmin!.id, 'UPDATE_TENANT', req.params.id, `Logo uploaded: ${logoUrl}`, req.ip);
        res.json({ logoUrl });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Upload logo error');
        res.status(500).json({ error: 'Erro ao fazer upload do logo' });
    }
});

router.patch('/tenants/:id/toggle', async (req: SuperAdminRequest, res: Response) => {
    try {
        const existing = await prisma.tenant.findUnique({ where: { id: req.params.id } });
        if (!existing) {
            return res.status(404).json({ error: 'Tenant não encontrado' });
        }

        const newActive = !existing.active;
        const tenant = await prisma.tenant.update({
            where: { id: req.params.id },
            data: {
                active: newActive,
                blockedAt: newActive ? null : new Date(),
                blockedReason: newActive ? null : (req.body.reason || 'Desativado pelo superadmin'),
            },
        });

        await logSuperAdminAction(
            req.superadmin!.id,
            newActive ? 'ACTIVATE_TENANT' : 'DEACTIVATE_TENANT',
            tenant.id,
            `Tenant ${newActive ? 'ativado' : 'desativado'}`,
            req.ip
        );

        res.json(tenant);
    } catch (error: any) {
        saLogger.error({ err: error }, 'Toggle tenant error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.patch('/tenants/:id/features', validate({ body: updateFeaturesSchema }), async (req: SuperAdminRequest, res: Response) => {
    try {
        const tenantId = req.params.id;
        const before = await prisma.tenant.findUnique({
            where: { id: tenantId },
            select: {
                featureBot: true, featureCommercial: true, featureFinancial: true,
                featureRag: true, featureFlowBuilder: true, featureReports: true,
                featureSla: true, featureTeams: true, featureBilling: true, featureVehicles: true,
            },
        });

        const tenant = await prisma.tenant.update({
            where: { id: tenantId },
            data: req.body,
        });

        clearFeatureCache(tenantId);

        const flagChanges: Array<{ flag: string; from: boolean | null; to: boolean }> = [];
        if (before) {
            for (const [flag, newVal] of Object.entries(req.body)) {
                const oldVal = (before as any)[flag];
                if (oldVal !== newVal) {
                    flagChanges.push({ flag, from: oldVal ?? null, to: newVal as boolean });
                }
            }
        }

        const auditDetails = { changes: flagChanges, fullBody: req.body };
        await logSuperAdminAction(req.superadmin!.id, 'UPDATE_FEATURES', tenantId, JSON.stringify(auditDetails), req.ip);

        if (flagChanges.length > 0) {
            saLogger.info({ tenantId, flagChanges }, 'Feature flags updated and cache cleared');
        }

        res.json(tenant);
    } catch (error: any) {
        saLogger.error({ err: error }, 'Update features error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.patch('/tenants/:id/plan', validate({ body: updatePlanSchema }), async (req: SuperAdminRequest, res: Response) => {
    try {
        const data: any = { ...req.body };
        if (data.planExpiresAt) {
            data.planExpiresAt = new Date(data.planExpiresAt);
        }

        const tenant = await prisma.tenant.update({
            where: { id: req.params.id },
            data,
        });

        await logSuperAdminAction(req.superadmin!.id, 'UPDATE_PLAN', tenant.id, JSON.stringify(req.body), req.ip);

        res.json(tenant);
    } catch (error: any) {
        saLogger.error({ err: error }, 'Update plan error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/tenants/:id/stats', async (req: SuperAdminRequest, res: Response) => {
    try {
        const tenantId = req.params.id;
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const [users, contacts, messages, departments, recentMessages] = await Promise.all([
            prisma.user.count({ where: { tenantId } }),
            prisma.contact.count({ where: { tenantId } }),
            prisma.message.count({ where: { tenantId } }),
            prisma.department.count({ where: { tenantId } }),
            prisma.message.count({ where: { tenantId, timestamp: { gte: thirtyDaysAgo } } }),
        ]);

        res.json({ users, contacts, messages, departments, recentMessages });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Tenant stats error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.post('/tenants/:id/bootstrap-admin', validate({ body: bootstrapAdminSchema }), async (req: SuperAdminRequest, res: Response) => {
    try {
        const tenant = await prisma.tenant.findUnique({ where: { id: req.params.id } });
        if (!tenant) {
            return res.status(404).json({ error: 'Tenant não encontrado' });
        }

        const { name, email, password } = req.body;

        const existingUser = await prisma.user.findFirst({
            where: { tenantId: tenant.id, email },
        });
        if (existingUser) {
            return res.status(400).json({ error: 'Email já cadastrado neste tenant' });
        }

        const hashed = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: {
                tenantId: tenant.id,
                name,
                email,
                password: hashed,
                role: 'ADMIN',
            },
        });

        await logSuperAdminAction(req.superadmin!.id, 'CREATE_ADMIN', tenant.id, `Admin criado: ${email}`, req.ip);

        res.status(201).json({
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Bootstrap admin error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.post('/tenants/:id/impersonate', async (req: SuperAdminRequest, res: Response) => {
    try {
        const tenant = await prisma.tenant.findUnique({
            where: { id: req.params.id },
            include: { users: { where: { role: 'ADMIN' }, take: 1, select: { id: true, name: true, email: true, role: true, departmentId: true, tenantId: true } } },
        });

        if (!tenant) {
            return res.status(404).json({ error: 'Tenant não encontrado' });
        }

        let adminUser = tenant.users[0];
        let autoCreated = false;

        if (!adminUser) {
            const autoEmail = `admin@${tenant.slug}.acelera-it.com`;
            const selectFields = { id: true, name: true, email: true, role: true, departmentId: true, tenantId: true };

            const existing = await prisma.user.findUnique({
                where: { tenantId_email: { tenantId: tenant.id, email: autoEmail } },
                select: selectFields,
            });

            if (existing) {
                adminUser = existing;
            } else {
                const autoPassword = uuidv4();
                const hashedPassword = await bcrypt.hash(autoPassword, 12);
                try {
                    const created = await prisma.user.create({
                        data: {
                            id: uuidv4(),
                            name: 'Administrador',
                            email: autoEmail,
                            password: hashedPassword,
                            role: 'ADMIN',
                            tenantId: tenant.id,
                        },
                        select: selectFields,
                    });
                    adminUser = created;
                    autoCreated = true;
                } catch (e: any) {
                    if (e.code === 'P2002') {
                        const raced = await prisma.user.findUnique({
                            where: { tenantId_email: { tenantId: tenant.id, email: autoEmail } },
                            select: selectFields,
                        });
                        if (!raced) throw e;
                        adminUser = raced;
                    } else {
                        throw e;
                    }
                }
            }

            if (autoCreated) {
                await logSuperAdminAction(
                    req.superadmin!.id,
                    'AUTO_CREATE_ADMIN',
                    tenant.id,
                    `Admin auto-criado (${autoEmail}) durante impersonação no tenant ${tenant.name}`,
                    req.ip
                );
                saLogger.info({ tenantId: tenant.id, userId: adminUser.id, email: autoEmail }, 'Auto-created admin for impersonation');
            }
        }

        const token = generateToken({
            id: adminUser.id,
            tenantId: adminUser.tenantId,
            role: adminUser.role,
            departmentId: adminUser.departmentId,
        });
        const refreshToken = generateRefreshToken({
            id: adminUser.id,
            tenantId: adminUser.tenantId,
        });

        await logSuperAdminAction(
            req.superadmin!.id,
            'IMPERSONATE',
            tenant.id,
            `Impersonando admin ${adminUser.email} no tenant ${tenant.name}${autoCreated ? ' (admin auto-criado)' : ''}`,
            req.ip
        );

        saLogger.info({ superadminId: req.superadmin!.id, tenantId: tenant.id, userId: adminUser.id }, 'Superadmin impersonating tenant admin');

        res.json({
            token,
            refreshToken,
            user: {
                id: adminUser.id,
                name: adminUser.name,
                email: adminUser.email,
                role: adminUser.role,
            },
            tenant: {
                id: tenant.id,
                name: tenant.name,
                slug: tenant.slug,
            },
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Impersonate error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

// ─── Key management helpers (mirror from tenant.routes) ─────────────────────
function sasMaskKey(key: string | null | undefined): string {
    if (!key) return '';
    const dec = decryptIfNeeded(key) || '';
    if (!dec) return '';
    if (dec.length <= 8) return '••••••••';
    return dec.substring(0, 4) + '••••••••' + dec.substring(dec.length - 4);
}
function sasHasKey(key: string | null | undefined): boolean {
    const dec = decryptIfNeeded(key);
    return !!dec && dec.length > 0;
}
function sasEncryptIfNew(value: string | undefined | null): string | null | undefined {
    if (value === undefined) return undefined;
    if (value === null || value === '') return null;
    if (value.includes('••')) return undefined;
    return encrypt(value);
}

router.get('/tenants/:id/keys', async (req: SuperAdminRequest, res: Response) => {
    const { id } = req.params;
    try {
        const tenant = await prisma.tenant.findUnique({
            where: { id },
            select: {
                googleApiKey: true, openaiApiKey: true, groqApiKey: true,
                llmProvider: true, llmFallback: true,
                metaAccessToken: true, metaPhoneId: true, metaWabaId: true,
                metaVerifyToken: true, metaAppSecret: true, metaAppId: true, whatsappProvider: true,
            },
        });
        if (!tenant) return res.status(404).json({ error: 'Empresa não encontrada' });

        const cc = await prisma.commercialConfig.findUnique({
            where: { tenantId: id },
            select: {
                paymentGatewayProvider: true, paymentGatewayApiKey: true,
                paymentGatewaySecret: true, paymentGatewaySandbox: true,
                paymentWebhookSecret: true,
            },
        });

        res.json({
            ai: {
                googleApiKey: sasMaskKey(tenant.googleApiKey),
                openaiApiKey: sasMaskKey(tenant.openaiApiKey),
                groqApiKey: sasMaskKey(tenant.groqApiKey),
                llmProvider: tenant.llmProvider || 'gemini',
                llmFallback: tenant.llmFallback || 'none',
                hasGoogleKey: sasHasKey(tenant.googleApiKey),
                hasOpenaiKey: sasHasKey(tenant.openaiApiKey),
                hasGroqKey: sasHasKey(tenant.groqApiKey),
            },
            whatsapp: {
                provider: tenant.whatsappProvider || 'baileys',
                metaAccessToken: sasMaskKey(tenant.metaAccessToken),
                metaPhoneId: tenant.metaPhoneId || '',
                metaWabaId: tenant.metaWabaId || '',
                metaVerifyToken: sasMaskKey(tenant.metaVerifyToken),
                metaAppSecret: sasMaskKey(tenant.metaAppSecret),
                metaAppId: sasMaskKey(tenant.metaAppId),
                hasAccessToken: sasHasKey(tenant.metaAccessToken),
                hasAppSecret: sasHasKey(tenant.metaAppSecret),
                hasVerifyToken: sasHasKey(tenant.metaVerifyToken),
                hasAppId: sasHasKey(tenant.metaAppId),
            },
            payment: {
                provider: cc?.paymentGatewayProvider || 'manual',
                apiKey: sasMaskKey(cc?.paymentGatewayApiKey),
                secret: sasMaskKey(cc?.paymentGatewaySecret),
                webhookSecret: sasMaskKey(cc?.paymentWebhookSecret),
                sandbox: cc?.paymentGatewaySandbox ?? true,
                hasApiKey: sasHasKey(cc?.paymentGatewayApiKey),
                hasSecret: sasHasKey(cc?.paymentGatewaySecret),
            },
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Error fetching tenant keys');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.put('/tenants/:id/keys', async (req: SuperAdminRequest, res: Response) => {
    const { id } = req.params;
    const { ai, whatsapp, payment } = req.body;
    try {
        const tenant = await prisma.tenant.findUnique({ where: { id }, select: { id: true } });
        if (!tenant) return res.status(404).json({ error: 'Empresa não encontrada' });

        if (ai) {
            const tData: any = {};
            const gk = sasEncryptIfNew(ai.googleApiKey);
            if (gk !== undefined) tData.googleApiKey = gk;
            const ok = sasEncryptIfNew(ai.openaiApiKey);
            if (ok !== undefined) tData.openaiApiKey = ok;
            const grok = sasEncryptIfNew(ai.groqApiKey);
            if (grok !== undefined) tData.groqApiKey = grok;
            if (ai.llmProvider) tData.llmProvider = ai.llmProvider;
            if (ai.llmFallback !== undefined) tData.llmFallback = ai.llmFallback || null;
            if (Object.keys(tData).length > 0) await prisma.tenant.update({ where: { id }, data: tData });
        }

        if (whatsapp) {
            const waData: any = {};
            if (whatsapp.provider && ['meta', 'baileys'].includes(whatsapp.provider)) waData.whatsappProvider = whatsapp.provider;
            const at = sasEncryptIfNew(whatsapp.metaAccessToken);
            if (at !== undefined) waData.metaAccessToken = at;
            if (whatsapp.metaPhoneId !== undefined) waData.metaPhoneId = whatsapp.metaPhoneId || null;
            if (whatsapp.metaWabaId !== undefined) waData.metaWabaId = whatsapp.metaWabaId || null;
            const vt = sasEncryptIfNew(whatsapp.metaVerifyToken);
            if (vt !== undefined) waData.metaVerifyToken = vt;
            const as_ = sasEncryptIfNew(whatsapp.metaAppSecret);
            if (as_ !== undefined) waData.metaAppSecret = as_;
            const ai_ = sasEncryptIfNew(whatsapp.metaAppId);
            if (ai_ !== undefined) waData.metaAppId = ai_;
            if (Object.keys(waData).length > 0) await prisma.tenant.update({ where: { id }, data: waData });
        }

        if (payment) {
            const pData: any = {};
            if (payment.provider) pData.paymentGatewayProvider = payment.provider;
            const pak = sasEncryptIfNew(payment.apiKey);
            if (pak !== undefined) pData.paymentGatewayApiKey = pak;
            const ps = sasEncryptIfNew(payment.secret);
            if (ps !== undefined) pData.paymentGatewaySecret = ps;
            const pwh = sasEncryptIfNew(payment.webhookSecret);
            if (pwh !== undefined) pData.paymentWebhookSecret = pwh;
            if (payment.sandbox !== undefined) pData.paymentGatewaySandbox = payment.sandbox;

            if (Object.keys(pData).length > 0) {
                await prisma.commercialConfig.upsert({
                    where: { tenantId: id },
                    update: pData,
                    create: { tenantId: id, ...pData },
                });
            }
        }

        await logSuperAdminAction(req.superadmin!.id, 'tenant_keys_updated', id, `Seções: ${Object.keys(req.body).join(', ')}`, req.ip);
        res.json({ ok: true });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Error saving tenant keys');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/audit', async (req: SuperAdminRequest, res: Response) => {
    try {
        const { page = '1', limit = '50', action, tenantId } = req.query;
        const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
        const take = parseInt(limit as string);

        const where: any = {};
        if (action) where.action = action;
        if (tenantId) where.tenantId = tenantId;

        const [logs, total] = await Promise.all([
            prisma.superAdminAuditLog.findMany({
                where,
                skip,
                take,
                orderBy: { createdAt: 'desc' },
                include: { admin: { select: { name: true, email: true } } },
            }),
            prisma.superAdminAuditLog.count({ where }),
        ]);

        res.json({ logs, total, page: parseInt(page as string), limit: take });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Audit log error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

// System health dashboard for SuperAdmin
router.get('/system/health', superadminMiddleware, async (_req: SuperAdminRequest, res: Response) => {
    try {
        const { messageQueue } = await import('../services/message-queue.service');
        const { getMediaDiskUsage } = await import('../workers/media-cleanup.worker');

        const [
            tenantStats,
            recentActivity,
            queueStats,
            dbCheck,
        ] = await Promise.allSettled([
            prisma.tenant.groupBy({
                by: ['active'],
                _count: { id: true },
            }),
            prisma.message.count({
                where: { timestamp: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
            }),
            messageQueue.getQueueStats(),
            prisma.$queryRaw<{ now: Date }[]>`SELECT NOW() as now`,
        ]);

        const tenantGroups = tenantStats.status === 'fulfilled' ? tenantStats.value : [];
        const activeCount = tenantGroups.find((g: any) => g.active === true)?._count?.id || 0;
        const blockedCount = tenantGroups.find((g: any) => g.active === false)?._count?.id || 0;

        const top5Tenants = await prisma.message.groupBy({
            by: ['tenantId'],
            where: { timestamp: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
            _count: { id: true },
            orderBy: { _count: { id: 'desc' } },
            take: 5,
        }).then(async (groups) => {
            const tenantIds = groups.map((g: any) => g.tenantId);
            const tenants = await prisma.tenant.findMany({
                where: { id: { in: tenantIds } },
                select: { id: true, name: true },
            });
            return groups.map((g: any) => ({
                tenantId: g.tenantId,
                tenantName: tenants.find((t: any) => t.id === g.tenantId)?.name || g.tenantId,
                messageCount: g._count.id,
            }));
        });

        const memUsage = process.memoryUsage();
        const diskUsage = await getMediaDiskUsage();

        res.json({
            status: 'ok',
            timestamp: new Date().toISOString(),
            uptime: Math.floor(process.uptime()),
            database: dbCheck.status === 'fulfilled' ? 'connected' : 'error',
            tenants: {
                active: activeCount,
                blocked: blockedCount,
                total: activeCount + blockedCount,
            },
            messages24h: recentActivity.status === 'fulfilled' ? recentActivity.value : 0,
            topTenants24h: top5Tenants,
            messageQueue: queueStats.status === 'fulfilled' ? {
                ready: messageQueue.isReady,
                ...queueStats.value,
            } : { ready: false },
            memory: {
                rss: Math.round(memUsage.rss / 1024 / 1024),
                heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
                heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
            },
            disk: diskUsage,
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'System health error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/billing/acelera/:tenantId', async (req: SuperAdminRequest, res: Response) => {
    try {
        const { tenantId } = req.params;
        const month = req.query.month ? parseInt(req.query.month as string) : undefined;
        const year = req.query.year ? parseInt(req.query.year as string) : undefined;

        const { getAceleraSummary } = require('../services/acelera-billing.service');
        const summary = await getAceleraSummary(tenantId, month, year);

        const allTime = await prisma.billingRecord.aggregate({
            where: { tenantId, billingType: 'acelera' },
            _sum: { aceleraFee: true, saleValue: true },
            _count: true,
        });

        res.json({
            ...summary,
            allTime: {
                totalSales: allTime._sum.saleValue || 0,
                totalFees: allTime._sum.aceleraFee || 0,
                totalRecords: allTime._count,
            },
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Acelera billing fetch error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/plans/overview', async (req: SuperAdminRequest, res: Response) => {
    try {
        const tenants = await prisma.tenant.findMany({
            select: {
                id: true,
                name: true,
                slug: true,
                plan: true,
                maxUsers: true,
                maxContacts: true,
                maxMessagesMonth: true,
                planExpiresAt: true,
                active: true,
                blockedAt: true,
                blockedReason: true,
                createdAt: true,
                _count: {
                    select: {
                        users: true,
                        contacts: true,
                        messages: true,
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        const now = new Date();
        const thirtyDaysFromNow = new Date();
        thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const messageCounts = await prisma.message.groupBy({
            by: ['tenantId'],
            where: { timestamp: { gte: startOfMonth } },
            _count: true,
        });

        const messageCountMap: Record<string, number> = {};
        for (const mc of messageCounts) {
            messageCountMap[mc.tenantId] = mc._count;
        }

        const planDistribution: Record<string, number> = {};
        let activeCount = 0;
        let blockedCount = 0;
        let expiringCount = 0;
        let overLimitCount = 0;

        const tenantsData = tenants.map((t) => {
            const plan = t.plan || 'basic';
            planDistribution[plan] = (planDistribution[plan] || 0) + 1;

            const isBlocked = !!t.blockedAt;
            const isActive = t.active && !isBlocked;
            if (isActive) activeCount++;
            if (isBlocked) blockedCount++;

            const isExpiring = t.planExpiresAt && t.planExpiresAt <= thirtyDaysFromNow && t.planExpiresAt > now;
            const isExpired = t.planExpiresAt && t.planExpiresAt <= now;
            if (isExpiring) expiringCount++;

            const messagesThisMonth = messageCountMap[t.id] || 0;
            const usersOverLimit = t._count.users > t.maxUsers;
            const contactsOverLimit = t._count.contacts > t.maxContacts;
            const messagesOverLimit = messagesThisMonth > t.maxMessagesMonth;
            const anyOverLimit = usersOverLimit || contactsOverLimit || messagesOverLimit;
            if (anyOverLimit) overLimitCount++;

            return {
                id: t.id,
                name: t.name,
                slug: t.slug,
                plan,
                maxUsers: t.maxUsers,
                maxContacts: t.maxContacts,
                maxMessagesMonth: t.maxMessagesMonth,
                planExpiresAt: t.planExpiresAt,
                active: t.active,
                blockedAt: t.blockedAt,
                blockedReason: t.blockedReason,
                status: isBlocked ? 'blocked' : isActive ? 'active' : 'inactive',
                isExpiring: !!isExpiring,
                isExpired: !!isExpired,
                usage: {
                    users: t._count.users,
                    contacts: t._count.contacts,
                    messagesTotal: t._count.messages,
                    messagesThisMonth,
                },
                overLimit: {
                    users: usersOverLimit,
                    contacts: contactsOverLimit,
                    messages: messagesOverLimit,
                    any: anyOverLimit,
                },
            };
        });

        res.json({
            summary: {
                totalTenants: tenants.length,
                activeCount,
                blockedCount,
                expiringCount,
                overLimitCount,
                planDistribution,
            },
            tenants: tenantsData,
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Plans overview error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/billing/conversations/:tenantId', async (req: SuperAdminRequest, res: Response) => {
    try {
        const { tenantId } = req.params;
        const month = req.query.month ? parseInt(req.query.month as string) : undefined;
        const year = req.query.year ? parseInt(req.query.year as string) : undefined;

        const { getConversationBillingSummary } = require('../services/conversation-billing.service');
        const summary = await getConversationBillingSummary(tenantId, month, year);

        const allTime = await prisma.billingRecord.aggregate({
            where: { tenantId, billingType: 'conversation' },
            _sum: { totalDue: true },
            _count: true,
        });

        res.json({
            ...summary,
            allTime: {
                totalDue: allTime._sum.totalDue || 0,
                totalRecords: allTime._count,
            },
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Conversation billing fetch error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/conversations/overview', async (req: SuperAdminRequest, res: Response) => {
    try {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfWeek = new Date(startOfToday);
        startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const [totalToday, totalWeek, totalMonth] = await Promise.all([
            prisma.message.count({ where: { timestamp: { gte: startOfToday } } }),
            prisma.message.count({ where: { timestamp: { gte: startOfWeek } } }),
            prisma.message.count({ where: { timestamp: { gte: startOfMonth } } }),
        ]);

        const tenants = await prisma.tenant.findMany({
            where: { active: true },
            select: { id: true, name: true, slug: true },
            orderBy: { name: 'asc' },
        });

        const tenantStats = await Promise.all(
            tenants.map(async (t) => {
                const [messagesToday, messagesMonth, totalContacts] = await Promise.all([
                    prisma.message.count({ where: { tenantId: t.id, timestamp: { gte: startOfToday } } }),
                    prisma.message.count({ where: { tenantId: t.id, timestamp: { gte: startOfMonth } } }),
                    prisma.contact.count({ where: { tenantId: t.id } }),
                ]);
                return {
                    tenantId: t.id,
                    tenantName: t.name,
                    slug: t.slug,
                    messagesToday,
                    messagesMonth,
                    totalContacts,
                };
            })
        );

        const { period = '7' } = req.query;
        const days = parseInt(period as string) || 7;
        const dailyData: { date: string; count: number }[] = [];

        for (let i = days - 1; i >= 0; i--) {
            const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
            const dayEnd = new Date(dayStart);
            dayEnd.setDate(dayEnd.getDate() + 1);

            const count = await prisma.message.count({
                where: { timestamp: { gte: dayStart, lt: dayEnd } },
            });

            dailyData.push({
                date: dayStart.toISOString().split('T')[0],
                count,
            });
        }

        res.json({
            global: { totalToday, totalWeek, totalMonth },
            tenants: tenantStats,
            dailyVolume: dailyData,
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Conversations overview error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.get('/billing/overview', async (req: SuperAdminRequest, res: Response) => {
    try {
        const now = new Date();
        const currentMonth = now.getMonth() + 1;
        const currentYear = now.getFullYear();

        const tenants = await prisma.tenant.findMany({
            where: { active: true },
            select: {
                id: true,
                name: true,
                slug: true,
                tenantType: true,
                featureBilling: true,
                billingSetupDone: true,
                billingPercentExisting: true,
                billingPercentNew: true,
                billingValuePerConversation: true,
            },
            orderBy: { name: 'asc' },
        });

        const billingTenants = await Promise.all(
            tenants.filter(t => t.featureBilling).map(async (t) => {
                const [monthRecords, allTimeAgg] = await Promise.all([
                    prisma.billingRecord.findMany({
                        where: { tenantId: t.id, month: currentMonth, year: currentYear },
                    }),
                    prisma.billingRecord.aggregate({
                        where: { tenantId: t.id },
                        _sum: { totalDue: true, saleValue: true, aceleraFee: true },
                        _count: true,
                    }),
                ]);

                const monthTotal = monthRecords.reduce((sum, r) => sum + r.totalDue, 0);
                const monthLegacy = monthRecords.filter(r => r.contactType === 'legacy' || r.contactType === 'existing').reduce((sum, r) => sum + r.totalDue, 0);
                const monthNew = monthRecords.filter(r => r.contactType === 'new').reduce((sum, r) => sum + r.totalDue, 0);
                const monthSales = monthRecords.reduce((sum, r) => sum + r.saleValue, 0);

                return {
                    tenantId: t.id,
                    tenantName: t.name,
                    slug: t.slug,
                    tenantType: t.tenantType,
                    billingSetupDone: t.billingSetupDone,
                    config: {
                        percentExisting: t.billingPercentExisting,
                        percentNew: t.billingPercentNew,
                        valuePerConversation: t.billingValuePerConversation,
                    },
                    month: {
                        totalDue: Math.round(monthTotal * 100) / 100,
                        legacyDue: Math.round(monthLegacy * 100) / 100,
                        newDue: Math.round(monthNew * 100) / 100,
                        totalSales: Math.round(monthSales * 100) / 100,
                        records: monthRecords.length,
                    },
                    allTime: {
                        totalDue: Math.round((allTimeAgg._sum.totalDue || 0) * 100) / 100,
                        totalSales: Math.round((allTimeAgg._sum.saleValue || 0) * 100) / 100,
                        totalFees: Math.round((allTimeAgg._sum.aceleraFee || 0) * 100) / 100,
                        totalRecords: allTimeAgg._count,
                    },
                };
            })
        );

        const totalMonthDue = billingTenants.reduce((sum, t) => sum + t.month.totalDue, 0);
        const totalAllTimeDue = billingTenants.reduce((sum, t) => sum + t.allTime.totalDue, 0);
        const billingActiveCount = billingTenants.filter(t => t.billingSetupDone).length;

        res.json({
            summary: {
                totalMonthDue: Math.round(totalMonthDue * 100) / 100,
                totalAllTimeDue: Math.round(totalAllTimeDue * 100) / 100,
                billingActiveCount,
                totalBillingTenants: billingTenants.length,
                currentMonth,
                currentYear,
            },
            tenants: billingTenants,
        });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Billing overview error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

// ── Super Admins CRUD ──────────────────────────────────────────────────

router.get('/super-admins', async (req: SuperAdminRequest, res: Response) => {
    try {
        const admins = await prisma.superAdmin.findMany({
            select: { id: true, name: true, email: true, active: true, createdAt: true, updatedAt: true },
            orderBy: { createdAt: 'asc' },
        });
        res.json(admins);
    } catch (error: any) {
        saLogger.error({ err: error }, 'Erro ao listar super admins');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.post('/super-admins', async (req: SuperAdminRequest, res: Response) => {
    try {
        const { name, email, password } = req.body;
        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Nome, email e senha são obrigatórios' });
        }
        if (password.length < 8) {
            return res.status(400).json({ error: 'Senha deve ter no mínimo 8 caracteres' });
        }

        const existing = await prisma.superAdmin.findUnique({ where: { email } });
        if (existing) {
            return res.status(409).json({ error: 'Já existe um super admin com esse email' });
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        const admin = await prisma.superAdmin.create({
            data: { id: uuidv4(), name, email, password: hashedPassword, active: true },
            select: { id: true, name: true, email: true, active: true, createdAt: true },
        });

        await logSuperAdminAction(req.superadmin!.id, 'CREATE_SUPER_ADMIN', null, JSON.stringify({ targetId: admin.id, email }));
        saLogger.info({ adminId: admin.id, email }, 'Super admin criado');
        res.status(201).json(admin);
    } catch (error: any) {
        saLogger.error({ err: error }, 'Erro ao criar super admin');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.patch('/super-admins/:id', async (req: SuperAdminRequest, res: Response) => {
    try {
        const { id } = req.params;
        const { name, email, password, active } = req.body;

        const existing = await prisma.superAdmin.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: 'Super admin não encontrado' });
        }

        if (email && email !== existing.email) {
            const dup = await prisma.superAdmin.findUnique({ where: { email } });
            if (dup) {
                return res.status(409).json({ error: 'Já existe um super admin com esse email' });
            }
        }

        const data: any = {};
        if (name !== undefined) data.name = name;
        if (email !== undefined) data.email = email;
        if (active !== undefined) data.active = active;
        if (password) {
            if (password.length < 8) {
                return res.status(400).json({ error: 'Senha deve ter no mínimo 8 caracteres' });
            }
            data.password = await bcrypt.hash(password, 12);
        }

        const updated = await prisma.superAdmin.update({
            where: { id },
            data,
            select: { id: true, name: true, email: true, active: true, createdAt: true, updatedAt: true },
        });

        await logSuperAdminAction(req.superadmin!.id, 'UPDATE_SUPER_ADMIN', null, JSON.stringify({ targetId: id, fields: Object.keys(data) }));
        saLogger.info({ adminId: id, fields: Object.keys(data) }, 'Super admin atualizado');
        res.json(updated);
    } catch (error: any) {
        saLogger.error({ err: error }, 'Erro ao atualizar super admin');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.delete('/super-admins/:id', async (req: SuperAdminRequest, res: Response) => {
    try {
        const { id } = req.params;

        if (id === req.superadmin!.id) {
            return res.status(400).json({ error: 'Você não pode excluir a si mesmo' });
        }

        const existing = await prisma.superAdmin.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: 'Super admin não encontrado' });
        }

        const totalActive = await prisma.superAdmin.count({ where: { active: true } });
        if (totalActive <= 1) {
            return res.status(400).json({ error: 'Não é possível excluir o último super admin ativo' });
        }

        await prisma.superAdmin.delete({ where: { id } });

        await logSuperAdminAction(req.superadmin!.id, 'DELETE_SUPER_ADMIN', null, JSON.stringify({ targetId: id, email: existing.email }));
        saLogger.info({ adminId: id, email: existing.email }, 'Super admin excluído');
        res.json({ success: true });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Erro ao excluir super admin');
        res.status(500).json({ error: 'Erro interno' });
    }
});

function maskKey(value: string | null | undefined): string | null {
    if (!value) return null;
    const plain = isEncrypted(value) ? '••••••••' : value;
    if (plain === '••••••••') return plain;
    if (plain.length <= 8) return '••••••••';
    return plain.slice(0, 4) + '••••' + plain.slice(-4);
}

const AI_KEY_FIELDS = [
    'googleApiKey', 'openaiApiKey', 'groqApiKey',
    'metaAccessToken', 'metaPhoneId', 'metaWabaId',
    'metaVerifyToken', 'metaAppSecret', 'metaAppId',
    'llmProvider', 'llmFallback', 'whatsappProvider',
] as const;

const ENCRYPTED_FIELDS = new Set([
    'googleApiKey', 'openaiApiKey', 'groqApiKey',
    'metaAccessToken', 'metaVerifyToken', 'metaAppSecret', 'metaAppId',
]);

router.get('/api-keys', superadminMiddleware, async (req: SuperAdminRequest, res: Response) => {
    try {
        const tenants = await prisma.tenant.findMany({
            select: {
                id: true,
                name: true,
                slug: true,
                active: true,
                isTrial: true,
                googleApiKey: true,
                openaiApiKey: true,
                groqApiKey: true,
                metaAccessToken: true,
                metaPhoneId: true,
                metaWabaId: true,
                metaVerifyToken: true,
                metaAppSecret: true,
                metaAppId: true,
                llmProvider: true,
                llmFallback: true,
                whatsappProvider: true,
            },
            orderBy: { name: 'asc' },
        });

        const trialTenants = tenants.filter(t => t.isTrial).map(t => ({
            id: t.id,
            name: t.name,
            slug: t.slug,
            active: t.active,
            isTrial: true,
        }));

        const masked = tenants.filter(t => !t.isTrial).map(t => ({
            id: t.id,
            name: t.name,
            slug: t.slug,
            active: t.active,
            isTrial: false,
            googleApiKey: maskKey(t.googleApiKey),
            openaiApiKey: maskKey(t.openaiApiKey),
            groqApiKey: maskKey(t.groqApiKey),
            metaAccessToken: maskKey(t.metaAccessToken),
            metaPhoneId: t.metaPhoneId || null,
            metaWabaId: t.metaWabaId || null,
            metaVerifyToken: maskKey(t.metaVerifyToken),
            metaAppId: maskKey(t.metaAppId),
            metaAppSecret: maskKey(t.metaAppSecret),
            llmProvider: t.llmProvider || 'gemini',
            llmFallback: t.llmFallback || 'openai',
            whatsappProvider: t.whatsappProvider || 'meta',
            hasGoogleKey: !!t.googleApiKey,
            hasOpenaiKey: !!t.openaiApiKey,
            hasGroqKey: !!t.groqApiKey,
            hasMetaToken: !!t.metaAccessToken,
            hasMetaAppSecret: !!t.metaAppSecret,
            hasMetaAppId: !!t.metaAppId,
        }));

        const globalKeys = {
            hasGoogleKey: !!process.env.GOOGLE_API_KEY,
            hasOpenaiKey: !!process.env.OPENAI_API_KEY,
            hasGroqKey: !!process.env.GROQ_API_KEY,
            googleApiKey: process.env.GOOGLE_API_KEY ? maskKey(process.env.GOOGLE_API_KEY) : null,
            openaiApiKey: process.env.OPENAI_API_KEY ? maskKey(process.env.OPENAI_API_KEY) : null,
            groqApiKey: process.env.GROQ_API_KEY ? maskKey(process.env.GROQ_API_KEY) : null,
            llmProvider: process.env.LLM_PROVIDER || 'gemini',
            llmFallback: process.env.LLM_FALLBACK_PROVIDER || 'groq',
        };

        res.json({ tenants: masked, trialTenants, globalKeys });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Erro ao listar chaves de IA');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.patch('/api-keys/global-trial', superadminMiddleware, async (req: SuperAdminRequest, res: Response) => {
    try {
        const { googleApiKey, openaiApiKey, groqApiKey } = req.body;
        const envPath = require('path').resolve(__dirname, '../../.env');
        const fs = require('fs');
        let envContent = fs.readFileSync(envPath, 'utf-8');

        const updateEnvVar = (name: string, value: string) => {
            const regex = new RegExp(`^${name}=.*$`, 'm');
            if (regex.test(envContent)) {
                envContent = envContent.replace(regex, `${name}=${value}`);
            } else {
                envContent = envContent.trimEnd() + `\n${name}=${value}\n`;
            }
            process.env[name] = value;
        };

        const changed: string[] = [];
        if (googleApiKey && typeof googleApiKey === 'string') { updateEnvVar('GOOGLE_API_KEY', googleApiKey); changed.push('GOOGLE_API_KEY'); }
        if (openaiApiKey && typeof openaiApiKey === 'string') { updateEnvVar('OPENAI_API_KEY', openaiApiKey); changed.push('OPENAI_API_KEY'); }
        if (groqApiKey && typeof groqApiKey === 'string') { updateEnvVar('GROQ_API_KEY', groqApiKey); changed.push('GROQ_API_KEY'); }

        if (changed.length === 0) return res.status(400).json({ error: 'Nenhuma chave fornecida' });

        fs.writeFileSync(envPath, envContent);
        await logSuperAdminAction(req.superadmin!.id, 'UPDATE_GLOBAL_KEYS', null, `Chaves globais atualizadas: ${changed.join(', ')}`, req.ip);
        saLogger.info({ changed }, 'Global trial keys updated');

        res.json({ success: true, message: `Chaves atualizadas: ${changed.join(', ')}` });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Update global trial keys error');
        res.status(500).json({ error: 'Erro interno' });
    }
});

const VALID_LLM_PROVIDERS = new Set(['gemini', 'openai', 'groq', 'none']);
const VALID_WA_PROVIDERS = new Set(['meta', 'baileys', 'none']);

router.patch('/api-keys/:tenantId', superadminMiddleware, async (req: SuperAdminRequest, res: Response) => {
    try {
        const { tenantId } = req.params;
        const updates = req.body;

        if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
            return res.status(400).json({ error: 'Corpo da requisição inválido' });
        }

        const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true } });
        if (!tenant) return res.status(404).json({ error: 'Empresa não encontrada' });

        const dataToUpdate: Record<string, any> = {};
        const changedFields: string[] = [];

        for (const field of AI_KEY_FIELDS) {
            if (updates[field] !== undefined) {
                const val = updates[field];
                if (val !== null && val !== '' && typeof val !== 'string') {
                    return res.status(400).json({ error: `Campo ${field} deve ser uma string` });
                }
                if (field === 'llmProvider' || field === 'llmFallback') {
                    if (val && !VALID_LLM_PROVIDERS.has(val)) {
                        return res.status(400).json({ error: `Provedor LLM inválido: ${val}` });
                    }
                }
                if (field === 'whatsappProvider') {
                    if (val && !VALID_WA_PROVIDERS.has(val)) {
                        return res.status(400).json({ error: `Provedor WhatsApp inválido: ${val}` });
                    }
                }
                if (val === '' || val === null) {
                    dataToUpdate[field] = null;
                    changedFields.push(`${field}: removido`);
                } else if (ENCRYPTED_FIELDS.has(field)) {
                    dataToUpdate[field] = encryptIfNeeded(val);
                    changedFields.push(`${field}: atualizado (criptografado)`);
                } else {
                    dataToUpdate[field] = val;
                    changedFields.push(`${field}: atualizado`);
                }
            }
        }

        if (Object.keys(dataToUpdate).length === 0) {
            return res.status(400).json({ error: 'Nenhum campo válido para atualizar' });
        }

        await prisma.tenant.update({
            where: { id: tenantId },
            data: dataToUpdate,
        });

        await logSuperAdminAction(
            req.superadmin!.id,
            'UPDATE_API_KEYS',
            tenantId,
            JSON.stringify({ tenant: tenant.name, fields: changedFields }),
        );

        saLogger.info({ tenantId, tenant: tenant.name, fields: changedFields }, 'Chaves de IA atualizadas');
        res.json({ success: true, updatedFields: changedFields });
    } catch (error: any) {
        saLogger.error({ err: error }, 'Erro ao atualizar chaves de IA');
        res.status(500).json({ error: 'Erro interno' });
    }
});

router.post('/api-keys/:tenantId/test-google', superadminMiddleware, async (req: SuperAdminRequest, res: Response) => {
    try {
        const { tenantId } = req.params;
        const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { googleApiKey: true, name: true } });
        if (!tenant) return res.status(404).json({ error: 'Empresa não encontrada' });

        const key = decryptIfNeeded(tenant.googleApiKey) || process.env.GOOGLE_API_KEY;
        if (!key) return res.json({ success: false, error: 'Nenhuma chave Google configurada' });

        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        const response = await fetch(`${url}?key=${key}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: 'Responda apenas: OK' }] }], generationConfig: { maxOutputTokens: 10 } }),
            signal: controller.signal,
        });
        clearTimeout(timeout);

        if (response.ok) {
            res.json({ success: true, message: 'Conexão OK — Gemini respondeu com sucesso' });
        } else {
            const errBody = await response.text().catch(() => '');
            res.json({ success: false, error: `API retornou status ${response.status}${errBody ? ': ' + errBody.substring(0, 200) : ''}` });
        }
    } catch (error: any) {
        res.json({ success: false, error: error.name === 'AbortError' ? 'Timeout na conexão' : 'Falha na conexão' });
    }
});

router.post('/api-keys/:tenantId/test-openai', superadminMiddleware, async (req: SuperAdminRequest, res: Response) => {
    try {
        const { tenantId } = req.params;
        const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { openaiApiKey: true } });
        if (!tenant) return res.status(404).json({ error: 'Empresa não encontrada' });

        const key = decryptIfNeeded(tenant.openaiApiKey);
        if (!key) return res.json({ success: false, error: 'Nenhuma chave OpenAI configurada' });

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        const response = await fetch('https://api.openai.com/v1/models', {
            headers: { 'Authorization': `Bearer ${key}` },
            signal: controller.signal,
        });
        clearTimeout(timeout);

        if (response.ok) {
            res.json({ success: true, message: 'Conexão OK — chave OpenAI válida' });
        } else {
            res.json({ success: false, error: `API retornou status ${response.status}` });
        }
    } catch (error: any) {
        res.json({ success: false, error: error.name === 'AbortError' ? 'Timeout na conexão' : 'Falha na conexão' });
    }
});

router.post('/api-keys/:tenantId/test-groq', superadminMiddleware, async (req: SuperAdminRequest, res: Response) => {
    try {
        const { tenantId } = req.params;
        const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { groqApiKey: true } });
        if (!tenant) return res.status(404).json({ error: 'Empresa não encontrada' });

        const key = decryptIfNeeded(tenant.groqApiKey);
        if (!key) return res.json({ success: false, error: 'Nenhuma chave Groq configurada' });

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        const response = await fetch('https://api.groq.com/openai/v1/models', {
            headers: { 'Authorization': `Bearer ${key}` },
            signal: controller.signal,
        });
        clearTimeout(timeout);

        if (response.ok) {
            res.json({ success: true, message: 'Conexão OK — chave Groq válida' });
        } else {
            res.json({ success: false, error: `API retornou status ${response.status}` });
        }
    } catch (error: any) {
        res.json({ success: false, error: error.name === 'AbortError' ? 'Timeout na conexão' : 'Falha na conexão' });
    }
});

router.get('/fc-agent/status', async (req: SuperAdminRequest, res: Response) => {
    try {
        const configs = await prisma.commercialConfig.findMany({
            include: { tenant: { select: { id: true, name: true } } },
        });

        const tenants = await Promise.all(configs.map(async (c) => {
            const productCount = await prisma.pricingProduct.count({ where: { tenantId: c.tenantId } });
            return {
                tenantId: c.tenantId,
                tenantName: c.tenant?.name || c.tenantId,
                fcEnabled: c.fcApiEnabled || false,
                fcMode: c.fcMode || null,
                fcAgentUrl: c.fcAgentUrl || null,
                agentOnline: null as boolean | null,
                firebirdConnected: null as boolean | null,
                lastSync: null,
                productCount,
            };
        }));

        res.json({ tenants });
    } catch (error: any) {
        saLogger.error({ error: error.message }, 'FC Agent status fetch failed');
        res.status(500).json({ error: error.message });
    }
});

router.post('/fc-agent/test/:tenantId', async (req: SuperAdminRequest, res: Response) => {
    try {
        const { tenantId } = req.params;
        const { fcertaApiService } = await import('../services/fcerta-api.service');
        const result = await fcertaApiService.testConnection(tenantId);
        res.json({
            success: result.success,
            message: result.message,
            mode: result.mode || null,
            firebirdConnected: result.agentStatus?.firebird ?? null,
        });
    } catch (error: any) {
        saLogger.error({ error: error.message }, 'FC Agent test failed');
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router;
