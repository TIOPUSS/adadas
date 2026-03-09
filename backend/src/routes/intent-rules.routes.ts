import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { intentRuleCreateSchema, intentRuleUpdateSchema } from '../schemas/routes.schema';

const router = Router();

router.get('/', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const rules = await prisma.intentRule.findMany({
            where: { tenantId: user.tenantId },
            include: { department: true },
            orderBy: { priority: 'desc' },
        });
        res.json(rules);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/', validate({ body: intentRuleCreateSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    const { intentName, description, keywords, departmentId, priority, autoAssign } = req.body;
    if (!intentName || !keywords || !departmentId) {
        return res.status(400).json({ error: 'intentName, keywords e departmentId são obrigatórios' });
    }
    try {
        const rule = await prisma.intentRule.create({
            data: {
                tenantId: user.tenantId,
                intentName,
                description: description || null,
                keywords,
                departmentId,
                priority: priority || 0,
                autoAssign: autoAssign || false,
            },
            include: { department: true },
        });
        res.json(rule);
    } catch (error: any) {
        if (error.code === 'P2002') {
            return res.status(400).json({ error: 'Já existe uma regra com esse nome de intenção' });
        }
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/:id', validate({ body: intentRuleUpdateSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    const { id } = req.params;
    const { intentName, description, keywords, departmentId, priority, active, autoAssign } = req.body;
    try {
        const data: any = {};
        if (intentName !== undefined) data.intentName = intentName;
        if (description !== undefined) data.description = description;
        if (keywords !== undefined) data.keywords = keywords;
        if (departmentId !== undefined) data.departmentId = departmentId;
        if (priority !== undefined) data.priority = priority;
        if (active !== undefined) data.active = active;
        if (autoAssign !== undefined) data.autoAssign = autoAssign;

        const existingRule = await prisma.intentRule.findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existingRule) return res.status(404).json({ error: 'Rule not found' });

        const rule = await prisma.intentRule.update({
            where: { id },
            data,
            include: { department: true },
        });
        res.json(rule);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    const { id } = req.params;
    try {
        const existingRule = await prisma.intentRule.findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existingRule) return res.status(404).json({ error: 'Rule not found' });

        await prisma.intentRule.deleteMany({ where: { id, tenantId: user.tenantId } });
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
