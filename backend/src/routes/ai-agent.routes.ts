import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma';
import { AuthRequest, authMiddleware } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { aiProcessSchema, aiToggleSchema, contactIdParam } from '../schemas/routes.schema';
import { triageBotService } from '../services/triage-bot.service';
import { getAvailableProviders } from '../services/llm';
import logger, { httpLogger } from '../lib/logger';

const router = Router();

router.use(authMiddleware as any);

const aiLimiter = rateLimit({
    windowMs: 60000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Limite de requisições IA atingido. Aguarde um momento.' },
    validate: { trustProxy: false },
});

async function assertContactBelongsToTenant(contactId: string, tenantId: string, res: any): Promise<boolean> {
    const contact = await prisma.contact.findFirst({
        where: { id: contactId, tenantId },
        select: { id: true },
    });
    if (!contact) {
        res.status(404).json({ error: 'Contato não encontrado' });
        return false;
    }
    return true;
}

router.get('/status', async (req: AuthRequest, res) => {
    try {
        const providers = getAvailableProviders();
        const aiEnabled = process.env.AI_AGENT_ENABLED !== 'false';
        res.json({
            enabled: aiEnabled,
            providers,
            activeProvider: process.env.LLM_PROVIDER || 'gemini',
            fallbackProvider: process.env.LLM_FALLBACK_PROVIDER || 'none',
        });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/conversation/:contactId', validate({ params: contactIdParam }), async (req: AuthRequest, res) => {
    try {
        const { contactId } = req.params;
        const ok = await assertContactBelongsToTenant(contactId, req.user!.tenantId, res);
        if (!ok) return;
        const result = await triageBotService.getConversationState(contactId);
        res.json(result);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/toggle/:contactId', validate({ body: aiToggleSchema, params: contactIdParam }), async (req: AuthRequest, res) => {
    try {
        const { contactId } = req.params;
        const { active } = req.body;
        const ok = await assertContactBelongsToTenant(contactId, req.user!.tenantId, res);
        if (!ok) return;
        await triageBotService.toggleBot(contactId, active);
        res.json({ success: true, botActive: active });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/reset/:contactId', validate({ params: contactIdParam }), async (req: AuthRequest, res) => {
    try {
        const { contactId } = req.params;
        const ok = await assertContactBelongsToTenant(contactId, req.user!.tenantId, res);
        if (!ok) return;
        await triageBotService.resetConversation(contactId);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/process', aiLimiter, validate({ body: aiProcessSchema }), async (req: AuthRequest, res) => {
    try {
        const { contactId, message, pushName } = req.body;
        if (!contactId || !message) {
            return res.status(400).json({ error: 'contactId e message são obrigatórios' });
        }
        const ok = await assertContactBelongsToTenant(contactId, req.user!.tenantId, res);
        if (!ok) return;
        const startTime = Date.now();
        const result = await triageBotService.processMessage(req.user!.tenantId, contactId, message, pushName);
        httpLogger.info({ contactId, responseTimeMs: Date.now() - startTime }, 'AI process request completed');
        res.json(result);
    } catch (error: any) {
        logger.error({ err: error }, 'AI Agent API error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
