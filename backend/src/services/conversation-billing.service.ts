import { prisma } from '../lib/prisma';
import pino from 'pino';
const logger = pino({ name: 'conversation-billing' });

const CONVERSATION_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function recordConversationBilling(
    tenantId: string,
    contactId: string,
    previousLastMessageAt: Date | null,
) {
    try {
        const now = new Date();

        if (previousLastMessageAt) {
            const elapsed = now.getTime() - previousLastMessageAt.getTime();
            if (elapsed < CONVERSATION_WINDOW_MS) {
                return null;
            }
        }

        const tenant = await prisma.tenant.findUnique({
            where: { id: tenantId },
            select: {
                tenantType: true,
                billingSetupDone: true,
                billingValuePerConversation: true,
                billingPercentExisting: true,
                billingPercentNew: true,
                featureBilling: true,
            },
        });

        if (!tenant || !tenant.billingSetupDone) return null;
        if (!tenant.featureBilling) return null;
        if (tenant.tenantType === 'farmacia') return null;

        const windowStart = new Date(Math.floor(now.getTime() / CONVERSATION_WINDOW_MS) * CONVERSATION_WINDOW_MS);

        const claimed = await prisma.contact.updateMany({
            where: {
                id: contactId,
                OR: [
                    { lastBilledWindowAt: null },
                    { lastBilledWindowAt: { lt: windowStart } },
                ],
            },
            data: {
                lastBilledWindowAt: now,
            },
        });

        if (claimed.count === 0) {
            return null;
        }

        const contact = await prisma.contact.findUnique({
            where: { id: contactId },
            select: { isPreExisting: true },
        });

        const isExisting = contact?.isPreExisting === true;
        const baseValue = tenant.billingValuePerConversation;
        const percent = isExisting ? tenant.billingPercentExisting : tenant.billingPercentNew;
        const percentFee = Math.round((baseValue * percent / 100) * 100) / 100;
        const totalDue = Math.round((baseValue + percentFee) * 100) / 100;

        const month = now.getMonth() + 1;
        const year = now.getFullYear();

        const record = await prisma.billingRecord.create({
            data: {
                tenantId,
                month,
                year,
                billingType: 'conversation',
                saleValue: baseValue,
                aceleraFee: percentFee,
                totalDue,
                contactType: isExisting ? 'existing' : 'new',
                contactId,
                valuePerConversation: baseValue,
                percentExisting: isExisting ? percent : 0,
                percentNew: isExisting ? 0 : percent,
                conversationsExisting: isExisting ? 1 : 0,
                conversationsNew: isExisting ? 0 : 1,
                totalExisting: isExisting ? totalDue : 0,
                totalNew: isExisting ? 0 : totalDue,
                status: 'confirmed',
            },
        });

        logger.info({
            tenantId,
            contactId,
            baseValue,
            percent,
            totalDue,
            isExisting,
        }, 'Conversation billing recorded');

        return record;
    } catch (error: any) {
        if (error.code === 'P2002') {
            return null;
        }
        logger.error({ tenantId, contactId, error: error.message }, 'Failed to record conversation billing');
        return null;
    }
}

export async function getConversationBillingSummary(tenantId: string, month?: number, year?: number) {
    const now = new Date();
    const m = month || now.getMonth() + 1;
    const y = year || now.getFullYear();

    const records = await prisma.billingRecord.findMany({
        where: {
            tenantId,
            billingType: 'conversation',
            month: m,
            year: y,
        },
        orderBy: { calculatedAt: 'desc' },
    });

    const totalConversations = records.length;
    const existingCount = records.filter(r => r.contactType === 'existing').length;
    const newCount = records.filter(r => r.contactType === 'new').length;
    const totalDue = records.reduce((sum, r) => sum + r.totalDue, 0);
    const existingDue = records.filter(r => r.contactType === 'existing').reduce((sum, r) => sum + r.totalDue, 0);
    const newDue = records.filter(r => r.contactType === 'new').reduce((sum, r) => sum + r.totalDue, 0);

    return {
        month: m,
        year: y,
        totalConversations,
        existingCount,
        newCount,
        totalDue: Math.round(totalDue * 100) / 100,
        existingDue: Math.round(existingDue * 100) / 100,
        newDue: Math.round(newDue * 100) / 100,
        records,
    };
}
