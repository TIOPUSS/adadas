import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { botConfigUpdateSchema, botPreviewSchema } from '../schemas/routes.schema';
import { triageBotService } from '../services/triage-bot.service';

const router = Router();

const aiLimiter = rateLimit({
    windowMs: 60000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Limite de requisições IA atingido. Aguarde um momento.' }
});

router.get('/', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        let config = await prisma.botConfig.findUnique({ where: { tenantId: user.tenantId } });
        if (!config) {
            config = await prisma.botConfig.create({
                data: {
                    tenantId: user.tenantId,
                    botName: 'Assistente',
                    greetingMessage: 'Olá {nome}! Sou o assistente virtual da {empresa}. Como posso ajudar?',
                    fallbackMessage: 'Não entendi sua solicitação. Vou transferir para um atendente.',
                    transferMessage: 'Vou transferir você para o setor de {departamento}. Aguarde um momento.',
                    offlineMessage: 'No momento não temos atendentes disponíveis. Deixe sua mensagem.',
                    persona: 'Você é um assistente virtual profissional e simpático. Responda sempre em português brasileiro.',
                }
            });
        }
        res.json(config);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/', validate({ body: botConfigUpdateSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    const { botName, companyName, avatarUrl, personality, temperature, greetingMessage, fallbackMessage, transferMessage, offlineMessage, persona, enabled, businessHoursStart, businessHoursEnd, priceHandling, transferOnDiscount, maxRetries, confidenceThreshold, ragEnabled, ragTopK, ragMinScore, ragPromptTemplate } = req.body;
    try {
        const data: any = {};
        if (botName !== undefined) data.botName = botName;
        if (companyName !== undefined) data.companyName = companyName;
        if (avatarUrl !== undefined) data.avatarUrl = avatarUrl;
        if (personality !== undefined) data.personality = personality;
        if (temperature !== undefined) data.temperature = temperature;
        if (greetingMessage !== undefined) data.greetingMessage = greetingMessage;
        if (fallbackMessage !== undefined) data.fallbackMessage = fallbackMessage;
        if (transferMessage !== undefined) data.transferMessage = transferMessage;
        if (offlineMessage !== undefined) data.offlineMessage = offlineMessage;
        if (persona !== undefined) data.persona = persona;
        if (enabled !== undefined) data.enabled = enabled;
        if (businessHoursStart !== undefined) data.businessHoursStart = businessHoursStart;
        if (businessHoursEnd !== undefined) data.businessHoursEnd = businessHoursEnd;
        if (priceHandling !== undefined) data.priceHandling = priceHandling;
        if (transferOnDiscount !== undefined) data.transferOnDiscount = transferOnDiscount;
        if (maxRetries !== undefined) data.maxRetries = maxRetries;
        if (confidenceThreshold !== undefined) data.confidenceThreshold = confidenceThreshold;
        if (ragEnabled !== undefined) data.ragEnabled = ragEnabled;
        if (ragTopK !== undefined) data.ragTopK = ragTopK;
        if (ragMinScore !== undefined) data.ragMinScore = ragMinScore;
        if (ragPromptTemplate !== undefined) data.ragPromptTemplate = ragPromptTemplate;

        const config = await prisma.botConfig.upsert({
            where: { tenantId: user.tenantId },
            update: data,
            create: { tenantId: user.tenantId, ...data },
        });
        res.json(config);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/preview', aiLimiter, validate({ body: botPreviewSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    const { message, history } = req.body;
    if (!message) return res.status(400).json({ error: 'message is required' });
    try {
        const result = await triageBotService.previewChat(
            user.tenantId,
            message,
            Array.isArray(history) ? history : []
        );
        res.json(result);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/prompt-preview', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const [config, intentRules, tenant] = await Promise.all([
            prisma.botConfig.findUnique({ where: { tenantId: user.tenantId } }),
            prisma.intentRule.findMany({
                where: { tenantId: user.tenantId, active: true },
                include: { department: true },
                orderBy: { priority: 'desc' },
            }),
            prisma.tenant.findUnique({
                where: { id: user.tenantId },
                select: { name: true },
            }),
        ]);
        const companyName = config?.companyName || tenant?.name || 'Empresa';
        const prompt = triageBotService.getSystemPromptPreview(
            config || { persona: 'Assistente virtual profissional.', botName: 'Assistente', businessHoursStart: '08:00', businessHoursEnd: '18:00', priceHandling: '', transferOnDiscount: false },
            intentRules,
            companyName
        );
        res.json({ systemPrompt: prompt });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
