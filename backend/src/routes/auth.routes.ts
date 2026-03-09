import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma';
import { generateToken, generateRefreshToken, verifyToken, verifyRefreshToken } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { loginSchema, bootstrapSchema, registerSchema } from '../schemas/auth.schema';
import { authLogger } from '../lib/logger';
import { authMiddleware, AuthRequest } from '../middleware/auth.middleware';

const router = Router();

const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const REFRESH_TOKEN_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
}

function getDeviceInfo(req: any): string {
    const ua = req.headers['user-agent'] || '';
    if (/Mobile|Android|iPhone|iPad/.test(ua)) return 'Mobile';
    if (/Tablet/.test(ua)) return 'Tablet';
    return 'Desktop';
}

async function saveRefreshToken(userId: string, tenantId: string, token: string, req: any): Promise<void> {
    try {
        const hash = hashToken(token);
        const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS);
        await prisma.refreshToken.create({
            data: {
                userId,
                tenantId,
                tokenHash: hash,
                deviceInfo: getDeviceInfo(req),
                ipAddress: req.ip || '',
                expiresAt,
            },
        });
        // Cleanup old expired tokens for this user (keep last 10 active)
        const active = await prisma.refreshToken.findMany({
            where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
            orderBy: { createdAt: 'desc' },
            select: { id: true },
        });
        if (active.length > 10) {
            const toRevoke = active.slice(10).map(r => r.id);
            await prisma.refreshToken.updateMany({
                where: { id: { in: toRevoke } },
                data: { revokedAt: new Date() },
            });
        }
    } catch (err: any) {
        authLogger.warn({ err: err.message }, 'Failed to save refresh token to DB');
    }
}

async function validateRefreshToken(token: string): Promise<{ valid: boolean; recordId?: string }> {
    const hash = hashToken(token);
    const record = await prisma.refreshToken.findUnique({ where: { tokenHash: hash } });
    if (!record) return { valid: false };
    if (record.revokedAt) return { valid: false };
    if (record.expiresAt < new Date()) return { valid: false };
    // Update last used (non-blocking, ignore failure)
    prisma.refreshToken.update({ where: { id: record.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
    return { valid: true, recordId: record.id };
}

async function revokeRefreshToken(token: string): Promise<void> {
    try {
        const hash = hashToken(token);
        await prisma.refreshToken.updateMany({
            where: { tokenHash: hash },
            data: { revokedAt: new Date() },
        });
    } catch { }
}

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: IS_PRODUCTION ? 10 : 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Muitas tentativas de login. Tente novamente em 15 minutos.' },
    validate: { trustProxy: false },
});

const bootstrapLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Muitas tentativas. Tente novamente mais tarde.' },
    validate: { trustProxy: false },
});

