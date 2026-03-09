import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { getDescendantNodeIds, getVisibleUserIdsFromHierarchy, getVisibleDeptIdsFromHierarchy } from '../lib/hierarchy-cache';

const router = Router();

router.get('/log', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const visibleUserIds = user.role === 'ADMIN'
            ? (await (prisma.user as any).findMany({ where: { tenantId: user.tenantId }, select: { id: true } })).map((u: any) => u.id)
            : await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);

        const recentMessages = await prisma.message.findMany({
            where: {
                contact: user.role === 'AGENT'
                    ? { assignedUserId: user.id }
                    : user.role === 'MANAGER'
                        ? {
                            OR: [
                                { assignedUserId: { in: visibleUserIds } },
                                { departmentId: { in: await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId) } },
                            ]
                        }
                        : {},
            },
            orderBy: { timestamp: 'desc' },
            take: 50,
            include: {
                contact: { select: { id: true, name: true, assignedUser: { select: { name: true } }, department: { select: { name: true } } } },
            },
        });

        const activities = recentMessages.map((m: any) => ({
            id: m.id,
            type: m.isSystem ? 'system' : m.senderId !== null ? 'sent' : 'received',
            description: m.isSystem ? m.content : (m.senderId !== null ? `Mensagem enviada para ${m.contact.name}` : `Mensagem recebida de ${m.contact.name}`),
            contactName: m.contact.name,
            agentName: m.contact.assignedUser?.name || null,
            department: m.contact.department?.name || null,
            timestamp: m.timestamp,
        }));

        res.json(activities);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
