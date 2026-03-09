import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { presenceService } from '../services/presence.service';
import { getVisibleUserIdsFromHierarchy } from '../lib/hierarchy-cache';

const router = Router();

router.post('/heartbeat', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    try {
        presenceService.heartbeat(user.id);
        res.json({ ok: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    try {
        let visibleUserIds: string[];
        if (user.role === 'ADMIN') {
            const allUsers = await (prisma.user as any).findMany({ where: { tenantId: user.tenantId }, select: { id: true } });
            visibleUserIds = allUsers.map((u: any) => u.id);
        } else if (user.role === 'AGENT') {
            visibleUserIds = [user.id];
        } else {
            visibleUserIds = await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);
            if (!visibleUserIds.includes(user.id)) visibleUserIds.push(user.id);
        }

        const onlineIds = presenceService.getOnlineFromList(visibleUserIds);
        const statusMap: Record<string, string> = {};
        visibleUserIds.forEach(id => {
            statusMap[id] = onlineIds.includes(id) ? 'Online' : 'Offline';
        });

        res.json({ statusMap, onlineCount: onlineIds.length, totalVisible: visibleUserIds.length });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
