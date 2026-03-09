import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { productCreateSchema, productUpdateSchema } from '../schemas/routes.schema';
import logger from '../lib/logger';

const productLogger = logger.child({ module: 'products' });
const router = Router();

router.get('/', async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        if (!user || user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Acesso restrito a administradores' });
        }

        const products = await prisma.product.findMany({
            where: { tenantId: user.tenantId },
            orderBy: { name: 'asc' },
        });

        res.json(products);
    } catch (error: any) {
        productLogger.error({ error: error.message }, 'Failed to list products');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/search', async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ error: 'Não autenticado' });

        const { q } = req.query;
        const searchTerm = typeof q === 'string' ? q : '';

        const products = await prisma.product.findMany({
            where: {
                tenantId: user.tenantId,
                available: true,
                ...(searchTerm ? {
                    OR: [
                        { name: { contains: searchTerm, mode: 'insensitive' } },
                        { category: { contains: searchTerm, mode: 'insensitive' } },
                        { description: { contains: searchTerm, mode: 'insensitive' } },
                    ],
                } : {}),
            },
            orderBy: { name: 'asc' },
        });

        res.json(products);
    } catch (error: any) {
        productLogger.error({ error: error.message }, 'Failed to search products');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/', validate({ body: productCreateSchema }), async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        if (!user || user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Acesso restrito a administradores' });
        }

        const { name, category, description, concentration, unit, defaultQuantity, unitPrice, available, notes } = req.body;

        if (!name || name.trim() === '') {
            return res.status(400).json({ error: 'Nome do produto é obrigatório' });
        }

        const product = await prisma.product.create({
            data: {
                tenantId: user.tenantId,
                name: name.trim(),
                category: category || '',
                description: description || '',
                concentration: concentration || '',
                unit: unit || 'cápsulas',
                defaultQuantity: defaultQuantity || '60',
                unitPrice: typeof unitPrice === 'number' ? unitPrice : 0,
                available: available !== false,
                notes: notes || '',
            },
        });

        productLogger.info({ productId: product.id, tenantId: user.tenantId }, 'Product created');
        res.status(201).json(product);
    } catch (error: any) {
        productLogger.error({ error: error.message }, 'Failed to create product');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/:id', validate({ body: productUpdateSchema }), async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        if (!user || user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Acesso restrito a administradores' });
        }

        const { id } = req.params;
        const existing = await prisma.product.findFirst({
            where: { id, tenantId: user.tenantId },
        });

        if (!existing) {
            return res.status(404).json({ error: 'Produto não encontrado' });
        }

        const { name, category, description, concentration, unit, defaultQuantity, unitPrice, available, notes } = req.body;

        const product = await prisma.product.update({
            where: { id },
            data: {
                ...(name !== undefined ? { name: name.trim() } : {}),
                ...(category !== undefined ? { category } : {}),
                ...(description !== undefined ? { description } : {}),
                ...(concentration !== undefined ? { concentration } : {}),
                ...(unit !== undefined ? { unit } : {}),
                ...(defaultQuantity !== undefined ? { defaultQuantity } : {}),
                ...(unitPrice !== undefined ? { unitPrice: typeof unitPrice === 'number' ? unitPrice : existing.unitPrice } : {}),
                ...(available !== undefined ? { available } : {}),
                ...(notes !== undefined ? { notes } : {}),
            },
        });

        productLogger.info({ productId: id, tenantId: user.tenantId }, 'Product updated');
        res.json(product);
    } catch (error: any) {
        productLogger.error({ error: error.message }, 'Failed to update product');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/:id', async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        if (!user || user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Acesso restrito a administradores' });
        }

        const { id } = req.params;
        const existing = await prisma.product.findFirst({
            where: { id, tenantId: user.tenantId },
        });

        if (!existing) {
            return res.status(404).json({ error: 'Produto não encontrado' });
        }

        await prisma.product.deleteMany({ where: { id, tenantId: user.tenantId } });

        productLogger.info({ productId: id, tenantId: user.tenantId }, 'Product deleted');
        res.json({ success: true });
    } catch (error: any) {
        productLogger.error({ error: error.message }, 'Failed to delete product');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
