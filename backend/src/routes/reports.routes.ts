import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { getVisibleUserIdsFromHierarchy, getVisibleDeptIdsFromHierarchy } from '../lib/hierarchy-cache';

const router = Router();

router.get('/summary', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const tenantId = user.tenantId;
        const visibleUserIds = user.role === 'ADMIN'
            ? (await (prisma.user as any).findMany({ where: { tenantId }, select: { id: true } })).map((u: any) => u.id)
            : await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);

        const visibleDeptIds = user.role === 'ADMIN'
            ? (await (prisma.department as any).findMany({ where: { tenantId }, select: { id: true } })).map((d: any) => d.id)
            : await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);

        const contactWhere: any = { tenantId };
        if (user.role === 'AGENT') {
            contactWhere.assignedUserId = user.id;
        } else if (user.role === 'MANAGER') {
            contactWhere.OR = [
                { assignedUserId: { in: visibleUserIds } },
                { departmentId: { in: visibleDeptIds } },
            ];
        }

        const [totalContacts, byStatus, byLifecycle, byDept, agentPerformance] = await Promise.all([
            prisma.contact.count({ where: contactWhere }),
            (prisma.contact as any).groupBy({ by: ['status'], _count: true, where: contactWhere }),
            (prisma.contact as any).groupBy({ by: ['lifecycleStatus'], _count: true, where: contactWhere }),
            (prisma.contact as any).groupBy({ by: ['departmentId'], _count: true, where: contactWhere }),
            (prisma.contact as any).groupBy({ by: ['assignedUserId'], _count: true, where: { ...contactWhere, assignedUserId: { not: null } } }),
        ]);

        const departments = await (prisma.department as any).findMany({ where: { id: { in: visibleDeptIds } }, select: { id: true, name: true, color: true } });
        const agents = await (prisma.user as any).findMany({ where: { id: { in: visibleUserIds } }, select: { id: true, name: true, role: true, department: { select: { name: true } } } });

        res.json({
            totalContacts,
            byStatus: byStatus.map((s: any) => ({ status: s.status, count: s._count })),
            byLifecycle: byLifecycle.map((l: any) => ({ lifecycle: l.lifecycleStatus, count: l._count })),
            byDepartment: byDept.map((d: any) => ({
                departmentId: d.departmentId,
                name: departments.find((dept: any) => dept.id === d.departmentId)?.name || 'Sem Depto',
                color: departments.find((dept: any) => dept.id === d.departmentId)?.color || 'gray',
                count: d._count,
            })),
            agentPerformance: agentPerformance.map((a: any) => {
                const agent = agents.find((ag: any) => ag.id === a.assignedUserId);
                return { userId: a.assignedUserId, name: agent?.name || 'Desconhecido', role: agent?.role, department: agent?.department?.name, contactCount: a._count };
            }).sort((a: any, b: any) => b.contactCount - a.contactCount),
        });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
