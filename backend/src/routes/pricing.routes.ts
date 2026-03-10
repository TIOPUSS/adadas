import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { pricingCalculatorService } from '../services/pricing-calculator.service';
import { fcertaApiService } from '../services/fcerta-api.service';
import logger from '../lib/logger';

const router = Router();
const pricingLogger = logger.child({ service: 'pricing-routes' });

router.get('/rules', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user || !['ADMIN', 'SUPER'].includes(user.role)) return res.status(403).json({ error: 'Admin only' });

  try {
    const rules = await prisma.pricingRule.findMany({
      where: { tenantId: user.tenantId },
      include: { tiers: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(rules);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/rules', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

  try {
    const { id, name, type, fixedFactor, laborCost, minimumPrice, cmvPercent, adjustmentPercent, adjustmentFixed, isActive, tiers } = req.body;

    const { capsuleSizes, excipientCostPerGram, packagingCost } = req.body;

    const validType = ['fixed', 'blend'].includes(type) ? type : 'blend';
    const validFactor = Math.max(0.1, Math.min(fixedFactor ?? 2.5, 100));
    const validLabor = Math.max(0, laborCost ?? 45);
    const validMinPrice = Math.max(0, minimumPrice ?? 0);
    const validCmv = Math.max(0, Math.min(cmvPercent ?? 20, 100));
    const validAdjPercent = Math.max(-100, Math.min(adjustmentPercent ?? 0, 1000));
    const validAdjFixed = adjustmentFixed ?? 0;
    const validExcipientCost = Math.max(0, excipientCostPerGram ?? 0.02);
    const validPackagingCost = Math.max(0, packagingCost ?? 5);

    let validCapsuleSizes = '[]';
    if (Array.isArray(capsuleSizes)) {
      validCapsuleSizes = JSON.stringify(capsuleSizes.map((c: any) => ({
        size: String(c.size || '0'),
        capacityMg: Math.max(1, Number(c.capacityMg) || 500),
        pricePerUnit: Math.max(0, Number(c.pricePerUnit) || 0.08),
      })));
    } else if (typeof capsuleSizes === 'string') {
      validCapsuleSizes = capsuleSizes;
    }

    const ruleData = {
      tenantId: user.tenantId,
      name: (name || 'Padrão').substring(0, 100),
      type: validType,
      fixedFactor: validFactor,
      laborCost: validLabor,
      minimumPrice: validMinPrice,
      cmvPercent: validCmv,
      adjustmentPercent: validAdjPercent,
      adjustmentFixed: validAdjFixed,
      capsuleSizes: validCapsuleSizes,
      excipientCostPerGram: validExcipientCost,
      packagingCost: validPackagingCost,
      isActive: isActive ?? true,
    };

    let rule;
    if (id) {
      const existing = await prisma.pricingRule.findFirst({ where: { id, tenantId: user.tenantId } });
      if (!existing) return res.status(404).json({ error: 'Regra não encontrada' });
      rule = await prisma.pricingRule.update({
        where: { id },
        data: ruleData,
        include: { tiers: { orderBy: { sortOrder: 'asc' } } },
      });
    } else {
      rule = await prisma.pricingRule.create({
        data: ruleData,
        include: { tiers: { orderBy: { sortOrder: 'asc' } } },
      });
    }

    if (Array.isArray(tiers)) {
      await prisma.pricingTier.deleteMany({ where: { pricingRuleId: rule.id } });
      for (let i = 0; i < Math.min(tiers.length, 50); i++) {
        const t = tiers[i];
        await prisma.pricingTier.create({
          data: {
            pricingRuleId: rule.id,
            costFrom: Math.max(0, t.costFrom ?? 0),
            costTo: Math.max(0, t.costTo ?? 0),
            factor: Math.max(0.1, Math.min(t.factor ?? 2.5, 100)),
            sortOrder: i,
          },
        });
      }

      rule = await prisma.pricingRule.findUnique({
        where: { id: rule.id },
        include: { tiers: { orderBy: { sortOrder: 'asc' } } },
      });
    }

    pricingLogger.info({ ruleId: rule!.id, name: rule!.name, tenantId: user.tenantId }, 'Pricing rule saved');
    res.json(rule);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/rules/:id', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

  try {
    const existing = await prisma.pricingRule.findFirst({ where: { id: req.params.id, tenantId: user.tenantId } });
    if (!existing) return res.status(404).json({ error: 'Regra não encontrada' });
    await prisma.pricingRule.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/products', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user || !['ADMIN', 'SUPER'].includes(user.role)) return res.status(403).json({ error: 'Admin only' });

  try {
    const search = (req.query.search as string) || '';
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);

    const where: any = { tenantId: user.tenantId };
    if (search) {
      where.name = { contains: search, mode: 'insensitive' };
    }

    const [products, total] = await Promise.all([
      prisma.pricingProduct.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.pricingProduct.count({ where }),
    ]);

    res.json({ products, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/products', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

  try {
    const { id, fcCode, name, costPerGram, unit, category, isActive } = req.body;

    if (!name) return res.status(400).json({ error: 'Nome é obrigatório' });

    const data = {
      tenantId: user.tenantId,
      fcCode: fcCode || null,
      name: name.trim(),
      costPerGram: costPerGram ?? 0,
      unit: unit || 'g',
      category: category || null,
      isActive: isActive ?? true,
    };

    if (typeof data.costPerGram === 'number' && data.costPerGram < 0) data.costPerGram = 0;

    let product;
    if (id) {
      const existing = await prisma.pricingProduct.findFirst({ where: { id, tenantId: user.tenantId } });
      if (!existing) return res.status(404).json({ error: 'Produto não encontrado' });
      product = await prisma.pricingProduct.update({
        where: { id },
        data: { ...data, tenantId: user.tenantId },
      });
    } else {
      product = await prisma.pricingProduct.create({ data });
    }

    res.json(product);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/products/:id', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

  try {
    const existing = await prisma.pricingProduct.findFirst({ where: { id: req.params.id, tenantId: user.tenantId } });
    if (!existing) return res.status(404).json({ error: 'Produto não encontrado' });
    await prisma.pricingProduct.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/sync-fc', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

  try {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId: user.tenantId },
    });

    if (!config?.fcApiEnabled) {
      return res.status(400).json({ error: 'Integração com Formula Certa não está habilitada. Ative em Fluxo Comercial → Configurações.' });
    }

    const mode = config.fcMode === 'firebird' ? 'firebird' : (config.fcMode === 'cloud' ? 'cloud' : (config.fcMode === 'api' ? 'cloud' : 'agent'));
    if (mode === 'firebird' && (!config.fcFirebirdHost || !config.fcFirebirdDatabase)) {
      return res.status(400).json({ error: 'Conexão Firebird não configurada. Configure host e banco em Fluxo Comercial → Configurações.' });
    }
    if (mode === 'agent' && !config.fcAgentUrl) {
      return res.status(400).json({ error: 'FC Agent não configurado. Configure a URL do agente em Fluxo Comercial → Configurações.' });
    }
    if (mode === 'cloud' && !config.fcApiBaseUrl && !config.fcApiUsername) {
      return res.status(400).json({ error: 'Credenciais da API Cloud do Formula Certa não configuradas.' });
    }

    let totalSynced = 0;
    let totalNew = 0;
    let totalUpdated = 0;
    let errors = 0;

    const allProducts = await fcertaApiService.listAllProducts(user.tenantId);
    pricingLogger.info({ tenantId: user.tenantId, totalFromFC: allProducts.length }, 'FC products fetched for sync');

    const existingProducts = await prisma.pricingProduct.findMany({
      where: { tenantId: user.tenantId },
      select: { id: true, fcCode: true, name: true },
    });
    const byCode = new Map<string, string>();
    const byName = new Map<string, string>();
    for (const ep of existingProducts) {
      if (ep.fcCode) byCode.set(ep.fcCode, ep.id);
      byName.set(ep.name.toLowerCase(), ep.id);
    }

    for (const p of allProducts) {
      try {
        const name = (p.descricao || p.name || '').trim();
        if (!name) continue;

        const code = p.codigo || p.code || p.fcCode;
        const existingId = code
          ? byCode.get(String(code)) || byName.get(name.toLowerCase())
          : byName.get(name.toLowerCase());

        const cost = parseFloat(p.preco || p.price || p.costPerGram || 0) || 0;
        const stock = p.estoque != null ? parseFloat(p.estoque) : (p.stock != null ? parseFloat(p.stock) : (p.saldo != null ? parseFloat(p.saldo) : null));
        const productData = {
          tenantId: user.tenantId,
          fcCode: code ? String(code) : null,
          name,
          costPerGram: cost,
          unit: p.unidade || p.unit || 'g',
          category: p.categoria || p.category || null,
          stockGrams: stock != null && !isNaN(stock) ? stock : null,
          isActive: p.ativo !== undefined ? !!p.ativo : true,
          lastSyncedAt: new Date(),
        };

        if (existingId) {
          await prisma.pricingProduct.update({
            where: { id: existingId },
            data: productData,
          });
          totalUpdated++;
        } else {
          const created = await prisma.pricingProduct.create({ data: productData });
          if (code) byCode.set(String(code), created.id);
          byName.set(name.toLowerCase(), created.id);
          totalNew++;
        }
        totalSynced++;
      } catch (e: any) {
        errors++;
        pricingLogger.warn({ name: p.descricao || p.name, error: e.message }, 'Sync failed for product');
      }
    }

    const existingRule = await prisma.pricingRule.findFirst({ where: { tenantId: user.tenantId } });
    let ruleCreated = false;
    if (!existingRule && totalSynced > 0) {
      const rule = await prisma.pricingRule.create({
        data: {
          tenantId: user.tenantId,
          name: 'Padrão Farmácia',
          type: 'blend',
          fixedFactor: 2.5,
          laborCost: 29,
          minimumPrice: 80,
          cmvPercent: 30,
          capsuleSizes: JSON.stringify([
            { size: '5', capacityMg: 100, pricePerUnit: 0.05 },
            { size: '4', capacityMg: 145, pricePerUnit: 0.06 },
            { size: '3', capacityMg: 200, pricePerUnit: 0.06 },
            { size: '2', capacityMg: 260, pricePerUnit: 0.07 },
            { size: '1', capacityMg: 365, pricePerUnit: 0.07 },
            { size: '0', capacityMg: 500, pricePerUnit: 0.08 },
            { size: '00', capacityMg: 680, pricePerUnit: 0.10 },
            { size: '000', capacityMg: 1000, pricePerUnit: 0.15 },
          ]),
          excipientCostPerGram: 0.02,
          packagingCost: 5,
          adjustmentPercent: 0,
          adjustmentFixed: 0,
          isActive: true,
        },
      });
      const defaultTiers = [
        { costFrom: 0, costTo: 5, factor: 4.0, sortOrder: 0 },
        { costFrom: 5.01, costTo: 15, factor: 3.5, sortOrder: 1 },
        { costFrom: 15.01, costTo: 40, factor: 3.0, sortOrder: 2 },
        { costFrom: 40.01, costTo: 80, factor: 2.5, sortOrder: 3 },
        { costFrom: 80.01, costTo: 150, factor: 2.2, sortOrder: 4 },
        { costFrom: 150.01, costTo: 300, factor: 1.8, sortOrder: 5 },
        { costFrom: 300.01, costTo: 600, factor: 1.5, sortOrder: 6 },
        { costFrom: 600.01, costTo: 0, factor: 1.3, sortOrder: 7 },
      ];
      for (const t of defaultTiers) {
        await prisma.pricingTier.create({
          data: { pricingRuleId: rule.id, ...t },
        });
      }
      ruleCreated = true;
      pricingLogger.info({ tenantId: user.tenantId }, 'Default pricing rule created during sync');
    }

    pricingLogger.info({ tenantId: user.tenantId, totalSynced, totalNew, totalUpdated, errors }, 'FC product sync completed');
    res.json({ success: true, totalSynced, totalNew, totalUpdated, errors, ruleCreated });
  } catch (error: any) {
    pricingLogger.error({ error: error.message }, 'FC product sync failed');
    res.status(500).json({ error: error.message });
  }
});

router.post('/calculate', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const { ingredients, numberOfUnits, ruleId } = req.body;

    if (!Array.isArray(ingredients) || ingredients.length === 0) {
      return res.status(400).json({ error: 'Envie uma lista de ingredientes' });
    }

    const result = await pricingCalculatorService.calculate({
      tenantId: user.tenantId,
      ingredients,
      numberOfUnits: numberOfUnits || 1,
      ruleId,
    });

    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/stats', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user || !['ADMIN', 'SUPER'].includes(user.role)) return res.status(403).json({ error: 'Admin only' });

  try {
    const [rulesCount, productsCount, activeRule] = await Promise.all([
      prisma.pricingRule.count({ where: { tenantId: user.tenantId } }),
      prisma.pricingProduct.count({ where: { tenantId: user.tenantId } }),
      prisma.pricingRule.findFirst({
        where: { tenantId: user.tenantId, isActive: true },
        include: { tiers: true },
      }),
    ]);

    res.json({
      rulesCount,
      productsCount,
      activeRule: activeRule ? {
        name: activeRule.name,
        type: activeRule.type,
        fixedFactor: activeRule.fixedFactor,
        laborCost: activeRule.laborCost,
        cmvPercent: activeRule.cmvPercent,
        tiersCount: activeRule.tiers.length,
      } : null,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/firebird/schema', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user || !['ADMIN', 'SUPER'].includes(user.role)) return res.status(403).json({ error: 'Admin only' });

  try {
    const result = await fcertaApiService.getFirebirdSchema(user.tenantId);
    if (!result) return res.status(400).json({ error: 'Conexão Firebird não configurada ou inacessível' });
    res.json(result);
  } catch (error: any) {
    pricingLogger.error({ error: error.message }, 'Firebird schema fetch failed');
    res.status(500).json({ error: error.message });
  }
});

router.get('/firebird/table/:name', async (req: AuthRequest, res: Response) => {
  const user = req.user;
  if (!user || !['ADMIN', 'SUPER'].includes(user.role)) return res.status(403).json({ error: 'Admin only' });

  const limit = parseInt(req.query.limit as string) || 100;
  try {
    const result = await fcertaApiService.getFirebirdTableData(user.tenantId, req.params.name, limit);
    if (!result) return res.status(404).json({ error: `Tabela "${req.params.name}" não encontrada` });
    res.json(result);
  } catch (error: any) {
    pricingLogger.error({ table: req.params.name, error: error.message }, 'Firebird table data fetch failed');
    res.status(500).json({ error: error.message });
  }
});

export default router;
