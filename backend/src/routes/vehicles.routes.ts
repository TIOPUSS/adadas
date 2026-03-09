import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import logger from '../lib/logger';

const vehicleLogger = logger.child({ module: 'vehicles' });
const router = Router();

router.get('/', async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ error: 'Não autenticado' });

        const { status } = req.query;
        const where: any = { tenantId: user.tenantId };
        if (status && typeof status === 'string') where.status = status;

        const vehicles = await prisma.vehicle.findMany({
            where,
            orderBy: { createdAt: 'desc' },
        });

        res.json(vehicles);
    } catch (error: any) {
        vehicleLogger.error({ error: error.message }, 'Failed to list vehicles');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/:id', async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ error: 'Não autenticado' });

        const vehicle = await prisma.vehicle.findFirst({
            where: { id: req.params.id, tenantId: user.tenantId },
        });

        if (!vehicle) return res.status(404).json({ error: 'Veículo não encontrado' });
        res.json(vehicle);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/', async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        if (!user || user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Acesso restrito a administradores' });
        }

        const { title, description, price, status } = req.body;
        if (!title || typeof title !== 'string' || title.trim().length === 0) {
            return res.status(400).json({ error: 'Título é obrigatório' });
        }

        const vehicle = await prisma.vehicle.create({
            data: {
                tenantId: user.tenantId,
                title: title.trim(),
                description: (description || '').trim(),
                price: typeof price === 'number' ? price : parseFloat(price) || 0,
                status: status || 'disponivel',
            },
        });

        vehicleLogger.info({ vehicleId: vehicle.id, title: vehicle.title }, 'Vehicle created');
        res.status(201).json(vehicle);
    } catch (error: any) {
        vehicleLogger.error({ error: error.message }, 'Failed to create vehicle');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.patch('/:id', async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        if (!user || user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Acesso restrito a administradores' });
        }

        const existing = await prisma.vehicle.findFirst({
            where: { id: req.params.id, tenantId: user.tenantId },
        });
        if (!existing) return res.status(404).json({ error: 'Veículo não encontrado' });

        const { title, description, price, status } = req.body;
        const data: any = {};
        if (title !== undefined) data.title = title.trim();
        if (description !== undefined) data.description = description.trim();
        if (price !== undefined) data.price = typeof price === 'number' ? price : parseFloat(price) || 0;
        if (status !== undefined) data.status = status;

        const vehicle = await prisma.vehicle.update({
            where: { id: req.params.id },
            data,
        });

        res.json(vehicle);
    } catch (error: any) {
        vehicleLogger.error({ error: error.message }, 'Failed to update vehicle');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/:id', async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        if (!user || user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Acesso restrito a administradores' });
        }

        const existing = await prisma.vehicle.findFirst({
            where: { id: req.params.id, tenantId: user.tenantId },
        });
        if (!existing) return res.status(404).json({ error: 'Veículo não encontrado' });

        await prisma.vehicle.delete({ where: { id: req.params.id } });
        res.json({ success: true });
    } catch (error: any) {
        vehicleLogger.error({ error: error.message }, 'Failed to delete vehicle');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