router.post('/login', loginLimiter, validate({ body: loginSchema }), async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email e senha são obrigatórios' });

    try {
        const user = await (prisma.user as any).findFirst({
            where: { email },
            include: { department: true, position: true, tenant: { select: { id: true, active: true, blockedAt: true, blockedReason: true } } }
        });

        if (!user) {
            authLogger.warn({ email, ip: req.ip }, 'Login failed - user not found');
            return res.status(401).json({ error: 'Email ou senha incorretos' });
        }

        if (user.tenant && (!user.tenant.active || user.tenant.blockedAt)) {
            authLogger.warn({ email, tenantId: user.tenantId, ip: req.ip }, 'Login failed - tenant blocked');
            return res.status(403).json({ error: 'Sua empresa está temporariamente suspensa. Entre em contato com o suporte.' });
        }

        const isValid = await bcrypt.compare(password, user.password);
        if (!isValid) {
            authLogger.warn({ email, ip: req.ip }, 'Login failed - wrong password');
            return res.status(401).json({ error: 'Email ou senha incorretos' });
        }

        authLogger.info({ userId: user.id, email, ip: req.ip }, 'Login successful');

        const token = generateToken({ id: user.id, role: user.role, departmentId: user.departmentId, tenantId: user.tenantId });
        const refreshToken = generateRefreshToken({ id: user.id, tenantId: user.tenantId });

        await saveRefreshToken(user.id, user.tenantId, refreshToken, req);

        res.json({
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            department: user.department,
            position: user.position,
            token,
            refreshToken,
        });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/bootstrap', bootstrapLimiter, validate({ body: bootstrapSchema }), async (req, res) => {
    if (IS_PRODUCTION) {
        const setupToken = process.env.SETUP_TOKEN;
        const providedToken = req.headers['x-setup-token'] as string;
        if (!setupToken || setupToken !== providedToken) {
            authLogger.warn({ ip: req.ip }, 'Bootstrap attempt without valid setup token in production');
            return res.status(403).json({ error: 'Token de configuração inválido. Defina SETUP_TOKEN no servidor.' });
        }
    }

    try {
        const count = await (prisma.user as any).count();
        if (count > 0) {
            return res.status(400).json({ error: 'Já existem usuários cadastrados' });
        }

        const { name, email, password } = req.body;
        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Nome, email e senha são obrigatórios' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const { admin, tenantId: createdTenantId } = await prisma.$transaction(async (tx) => {
            const tenant = await tx.tenant.create({
                data: { slug: 'default', name: req.body.companyName || 'Empresa' }
            });
            const adminUser = await (tx.user as any).create({
                data: {
                    name,
                    email,
                    password: hashedPassword,
                    role: 'ADMIN',
                    status: 'Offline',
                    tenantId: tenant.id,
                },
                include: { department: true, position: true }
            });
            return { admin: adminUser, tenantId: tenant.id };
        });

        const token = generateToken({ id: admin.id, role: admin.role, departmentId: null, tenantId: createdTenantId });
        const refreshToken = generateRefreshToken({ id: admin.id, tenantId: createdTenantId });

        await saveRefreshToken(admin.id, createdTenantId, refreshToken, req);

        res.json({
            id: admin.id,
            name: admin.name,
            email: admin.email,
            role: admin.role,
            department: admin.department,
            position: admin.position,
            token,
            refreshToken,
        });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/register', bootstrapLimiter, validate({ body: registerSchema }), async (req, res) => {
    if (IS_PRODUCTION) {
        const setupToken = process.env.SETUP_TOKEN;
        const providedToken = req.headers['x-setup-token'] as string;
        if (!setupToken || setupToken !== providedToken) {
            authLogger.warn({ ip: req.ip }, 'Register attempt without valid setup token in production');
            return res.status(403).json({ error: 'Token de configuração inválido.' });
        }
    }

    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Nome, email e senha são obrigatórios' });
        }

        const existingAdmin = await (prisma.user as any).findFirst({
            where: { role: 'ADMIN' }
        });

        if (existingAdmin) {
            return res.status(403).json({
                error: 'Sistema já inicializado. Use o login para acessar.',
                hint: 'Este endpoint só pode ser usado para criar o primeiro admin.'
            });
        }

        const existingUser = await (prisma.user as any).findUnique({
            where: { email }
        });

        if (existingUser) {
            return res.status(400).json({ error: 'Email já cadastrado' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const { user, tenantId: newTenantId } = await prisma.$transaction(async (tx) => {
            let tenant = await tx.tenant.findFirst();
            if (!tenant) {
                tenant = await tx.tenant.create({
                    data: {
                        slug: 'default',
                        name: req.body.companyName || 'Empresa',
                    }
                });
            }

            let department = await (tx.department as any).findFirst({ where: { tenantId: tenant.id } });
            if (!department) {
                department = await (tx.department as any).create({
                    data: {
                        name: 'Geral',
                        description: 'Departamento geral',
                        tenantId: tenant.id,
                    }
                });
            }

            const newUser = await (tx.user as any).create({
                data: {
                    name,
                    email,
                    password: hashedPassword,
                    role: 'ADMIN',
                    departmentId: department.id,
                    tenantId: tenant.id,
                },
                include: { department: true }
            });

            return { user: newUser, tenantId: tenant.id };
        });

        const token = generateToken({ id: user.id, role: user.role, departmentId: user.departmentId, tenantId: user.tenantId });
        const refreshToken = generateRefreshToken({ id: user.id, tenantId: user.tenantId });

        await saveRefreshToken(user.id, newTenantId, refreshToken, req);

        res.json({
            message: 'Primeiro admin criado com sucesso!',
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                department: user.department
            },
            token,
            refreshToken,
        });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/refresh', async (req, res) => {
    const IS_PRODUCTION = process.env.NODE_ENV === 'production';
    const { refreshToken: token } = req.body || {};

    if (!token) {
        if (IS_PRODUCTION) {
            return res.status(401).json({ error: 'Refresh token obrigatório em produção' });
        }
        const authHeader = req.headers['authorization'];
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Refresh token necessário' });
        }
        const oldToken = authHeader.substring(7);
        const decoded = verifyToken(oldToken);
        if (!decoded) {
            return res.status(401).json({ error: 'Token inválido ou expirado' });
        }
        try {
            const user = await (prisma.user as any).findUnique({
                where: { id: decoded.userId },
                include: { tenant: { select: { active: true, blockedAt: true } } }
            });
            if (!user) return res.status(401).json({ error: 'Usuário não encontrado' });
            if (user.tenant && (!user.tenant.active || user.tenant.blockedAt)) {
                return res.status(403).json({ error: 'Sua empresa está temporariamente suspensa.' });
            }
            const newToken = generateToken({ id: user.id, role: user.role, departmentId: user.departmentId, tenantId: user.tenantId });
            const newRefreshToken = generateRefreshToken({ id: user.id, tenantId: user.tenantId });
            await saveRefreshToken(user.id, user.tenantId, newRefreshToken, req);
            return res.json({ token: newToken, refreshToken: newRefreshToken });
        } catch (error: any) {
            return res.status(500).json({ error: sanitizeErrorMessage(error) });
        }
    }

    const decoded = verifyRefreshToken(token);
    if (!decoded) {
        return res.status(401).json({ error: 'Refresh token inválido ou expirado' });
    }

    // Validate token against DB (revocation check)
    const { valid } = await validateRefreshToken(token);
    if (!valid) {
        authLogger.warn({ userId: decoded.userId }, 'Refresh token revoked or not found');
        return res.status(401).json({ error: 'Sessão encerrada. Faça login novamente.' });
    }

    try {
        const user = await (prisma.user as any).findUnique({
            where: { id: decoded.userId },
            include: { tenant: { select: { active: true, blockedAt: true } } }
        });
        if (!user) {
            return res.status(401).json({ error: 'Usuário não encontrado' });
        }
        if (user.tenant && (!user.tenant.active || user.tenant.blockedAt)) {
            return res.status(403).json({ error: 'Sua empresa está temporariamente suspensa.' });
        }

        // Rotate refresh token — revoke old, issue new
        await revokeRefreshToken(token);
        const newToken = generateToken({ id: user.id, role: user.role, departmentId: user.departmentId, tenantId: user.tenantId });
        const newRefreshToken = generateRefreshToken({ id: user.id, tenantId: user.tenantId });
        await saveRefreshToken(user.id, user.tenantId, newRefreshToken, req);

        authLogger.info({ userId: user.id }, 'Token refreshed');
        res.json({ token: newToken, refreshToken: newRefreshToken });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/logout', async (req, res) => {
    const { refreshToken } = req.body || {};
    if (refreshToken) {
        await revokeRefreshToken(refreshToken);
    }
    res.json({ message: 'Logout realizado com sucesso' });
});

