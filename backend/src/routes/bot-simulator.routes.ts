import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { triageBotService } from '../services/triage-bot.service';
import { commercialFlowService } from '../services/commercial-flow.service';

const COMMERCIAL_STATES = [
  'COMMERCIAL_START', 'ASKING_FORMULA', 'AWAITING_RECIPE', 'VALIDATING_RECIPE',
  'EXTRACTING_COMPOUNDS', 'FETCHING_PRICES', 'PRESENTING_QUOTE', 'QUOTE_FOLLOWUP',
  'COMMERCIAL_HANDOFF', 'QUOTE_REVIEW', 'COMPETITOR_HANDOFF', 'DISCOUNT_OFFERED',
  'UPSELL_OFFERED', 'DELIVERY_METHOD', 'DELIVERY_ADDRESS', 'DELIVERY_FEE_CONFIRM',
  'PAYMENT_OPTIONS', 'PAYMENT_PENDING', 'PAYMENT_LINK_SENT', 'PAYMENT_FOLLOWUP',
  'ORDER_CONFIRMED', 'POST_SALE',
];

function isCommercialState(state: string): boolean {
  return COMMERCIAL_STATES.includes(state);
}

const router = Router();

router.post('/start', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        let contact = await prisma.contact.findFirst({
            where: { tenantId: user.tenantId, remoteJid: 'simulator-test-contact' },
        });

        if (!contact) {
            contact = await prisma.contact.create({
                data: {
                    tenantId: user.tenantId,
                    remoteJid: 'simulator-test-contact',
                    name: 'Cliente Teste (Simulador)',
                    pushName: 'Cliente Teste',
                    status: 'bot',
                    isBotActive: true,
                    conversationState: 'IDLE',
                },
            });
        } else {
            contact = await prisma.contact.update({
                where: { id: contact.id },
                data: {
                    conversationState: 'IDLE',
                    conversationContext: null,
                    commercialData: null,
                    isBotActive: true,
                    detectedIntent: null,
                    status: 'bot',
                },
            });
        }

        res.json({ contactId: contact.id, message: 'Simulação iniciada. Envie uma mensagem para começar.' });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/message', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const { contactId, message } = req.body;
    if (!contactId || !message) return res.status(400).json({ error: 'contactId e message são obrigatórios' });

    try {
        const contact = await prisma.contact.findUnique({
            where: { id: contactId },
            select: { id: true, tenantId: true, conversationState: true, isBotActive: true },
        });

        if (!contact || contact.tenantId !== user.tenantId) {
            return res.status(404).json({ error: 'Contato não encontrado' });
        }

        await prisma.message.create({
            data: {
                tenantId: user.tenantId,
                contactId,
                content: message,
                type: 'text',
                status: 'received',
                timestamp: new Date(),
                isFromMe: false,
            },
        });

        const currentState = contact.conversationState || 'IDLE';

        let botResponse: string;
        let detectedIntent: string | null = null;
        let departmentName: string | null = null;
        let confidence: number = 0;
        let shouldTransfer: boolean = false;
        let newState: string;
        let quoteId: string | undefined;

        if (isCommercialState(currentState)) {
            const result = await commercialFlowService.processMessage(
                user.tenantId,
                contactId,
                message,
            );
            botResponse = result.response;
            newState = result.newState;
            shouldTransfer = result.shouldTransfer;
            quoteId = result.quoteId;
            detectedIntent = 'COMMERCIAL_FLOW';
            confidence = 1;
        } else {
            const result = await triageBotService.processMessage(
                user.tenantId,
                contactId,
                message,
                'Cliente Teste'
            );
            botResponse = result.response;
            detectedIntent = result.detectedIntent;
            departmentName = result.departmentName;
            confidence = result.confidence;
            shouldTransfer = result.shouldTransfer;
            newState = result.newState;

            if (result.newState === 'COMMERCIAL_START') {
                const commercialResult = await commercialFlowService.processMessage(
                    user.tenantId,
                    contactId,
                    message,
                );
                botResponse = botResponse
                    ? `${botResponse}\n\n${commercialResult.response}`
                    : commercialResult.response;
                newState = commercialResult.newState;
                shouldTransfer = commercialResult.shouldTransfer;
                quoteId = commercialResult.quoteId;
                detectedIntent = 'COMMERCIAL_FLOW';
            }
        }

        if (botResponse) {
            await prisma.message.create({
                data: {
                    tenantId: user.tenantId,
                    contactId,
                    content: botResponse,
                    type: 'text',
                    status: 'sent',
                    timestamp: new Date(),
                    isFromMe: true,
                },
            });
        }

        const botMessages = botResponse
            ? botResponse.split(/\n---\n|\n-{3,}\n/).map((p: string) => p.trim()).filter((p: string) => p.length > 0)
            : [];

        res.json({
            botResponse,
            botMessages: botMessages.length > 1 ? botMessages : [botResponse],
            detectedIntent,
            departmentName,
            confidence,
            shouldTransfer,
            newState,
            quoteId,
        });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/reset', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const { contactId } = req.body;
    if (!contactId) return res.status(400).json({ error: 'contactId é obrigatório' });

    try {
        await prisma.contact.update({
            where: { id: contactId },
            data: {
                conversationState: 'IDLE',
                conversationContext: null,
                commercialData: null,
                isBotActive: true,
                detectedIntent: null,
                status: 'bot',
            },
        });
        res.json({ message: 'Conversa reiniciada' });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/state/:contactId', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const { contactId } = req.params;

    try {
        const contact = await prisma.contact.findUnique({
            where: { id: contactId },
            select: {
                conversationState: true,
                conversationContext: true,
                commercialData: true,
                detectedIntent: true,
                isBotActive: true,
            },
        });

        if (!contact) {
            return res.json({ state: 'IDLE', context: null, detectedIntent: null, isBotActive: true });
        }

        let context = null;
        if (contact.conversationContext) {
            try { context = JSON.parse(contact.conversationContext); } catch {}
        }

        let commercialData = null;
        if (contact.commercialData) {
            try { commercialData = JSON.parse(contact.commercialData); } catch {}
        }

        res.json({
            state: contact.conversationState || 'IDLE',
            context,
            commercialData,
            detectedIntent: contact.detectedIntent,
            isBotActive: contact.isBotActive,
        });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
