import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { hierarchyGraphSchema, hierarchyNodeCreateSchema, hierarchyNodeUpdateSchema, hierarchyBulkSchema } from '../schemas/routes.schema';
import logger from '../lib/logger';
import { getDescendantNodeIds, invalidateHierarchyCache, getVisibleUserIdsFromHierarchy, getVisibleDeptIdsFromHierarchy } from '../lib/hierarchy-cache';

const router = Router();

router.get('/', async (req: AuthRequest, res) => {
    try {
        const config = await prisma.hierarchyConfig.findFirst({
            where: { name: 'default', tenantId: req.user!.tenantId },
            orderBy: { updatedAt: 'desc' }
        });
        res.json(config ? JSON.parse(config.graphData) : { nodes: [], edges: [] });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/', validate({ body: hierarchyGraphSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { nodes, edges } = req.body;
    try {
        const departmentNodes = (nodes || []).filter((n: any) => n.type === 'department');
        for (const deptNode of departmentNodes) {
            const deptName = deptNode.label?.trim();
            if (!deptName) continue;
            const existing = await prisma.department.findFirst({ where: { name: deptName, tenantId: user.tenantId } });
            if (!existing) {
                await prisma.department.create({
                    data: { name: deptName, color: deptNode.color || 'blue', tenantId: user.tenantId }
                });
            }
        }

        const existingConfig = await prisma.hierarchyConfig.findFirst({ where: { name: 'default', tenantId: user.tenantId } });
        const graphData = JSON.stringify({ nodes, edges });

        if (existingConfig) {
            await prisma.hierarchyConfig.update({
                where: { id: existingConfig.id },
                data: { graphData }
            });
        } else {
            await prisma.hierarchyConfig.create({
                data: { name: 'default', graphData, tenantId: user.tenantId }
            });
        }

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/nodes', async (req: AuthRequest, res) => {
    try {
        const nodes = await prisma.hierarchyNode.findMany({
            where: { tenantId: req.user!.tenantId },
            orderBy: { createdAt: 'asc' }
        });
        res.json(nodes);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/nodes', validate({ body: hierarchyNodeCreateSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { type, label, color, status, parentId, userId, departmentId, positionX, positionY } = req.body;
    try {
        const node = await prisma.hierarchyNode.create({
            data: {
                type,
                label,
                color: color || 'blue',
                status: status || 'online',
                parentId: parentId || null,
                userId: userId || null,
                departmentId: departmentId || null,
                positionX: positionX || 0,
                positionY: positionY || 0,
                tenantId: user.tenantId,
            }
        });
        invalidateHierarchyCache(user.tenantId);
        res.json(node);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/nodes/:id', validate({ body: hierarchyNodeUpdateSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { id } = req.params;
    const { type, label, color, status, parentId, userId, departmentId, positionX, positionY } = req.body;
    try {
        const existing = await prisma.hierarchyNode.findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Node not found' });

        const data: any = {};
        if (type !== undefined) data.type = type;
        if (label !== undefined) data.label = label;
        if (color !== undefined) data.color = color;
        if (status !== undefined) data.status = status;
        if (parentId !== undefined) data.parentId = parentId || null;
        if (userId !== undefined) data.userId = userId || null;
        if (departmentId !== undefined) data.departmentId = departmentId || null;
        if (positionX !== undefined) data.positionX = positionX;
        if (positionY !== undefined) data.positionY = positionY;

        const node = await prisma.hierarchyNode.update({
            where: { id, tenantId: user.tenantId },
            data
        });
        invalidateHierarchyCache(user.tenantId);
        res.json(node);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/nodes/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { id } = req.params;
    try {
        const existing = await prisma.hierarchyNode.findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Node not found' });

        const descendantIds = await getDescendantNodeIds(id, user.tenantId);
        if (descendantIds.length > 0) {
            await prisma.hierarchyNode.deleteMany({
                where: { id: { in: descendantIds }, tenantId: user.tenantId }
            });
        }
        await prisma.hierarchyNode.delete({ where: { id, tenantId: user.tenantId } });
        invalidateHierarchyCache(user.tenantId);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/nodes/bulk', validate({ body: hierarchyBulkSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { nodes } = req.body;
    if (!Array.isArray(nodes)) return res.status(400).json({ error: 'nodes must be an array' });

    try {
        await prisma.hierarchyNode.deleteMany({ where: { tenantId: user.tenantId } });

        const created = [];
        for (const n of nodes) {
            const node = await prisma.hierarchyNode.create({
                data: {
                    id: n.id,
                    type: n.type,
                    label: n.label,
                    color: n.color || 'blue',
                    status: n.status || 'online',
                    parentId: null,
                    userId: n.userId || null,
                    departmentId: n.departmentId || null,
                    positionX: n.positionX || 0,
                    positionY: n.positionY || 0,
                    tenantId: user.tenantId,
                }
            });
            created.push(node);
        }

        for (const n of nodes) {
            if (n.parentId) {
                await prisma.hierarchyNode.update({
                    where: { id: n.id, tenantId: user.tenantId },
                    data: { parentId: n.parentId }
                });
            }
        }

        for (const n of nodes) {
            if (n.type === 'department' && n.label) {
                const existing = await prisma.department.findFirst({ where: { name: n.label, tenantId: user.tenantId } });
                if (!existing) {
                    const dept = await prisma.department.create({
                        data: { name: n.label, color: n.color || 'blue', tenantId: user.tenantId }
                    });
                    await prisma.hierarchyNode.update({
                        where: { id: n.id, tenantId: user.tenantId },
                        data: { departmentId: dept.id }
                    });
                } else {
                    await prisma.hierarchyNode.update({
                        where: { id: n.id, tenantId: user.tenantId },
                        data: { departmentId: existing.id }
                    });
                }
            }
        }

        invalidateHierarchyCache(user.tenantId);
        res.json({ success: true, count: created.length });
    } catch (error: any) {
        logger.error({ err: error }, 'Bulk hierarchy save error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/nodes/visibility', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const visibleUserIds = await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);
        const visibleDeptIds = await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);
        res.json({ visibleUserIds, visibleDeptIds });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
