import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { quoteStatusSchema } from '../schemas/routes.schema';
import { visionService, CompoundInfo } from '../services/vision.service';
import { pricingAgentService, PriceRequest } from '../services/pricing-agent.service';
import { fcertaApiService } from '../services/fcerta-api.service';
import { getLLMProvider } from '../services/llm';
import { decryptIfNeeded } from '../lib/crypto';
import logger from '../lib/logger';

const quoteLogger = logger.child({ service: 'manual-quote' });
const router = Router();

router.get('/', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        let config = await prisma.commercialConfig.findUnique({ where: { tenantId: user.tenantId } });
        if (!config) {
            config = await prisma.commercialConfig.create({
                data: { tenantId: user.tenantId }
            });
        }
        res.json(config);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const allowedFields = [
            'enabled', 'pricingApiUrl', 'pricingApiKey', 'pricingApiMethod',
            'marginPercent', 'baseManipulationFee', 'minimumFormulaPrice', 'discountRules', 'formulaGreeting', 'askFormulaMessage',
            'askRecipeMessage', 'invalidRecipeMessage', 'quoteIntroMessage',
            'quoteFooterMessage', 'noFormulaMessage', 'visionModel',
            'commercialLlmProvider', 'maxRetries',
            'defaultDiscountPercent', 'loyaltyDiscountPercent', 'loyaltyOrderThreshold',
            'competitorPhrases', 'discountOfferMessage', 'loyaltyDiscountMessage',
            'competitorHandoffMessage', 'quoteRefusalMessage',
            'upsellEnabled', 'upsellTemplates', 'upsellMessage', 'upsellRefusalMessage',
            'deliveryEnabled', 'deliveryAskMessage', 'deliveryAddressMessage',
            'deliveryFeeCuritiba', 'deliveryFeeMetro', 'freeShippingThreshold',
            'freeShippingMessage', 'deliveryFeeMessage', 'pickupAddress', 'pickupHours',
            'pickupMessage', 'curitibaCepRanges', 'metroCepRanges',
            'paymentMethods', 'pixKey', 'pixKeyType', 'paymentMessage',
            'pixConfirmMessage', 'orderConfirmMessage',
            'paymentGatewayProvider', 'paymentGatewayApiKey', 'paymentGatewaySecret',
            'paymentGatewaySandbox', 'paymentWebhookSecret', 'paymentLinkExpiry',
            'paymentFallbackTimeout', 'paymentFallbackMessage',
            'followupEnabled', 'followup2hMessage', 'followup24hMessage', 'followup48hMessage',
            'followup2hDelay', 'followup24hDelay', 'followup48hDelay', 'followupCouponPercent',
            'postSaleEnabled', 'thankYouMessage', 'shippingEstimateDays', 'shippingInfoMessage',
            'pickupReadyMessage', 'externalSyncEnabled', 'externalSyncApiUrl',
            'externalSyncApiKey', 'trackingUrlTemplate',
            'fcApiEnabled', 'fcApiBaseUrl', 'fcApiUsername', 'fcApiPassword',
            'fcTenantId', 'fcSyncInterval', 'fcAutoSyncOrders', 'fcStatusMapping',
        ];
        const data: any = {};
        for (const field of allowedFields) {
            if (req.body[field] !== undefined) data[field] = req.body[field];
        }
        const config = await prisma.commercialConfig.upsert({
            where: { tenantId: user.tenantId },
            update: data,
            create: { tenantId: user.tenantId, ...data },
        });
        res.json(config);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/quotes', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    try {
        const quotes = await prisma.quote.findMany({
            where: { tenantId: user.tenantId },
            include: { contact: { select: { name: true, pushName: true, remoteJid: true } } },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        res.json(quotes);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/quotes/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    try {
        const quote = await prisma.quote.findFirst({
            where: { id: req.params.id, tenantId: user.tenantId },
            include: { contact: { select: { name: true, pushName: true, remoteJid: true } } },
        });
        if (!quote) return res.status(404).json({ error: 'Quote not found' });
        res.json(quote);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/quotes/:id/status', validate({ body: quoteStatusSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    const { status } = req.body;
    if (!['pending', 'accepted', 'rejected', 'expired'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
    }
    try {
        const quote = await prisma.quote.findFirst({
            where: { id: req.params.id, tenantId: user.tenantId },
        });
        if (!quote) return res.status(404).json({ error: 'Quote not found' });
        const updated = await prisma.quote.update({
            where: { id: req.params.id },
            data: { status },
        });
        res.json(updated);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/quotes/extract', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || (user.role !== 'ADMIN' && user.role !== 'AGENT')) return res.status(403).json({ error: 'Acesso restrito' });
    const { text } = req.body;
    if (!text || typeof text !== 'string' || text.trim().length < 3) {
        return res.status(400).json({ error: 'Texto da fórmula é obrigatório (mínimo 3 caracteres)' });
    }
    try {
        const tenant = await prisma.tenant.findUnique({ where: { id: user.tenantId } });
        const googleApiKey = decryptIfNeeded(tenant?.googleApiKey ?? null) || process.env.GOOGLE_API_KEY;

        let compounds: CompoundInfo[] = [];
        let rawText = text.trim();

        if (googleApiKey) {
            try {
                const result = await visionService.analyzeText(rawText, googleApiKey);
                compounds = result.compounds;
            } catch (visionErr: any) {
                quoteLogger.warn({ error: visionErr.message }, 'Vision text analysis failed, falling back to LLM');
            }
        }

        if (compounds.length === 0) {
            const groqKey = decryptIfNeeded(tenant?.groqApiKey ?? null);
            const provider = getLLMProvider(groqKey || undefined);
            const result = await provider.complete({
                messages: [
                    {
                        role: 'system',
                        content: `Você é um farmacêutico especialista em fórmulas magistrais. Analise o texto e extraia os compostos farmacêuticos.

RESPONDA em JSON:
{
  "compounds": [
    { "name": "nome do composto", "concentration": "concentração", "quantity": "quantidade", "unit": "unidade" }
  ]
}

Exemplos:
- Magnésio quelato 300mg → name: "Magnésio Quelato", concentration: "300mg", quantity: "60", unit: "cápsulas"
- Vitamina D3 2000UI → name: "Vitamina D3", concentration: "2000UI", quantity: "60", unit: "cápsulas"
- Minoxidil 5% 100ml → name: "Minoxidil", concentration: "5%", quantity: "100", unit: "ml"

Se a quantidade não for especificada, use "60" como padrão para cápsulas e "100" para ml.`,
                    },
                    { role: 'user', content: rawText },
                ],
                temperature: 0.1,
                maxTokens: 800,
                jsonMode: true,
            });
            try {
                const parsed = JSON.parse(result.content);
                compounds = (parsed.compounds || []).map((c: any) => ({
                    name: c.name || '',
                    concentration: c.concentration || '',
                    quantity: c.quantity || '60',
                    unit: c.unit || 'cápsulas',
                }));
            } catch {
                return res.status(422).json({ error: 'Não foi possível interpretar a fórmula' });
            }
        }

        quoteLogger.info({ tenantId: user.tenantId, compoundsCount: compounds.length }, 'Compounds extracted from text');
        res.json({ compounds, rawText });
    } catch (error: any) {
        quoteLogger.error({ error: error.message }, 'Extract compounds failed');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/quotes/price-check', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || (user.role !== 'ADMIN' && user.role !== 'AGENT')) return res.status(403).json({ error: 'Acesso restrito' });
    const { compounds } = req.body;
    if (!Array.isArray(compounds) || compounds.length === 0) {
        return res.status(400).json({ error: 'Lista de compostos é obrigatória' });
    }
    try {
        const config = await prisma.commercialConfig.findUnique({ where: { tenantId: user.tenantId } });
        const marginPercent = config?.marginPercent || 0;

        const priceRequests: PriceRequest[] = compounds.map((c: any) => ({
            name: c.name || '',
            concentration: c.concentration || '',
            quantity: c.quantity || '1',
            unit: c.unit || '',
        }));

        const prices = await pricingAgentService.fetchPrices(
            priceRequests,
            config?.pricingApiUrl || '',
            config?.pricingApiKey || '',
            config?.pricingApiMethod || 'http',
            user.tenantId,
        );

        if (config?.fcApiEnabled && config?.fcMode === 'agent' && config?.fcAgentUrl) {
            const missingIdx = prices.map((p, i) => p.unitPrice === 0 ? i : -1).filter(i => i >= 0);
            if (missingIdx.length > 0) {
                try {
                    const batchRequest = missingIdx.map(idx => ({
                        name: priceRequests[idx].name,
                        quantity: priceRequests[idx].quantity,
                    }));
                    const batchResults = await Promise.race([
                        fcertaApiService.batchPricing(user.tenantId, batchRequest),
                        new Promise<any[]>((_, reject) => setTimeout(() => reject(new Error('FC batch timeout')), 8000)),
                    ]);
                    missingIdx.forEach((priceIdx, batchIdx) => {
                        const result = batchResults[batchIdx];
                        if (result?.found && result.preco && result.preco > 0) {
                            const qty = parseFloat(priceRequests[priceIdx].quantity) || 1;
                            prices[priceIdx] = {
                                ...prices[priceIdx],
                                unitPrice: result.preco,
                                totalPrice: result.precoPorQtd ?? parseFloat((result.preco * qty).toFixed(2)),
                                notes: `Catálogo FC: ${result.descricao || priceRequests[priceIdx].name}`,
                            };
                        }
                    });
                } catch (e: any) {
                    quoteLogger.warn({ error: e.message }, 'FC batch pricing failed during price-check');
                }
            }
        }

        const quote = pricingAgentService.calculateQuote(prices, marginPercent, config?.discountRules || undefined);

        quoteLogger.info({ tenantId: user.tenantId, itemCount: prices.length, total: quote.finalPrice }, 'Price check completed');
        res.json({
            items: quote.items,
            subtotal: quote.subtotal,
            margin: quote.margin,
            marginAmount: quote.marginAmount,
            finalPrice: quote.finalPrice,
        });
    } catch (error: any) {
        quoteLogger.error({ error: error.message }, 'Price check failed');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/quotes/generate', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || (user.role !== 'ADMIN' && user.role !== 'AGENT')) return res.status(403).json({ error: 'Acesso restrito' });
    const { compounds, contactId, rawText, customerName } = req.body;
    if (!Array.isArray(compounds) || compounds.length === 0) {
        return res.status(400).json({ error: 'Lista de compostos é obrigatória' });
    }
    try {
        const config = await prisma.commercialConfig.findUnique({ where: { tenantId: user.tenantId } });
        const marginPercent = config?.marginPercent || 0;

        const priceRequests: PriceRequest[] = compounds.map((c: any) => ({
            name: c.name || '',
            concentration: c.concentration || '',
            quantity: c.quantity || '1',
            unit: c.unit || '',
        }));

        const prices = await pricingAgentService.fetchPrices(
            priceRequests,
            config?.pricingApiUrl || '',
            config?.pricingApiKey || '',
            config?.pricingApiMethod || 'http',
            user.tenantId,
        );

        const fcCatalogHit = new Set<number>();

        if (config?.fcApiEnabled && config?.fcMode === 'agent' && config?.fcAgentUrl) {
            const missingIdx = prices.map((p, i) => p.unitPrice === 0 ? i : -1).filter(i => i >= 0);
            if (missingIdx.length > 0) {
                try {
                    const batchRequest = missingIdx.map(idx => ({
                        name: priceRequests[idx].name,
                        quantity: priceRequests[idx].quantity,
                    }));
                    const batchResults = await Promise.race([
                        fcertaApiService.batchPricing(user.tenantId, batchRequest),
                        new Promise<any[]>((_, reject) => setTimeout(() => reject(new Error('FC batch timeout')), 8000)),
                    ]);
                    missingIdx.forEach((priceIdx, batchIdx) => {
                        const result = batchResults[batchIdx];
                        if (result?.found && result.preco && result.preco > 0) {
                            const qty = parseFloat(priceRequests[priceIdx].quantity) || 1;
                            prices[priceIdx] = {
                                ...prices[priceIdx],
                                unitPrice: result.preco,
                                totalPrice: result.precoPorQtd ?? parseFloat((result.preco * qty).toFixed(2)),
                                notes: `Catálogo FC: ${result.descricao || priceRequests[priceIdx].name}`,
                            };
                            fcCatalogHit.add(priceIdx);
                        }
                    });
                } catch (e: any) {
                    quoteLogger.warn({ error: e.message }, 'FC batch pricing skipped during quote generation');
                }
            }
        }

        const compoundsForStorage = compounds.map((c: any, i: number) => ({
            name: c.name,
            concentration: c.concentration,
            quantity: c.quantity,
            unit: c.unit,
            price: prices[i].totalPrice,
            unitPrice: prices[i].unitPrice,
            available: prices[i].available,
            notes: prices[i].notes,
            priceSource: fcCatalogHit.has(i) ? 'fc_catalog' : (prices[i].unitPrice > 0 ? 'catalog' : 'estimate'),
        }));

        const quote = pricingAgentService.calculateQuote(prices, marginPercent, config?.discountRules || undefined);

        const validUntil = new Date();
        validUntil.setHours(validUntil.getHours() + 24);

        const dbQuote = await prisma.quote.create({
            data: {
                tenantId: user.tenantId,
                contactId: contactId || null,
                compounds: JSON.stringify(compoundsForStorage),
                totalPrice: quote.subtotal,
                marginApplied: quote.margin,
                finalPrice: quote.finalPrice,
                priceBreakdown: JSON.stringify(quote),
                recipeRawText: rawText || customerName || 'Orçamento manual',
                status: 'pending',
                validUntil,
            },
        });

        quoteLogger.info({ tenantId: user.tenantId, quoteId: dbQuote.id, total: quote.finalPrice }, 'Manual quote generated');
        res.json({
            id: dbQuote.id,
            items: compoundsForStorage,
            subtotal: quote.subtotal,
            margin: quote.margin,
            marginAmount: quote.marginAmount,
            finalPrice: quote.finalPrice,
            validUntil,
        });
    } catch (error: any) {
        quoteLogger.error({ error: error.message }, 'Manual quote generation failed');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/quotes/:quoteId/sync-fc', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    const { quoteId } = req.params;
    try {
        const result = await fcertaApiService.syncOrderToFC(user.tenantId, quoteId);
        if (result.success) {
            res.json({ success: true, fcOrderId: result.fcOrderId });
        } else {
            res.status(400).json({ error: result.error || 'Erro ao sincronizar com Fórmula Certa' });
        }
    } catch (error: any) {
        quoteLogger.error({ quoteId, error: error.message }, 'Manual FC sync failed');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/quotes/contacts-search', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    const term = (req.query.q as string || '').trim();
    if (term.length < 2) return res.json([]);
    try {
        const contacts = await prisma.contact.findMany({
            where: {
                tenantId: user.tenantId,
                OR: [
                    { name: { contains: term, mode: 'insensitive' } },
                    { pushName: { contains: term, mode: 'insensitive' } },
                    { remoteJid: { contains: term } },
                ],
            },
            select: { id: true, name: true, pushName: true, remoteJid: true },
            take: 10,
            orderBy: { lastMessageAt: 'desc' },
        });
        res.json(contacts);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
