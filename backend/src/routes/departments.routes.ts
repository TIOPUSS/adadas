import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { getVisibleDeptIdsFromHierarchy } from '../lib/hierarchy-cache';

const router = Router();

router.get('/visible', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        let where: any = { tenantId: user.tenantId };
        if (user.role !== 'ADMIN') {
            const visibleDeptIds = await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);
            where.id = { in: visibleDeptIds };
        }

        const departments = await (prisma.department as any).findMany({
            where,
            include: {
                _count: { select: { users: true, contacts: true } },
                users: {
                    select: { id: true, name: true, role: true, status: true },
                    orderBy: { name: 'asc' },
                },
            },
            orderBy: { name: 'asc' },
        });
        res.json(departments);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
