import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { createPositionSchema } from '../schemas/common.schema';

const router = Router();

router.get('/', async (req: AuthRequest, res) => {
    try {
        const positions = await prisma.position.findMany({
            where: { tenantId: req.user!.tenantId },
            orderBy: { level: 'asc' },
            include: { _count: { select: { users: true } } }
        });
        res.json(positions);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/', validate({ body: createPositionSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { name, level, visibilityScope, color, icon } = req.body;
    try {
        const slug = name.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
        const position = await prisma.position.create({
            data: {
                name,
                slug,
                level: level || 0,
                visibilityScope: visibilityScope || 'self',
                color: color || 'gray',
                icon: icon || 'user',
                tenantId: req.user!.tenantId,
            }
        });
        res.json(position);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { id } = req.params;
    const { name, level, visibilityScope, color, icon } = req.body;
    try {
        const data: any = {};
        if (name !== undefined) {
            data.name = name;
            data.slug = name.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
        }
        if (level !== undefined) data.level = level;
        if (visibilityScope !== undefined) data.visibilityScope = visibilityScope;
        if (color !== undefined) data.color = color;
        if (icon !== undefined) data.icon = icon;

        const existing = await prisma.position.findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Position not found' });

        const position = await prisma.position.update({ where: { id, tenantId: user.tenantId }, data });
        res.json(position);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { id } = req.params;
    try {
        const existing = await prisma.position.findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Position not found' });

        await (prisma.user as any).updateMany({ where: { positionId: id, tenantId: user.tenantId }, data: { positionId: null } });
        await prisma.position.delete({ where: { id, tenantId: user.tenantId } });
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
