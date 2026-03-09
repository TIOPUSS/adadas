import { prisma } from '../lib/prisma';
import pino from 'pino';
const logger = pino({ name: 'acelera-billing' });

export async function recordAceleraSale(
    tenantId: string,
    quoteId: string,
    contactId: string,
    saleValue: number,
) {
    try {

        const tenant = await prisma.tenant.findUnique({
            where: { id: tenantId },
            select: {
                billingPercentExisting: true,
                billingPercentNew: true,
                tenantType: true,
                featureBilling: true,
            },
        });

        if (!tenant || tenant.tenantType !== 'farmacia') {
            logger.warn({ tenantId }, 'Acelera billing only applies to farmacia tenants');
            return null;
        }

        if (!tenant.featureBilling) {
            logger.debug({ tenantId }, 'Billing feature not enabled for this tenant');
            return null;
        }

        const contact = await prisma.contact.findUnique({
            where: { id: contactId },
            select: { isPreExisting: true },
        });

        const isLegacy = contact?.isPreExisting === true;
        const percent = isLegacy ? tenant.billingPercentExisting : tenant.billingPercentNew;
        const fee = Math.round((saleValue * percent / 100) * 100) / 100;

        const now = new Date();
        const record = await prisma.billingRecord.create({
            data: {
                tenantId,
                month: now.getMonth() + 1,
                year: now.getFullYear(),
                billingType: 'acelera',
                saleValue,
                aceleraFee: fee,
                percentExisting: isLegacy ? percent : 0,
                percentNew: isLegacy ? 0 : percent,
                totalDue: fee,
                contactType: isLegacy ? 'legacy' : 'new',
                quoteId,
                contactId,
                status: 'confirmed',
            },
        });

        logger.info({
            tenantId,
            quoteId,
            contactId,
            saleValue,
            isLegacy,
            percent,
            fee,
        }, 'Acelera billing recorded');

        return record;
    } catch (error: any) {
        if (error.code === 'P2002') {
            logger.warn({ tenantId, quoteId }, 'Acelera billing already recorded for this quote (unique constraint)');
            const existing = await prisma.billingRecord.findFirst({
                where: { tenantId, quoteId, billingType: 'acelera' },
            });
            return existing;
        }
        logger.error({ tenantId, quoteId, error: error.message }, 'Failed to record acelera billing');
        return null;
    }
}

export async function getAceleraSummary(tenantId: string, month?: number, year?: number) {
    const now = new Date();
    const m = month || now.getMonth() + 1;
    const y = year || now.getFullYear();

    const records = await prisma.billingRecord.findMany({
        where: {
            tenantId,
            billingType: 'acelera',
            month: m,
            year: y,
        },
        orderBy: { calculatedAt: 'desc' },
    });

    const totalSales = records.reduce((sum, r) => sum + r.saleValue, 0);
    const totalFees = records.reduce((sum, r) => sum + r.aceleraFee, 0);
    const legacyCount = records.filter(r => r.contactType === 'legacy').length;
    const newCount = records.filter(r => r.contactType === 'new').length;
    const legacyFees = records.filter(r => r.contactType === 'legacy').reduce((sum, r) => sum + r.aceleraFee, 0);
    const newFees = records.filter(r => r.contactType === 'new').reduce((sum, r) => sum + r.aceleraFee, 0);

    return {
        month: m,
        year: y,
        totalSales: Math.round(totalSales * 100) / 100,
        totalFees: Math.round(totalFees * 100) / 100,
        legacyCount,
        newCount,
        legacyFees: Math.round(legacyFees * 100) / 100,
        newFees: Math.round(newFees * 100) / 100,
        records,
    };
}