router.get('/sessions', authMiddleware, async (req: AuthRequest, res) => {
    try {
        const sessions = await prisma.refreshToken.findMany({
            where: {
                userId: req.user!.id,
                revokedAt: null,
                expiresAt: { gt: new Date() },
            },
            select: {
                id: true,
                deviceInfo: true,
                ipAddress: true,
                createdAt: true,
                lastUsedAt: true,
                expiresAt: true,
            },
            orderBy: { lastUsedAt: 'desc' },
        });
        res.json(sessions);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/sessions/:sessionId', authMiddleware, async (req: AuthRequest, res) => {
    try {
        const session = await prisma.refreshToken.findUnique({
            where: { id: req.params.sessionId },
        });
        if (!session || session.userId !== req.user!.id) {
            return res.status(404).json({ error: 'Sessão não encontrada' });
        }
        await prisma.refreshToken.update({
            where: { id: req.params.sessionId },
            data: { revokedAt: new Date() },
        });
        res.json({ message: 'Sessão encerrada com sucesso' });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/sessions', authMiddleware, async (req: AuthRequest, res) => {
    const { currentToken } = req.body || {};
    try {
        const currentHash = currentToken ? hashToken(currentToken) : null;
        await prisma.refreshToken.updateMany({
            where: {
                userId: req.user!.id,
                revokedAt: null,
                ...(currentHash ? { tokenHash: { not: currentHash } } : {}),
            },
            data: { revokedAt: new Date() },
        });
        res.json({ message: 'Todas as outras sessões foram encerradas' });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/me', async (req, res) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Token necessário' });
    }

    const decoded = verifyToken(authHeader.substring(7));
    if (!decoded) {
        return res.status(401).json({ error: 'Token inválido ou expirado' });
    }

    try {
        const user = await (prisma.user as any).findUnique({
            where: { id: decoded.userId },
            include: {
                department: true,
                position: true,
                tenant: { select: { active: true, blockedAt: true } },
                userDepartments: { include: { department: true }, orderBy: { isPrimary: 'desc' as const } },
            }
        });
        if (!user) {
            return res.status(401).json({ error: 'Usuário não encontrado' });
        }
        if (user.tenant && (!user.tenant.active || user.tenant.blockedAt)) {
            return res.status(403).json({ error: 'Sua empresa está temporariamente suspensa.' });
        }

        const { password: _, tenant: _t, ...safeUser } = user;
        const departmentIds = (user.userDepartments || []).map((ud: any) => ud.departmentId);
        safeUser.departmentIds = departmentIds.length > 0 ? departmentIds : (user.departmentId ? [user.departmentId] : []);
        res.json(safeUser);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/check', async (_req, res) => {
    try {
        const count = await (prisma.user as any).count();
        res.json({ hasUsers: count > 0 });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
