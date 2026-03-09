import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';

const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const SUPERADMIN_JWT_SECRET = process.env.SUPERADMIN_JWT_SECRET || (IS_PRODUCTION ? (() => { throw new Error('SUPERADMIN_JWT_SECRET is required in production'); })() : 'superadmin-dev-secret-change-in-production') as string;

const ACCESS_TOKEN_EXPIRY = IS_PRODUCTION ? '4h' : '24h';

export interface SuperAdminRequest extends Request {
    superadmin?: {
        id: string;
        email: string;
    };
}

export function generateSuperAdminToken(admin: { id: string; email: string }): string {
    const payload = { adminId: admin.id, email: admin.email, type: 'superadmin' };
    const options: jwt.SignOptions = { expiresIn: ACCESS_TOKEN_EXPIRY as any };
    return jwt.sign(payload, SUPERADMIN_JWT_SECRET, options);
}

export function verifySuperAdminToken(token: string): { adminId: string; email: string } | null {
    try {
        const decoded = jwt.verify(token, SUPERADMIN_JWT_SECRET) as any;
        if (decoded.type !== 'superadmin') return null;
        return decoded;
    } catch {
        return null;
    }
}

export const superadminMiddleware = async (req: SuperAdminRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Token de autenticação necessário' });
    }

    const token = authHeader.substring(7);
    const decoded = verifySuperAdminToken(token);

    if (!decoded) {
        return res.status(401).json({ error: 'Token inválido ou expirado' });
    }

    try {
        const admin = await prisma.superAdmin.findUnique({
            where: { id: decoded.adminId },
            select: { id: true, email: true, active: true }
        });

        if (!admin || !admin.active) {
            return res.status(401).json({ error: 'Superadmin não encontrado ou inativo' });
        }

        req.superadmin = {
            id: admin.id,
            email: admin.email,
        };

        next();
    } catch (error) {
        return res.status(401).json({ error: 'Erro de autenticação' });
    }
};

export async function logSuperAdminAction(adminId: string, action: string, tenantId: string | null, details: string, ipAddress?: string) {
    try {
        await prisma.superAdminAuditLog.create({
            data: {
                adminId,
                action,
                tenantId,
                details,
                ipAddress: ipAddress || null,
            }
        });
    } catch (error) {
    }
}
