import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { presenceService } from '../services/presence.service';
import logger from '../lib/logger';

function stripPassword(user: any): any {
    if (!user) return user;
    const { password, ...rest } = user;
    if (rest.subordinates && Array.isArray(rest.subordinates)) {
        rest.subordinates = rest.subordinates.map(stripPassword);
    }
    if (rest.manager && typeof rest.manager === 'object') {
        rest.manager = stripPassword(rest.manager);
    }
    if (rest.assignedUser && typeof rest.assignedUser === 'object') {
        rest.assignedUser = stripPassword(rest.assignedUser);
    }
    return rest;
}

const router = Router();

router.get('/members', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    if (user.role === 'AGENT') return res.status(403).json({ error: 'Acesso negado' });

    try {
        const allUsers = await (prisma.user as any).findMany({
            where: { tenantId: user.tenantId },
            include: {
                department: true,
                position: true,
                manager: { select: { id: true, name: true } },
                subordinates: {
                    select: { id: true, name: true, role: true, status: true, department: true, position: true, managerId: true },
                },
                userDepartments: { include: { department: true }, orderBy: { isPrimary: 'desc' } },
                _count: { select: { assignedContacts: true, subordinates: true } }
            },
            orderBy: { name: 'asc' }
        });

        const applyPresence = (users: any[]) => users.map((u: any) => {
            const safe = stripPassword(u);
            return {
                ...safe,
                status: presenceService.isOnline(u.id) ? 'Online' : 'Offline',
                subordinates: safe.subordinates?.map((s: any) => ({
                    ...s,
                    status: presenceService.isOnline(s.id) ? 'Online' : 'Offline',
                })),
            };
        });

        if (user.role === 'ADMIN') {
            return res.json(applyPresence(allUsers));
        }

        if (user.role === 'MANAGER') {
            const collectSubordinateIds = (managerId: string, users: any[]): Set<string> => {
                const ids = new Set<string>();
                const directReports = users.filter((u: any) => u.managerId === managerId);
                for (const dr of directReports) {
                    ids.add(dr.id);
                    const childIds = collectSubordinateIds(dr.id, users);
                    childIds.forEach((cid: string) => ids.add(cid));
                }
                return ids;
            };

            const subordinateIds = collectSubordinateIds(user.id, allUsers);
            subordinateIds.add(user.id);

            const filtered = allUsers.filter((u: any) => subordinateIds.has(u.id));
            return res.json(applyPresence(filtered));
        }

        return res.status(403).json({ error: 'Acesso negado' });
    } catch (error: any) {
        logger.error({ err: error }, 'Error fetching team members');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
