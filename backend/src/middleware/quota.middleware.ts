import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware';
import { prisma } from '../lib/prisma';
import logger from '../lib/logger';

export async function checkUserQuota(req: AuthRequest, res: Response, next: NextFunction) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Não autenticado' });

    try {
        const result = await prisma.$queryRaw<{ maxUsers: number; current_count: bigint }[]>`
            SELECT t."maxUsers", COUNT(u.id) as current_count
            FROM tenants t
            LEFT JOIN users u ON u."tenantId" = t.id
            WHERE t.id = ${tenantId}
            GROUP BY t."maxUsers"
        `;

        if (result.length > 0) {
            const { maxUsers, current_count } = result[0];
            const count = Number(current_count);
            if (count >= maxUsers) {
                logger.warn({ tenantId, count, maxUsers }, 'User quota exceeded');
                return res.status(429).json({
                    error: `Limite de usuários do seu plano atingido (${count}/${maxUsers}). Entre em contato com o suporte para aumentar.`,
                    quota: { current: count, max: maxUsers, resource: 'users' },
                });
            }
        }
        next();
    } catch (err) {
        logger.error({ err, tenantId }, 'Error checking user quota');
        next();
    }
}

export async function checkContactQuota(req: AuthRequest, res: Response, next: NextFunction) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Não autenticado' });

    try {
        const result = await prisma.$queryRaw<{ maxContacts: number; current_count: bigint }[]>`
            SELECT t."maxContacts", COUNT(c.id) as current_count
            FROM tenants t
            LEFT JOIN contacts c ON c."tenantId" = t.id
            WHERE t.id = ${tenantId}
            GROUP BY t."maxContacts"
        `;

        if (result.length > 0) {
            const { maxContacts, current_count } = result[0];
            const count = Number(current_count);
            if (count >= maxContacts) {
                logger.warn({ tenantId, count, maxContacts }, 'Contact quota exceeded');
                return res.status(429).json({
                    error: `Limite de contatos do seu plano atingido (${count}/${maxContacts}). Entre em contato com o suporte para aumentar.`,
                    quota: { current: count, max: maxContacts, resource: 'contacts' },
                });
            }
        }
        next();
    } catch (err) {
        logger.error({ err, tenantId }, 'Error checking contact quota');
        next();
    }
}

export async function checkMessageQuota(req: AuthRequest, res: Response, next: NextFunction) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Não autenticado' });

    try {
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);

        const result = await prisma.$queryRaw<{ maxMessagesMonth: number; current_count: bigint }[]>`
            SELECT t."maxMessagesMonth", COUNT(m.id) as current_count
            FROM tenants t
            LEFT JOIN messages m ON m."tenantId" = t.id AND m.timestamp >= ${startOfMonth}
            WHERE t.id = ${tenantId}
            GROUP BY t."maxMessagesMonth"
        `;

        if (result.length > 0) {
            const { maxMessagesMonth, current_count } = result[0];
            const count = Number(current_count);
            if (count >= maxMessagesMonth) {
                logger.warn({ tenantId, count, maxMessagesMonth }, 'Message quota exceeded');
                return res.status(429).json({
                    error: `Limite de mensagens mensais do seu plano atingido (${count}/${maxMessagesMonth}). Entre em contato com o suporte para aumentar.`,
                    quota: { current: count, max: maxMessagesMonth, resource: 'messages' },
                });
            }
        }
        next();
    } catch (err) {
        logger.error({ err, tenantId }, 'Error checking message quota');
        next();
    }
}
