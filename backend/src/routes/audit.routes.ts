import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { auditService } from '../services/audit.service.simple';
import logger from '../lib/logger';
import { getDescendantNodeIds, getVisibleUserIdsFromHierarchy, getVisibleDeptIdsFromHierarchy } from '../lib/hierarchy-cache';

const router = Router();

router.get('/logs', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    if (user.role === 'AGENT') {
        return res.status(403).json({ error: 'Acesso negado' });
    }

    try {
        const {
            userId,
            action,
            resource,
            resourceId,
            departmentId,
            startDate,
            endDate,
            limit = 100,
            offset = 0
        } = req.query;

        const filters: any = {
            limit: Number(limit),
            offset: Number(offset)
        };

        if (userId) filters.userId = userId;
        if (action) filters.action = action;
        if (resource) filters.resource = resource;
        if (resourceId) filters.resourceId = resourceId;
        if (departmentId) filters.departmentId = departmentId;
        if (startDate) filters.startDate = new Date(startDate as string);
        if (endDate) filters.endDate = new Date(endDate as string);

        if (user.role === 'MANAGER') {
            const visibleUserIds = await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);
            const visibleDeptIds = await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);

            if (!filters.userId) {
                filters.userId = visibleUserIds[0];
            }
            if (!filters.departmentId) {
                filters.departmentId = visibleDeptIds[0];
            }
        }

        const result = await auditService.getAuditLogs(filters);

        result.logs = result.logs.map(log => ({
            ...log,
            metadata: log.metadata ? JSON.parse(log.metadata as unknown as string) : null
        }));

        res.json(result);
    } catch (error: any) {
        logger.error({ err: error }, 'Audit logs error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/stats', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    if (user.role === 'AGENT') {
        return res.status(403).json({ error: 'Acesso negado' });
    }

    try {
        const { period = '24h', departmentId, userId } = req.query;

        let targetDepartmentId = departmentId as string | undefined;
        let targetUserId = userId as string | undefined;

        if (user.role === 'MANAGER') {
            const visibleDeptIds = await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);
            const visibleUserIds = await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);

            if (targetDepartmentId && !visibleDeptIds.includes(targetDepartmentId)) {
                return res.status(403).json({ error: 'Acesso negado a este departamento' });
            }
            if (targetUserId && !visibleUserIds.includes(targetUserId)) {
                return res.status(403).json({ error: 'Acesso negado a este usuário' });
            }
        }

        const stats = await auditService.getAuditStats(targetDepartmentId, targetUserId, period as string);
        res.json(stats);
    } catch (error: any) {
        logger.error({ err: error }, 'Audit stats error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/log', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const { action, resource, resourceId, metadata } = req.body;

        if (!action || !resource || !resourceId) {
            return res.status(400).json({ error: 'Action, resource e resourceId são obrigatórios' });
        }

        await auditService.log({
            userId: user.id,
            action,
            resource,
            resourceId,
            metadata,
            departmentId: user.departmentId,
            ipAddress: req.ip,
            userAgent: req.get('User-Agent')
        });

        res.json({ success: true });
    } catch (error: any) {
        logger.error({ err: error }, 'Audit log error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
