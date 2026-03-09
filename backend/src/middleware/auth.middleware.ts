import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { getUserDepartmentIds } from '../lib/user-departments';

const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const JWT_SECRET = process.env.JWT_SECRET || (IS_PRODUCTION ? (() => { throw new Error('JWT_SECRET is required in production'); })() : 'fallback-dev-secret-change-in-production') as string;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || (IS_PRODUCTION ? (() => { throw new Error('JWT_REFRESH_SECRET is required in production'); })() : JWT_SECRET + '-refresh-dev') as string;

const ACCESS_TOKEN_EXPIRY = IS_PRODUCTION ? '2h' : '24h';
const REFRESH_TOKEN_EXPIRY = '7d';

export interface AuthRequest extends Request {
    user?: {
        id: string;
        tenantId: string;
        role: 'ADMIN' | 'MANAGER' | 'AGENT';
        departmentId?: string;
        departmentIds?: string[];
    };
}

export function generateToken(user: { id: string; tenantId: string; role: string; departmentId?: string | null }): string {
    const payload = { userId: user.id, tenantId: user.tenantId, role: user.role, departmentId: user.departmentId || undefined, type: 'access' };
    const options: jwt.SignOptions = { expiresIn: ACCESS_TOKEN_EXPIRY as any };
    return jwt.sign(payload, JWT_SECRET, options);
}

export function generateRefreshToken(user: { id: string; tenantId: string }): string {
    const payload = { userId: user.id, tenantId: user.tenantId, type: 'refresh' };
    const options: jwt.SignOptions = { expiresIn: REFRESH_TOKEN_EXPIRY as any };
    return jwt.sign(payload, JWT_REFRESH_SECRET, options);
}

export function verifyToken(token: string): { userId: string; tenantId: string; role: string; departmentId?: string } | null {
    try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        if (decoded.type === 'refresh') return null;
        return decoded;
    } catch {
        return null;
    }
}

export function verifyRefreshToken(token: string): { userId: string; tenantId: string } | null {
    try {
        const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as any;
        if (decoded.type !== 'refresh') return null;
        return decoded;
    } catch {
        return null;
    }
}

export const authMiddleware = async (req: AuthRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Token de autenticação necessário' });
    }

    const token = authHeader.substring(7);
    const decoded = verifyToken(token);

    if (!decoded) {
        return res.status(401).json({ error: 'Token inválido ou expirado' });
    }

    try {
        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
            include: { tenant: { select: { active: true, blockedAt: true } } }
        });

        if (!user) {
            return res.status(401).json({ error: 'Usuário não encontrado' });
        }

        if ((user as any).tenant && (!(user as any).tenant.active || (user as any).tenant.blockedAt)) {
            return res.status(403).json({ error: 'Sua empresa está temporariamente suspensa.' });
        }

        const roleMap: Record<string, 'ADMIN' | 'MANAGER' | 'AGENT'> = {
            ADMIN: 'ADMIN',
            SUPERVISOR: 'MANAGER',
            MANAGER: 'MANAGER',
            ANALYST: 'AGENT',
            AGENT: 'AGENT',
        };

        const departmentIds = await getUserDepartmentIds(user.id);

        req.user = {
            id: user.id,
            tenantId: user.tenantId,
            role: roleMap[user.role] || 'AGENT',
            departmentId: user.departmentId || undefined,
            departmentIds: departmentIds.length > 0 ? departmentIds : (user.departmentId ? [user.departmentId] : []),
        };

        next();
    } catch (error) {
        return res.status(401).json({ error: 'Erro de autenticação' });
    }
};
