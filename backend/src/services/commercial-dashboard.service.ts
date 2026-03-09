import { prisma } from '../lib/prisma';
import logger from '../lib/logger';

class CommercialDashboardService {
    async getMetrics(tenantId: string) {
        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const last7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

        // 1. Financial Metrics
        const quotesToday = await prisma.quote.findMany({
            where: {
                tenantId,
                createdAt: { gte: startOfDay },
                orderStatus: 'confirmed' // Only confirmed orders count as revenue
            },
            select: { orderTotal: true, finalPrice: true } // distinct behavior if orderTotal is 0?
        });

        const revenueToday = quotesToday.reduce((sum, q) => sum + (q.orderTotal || q.finalPrice || 0), 0);

        const quotesMonth = await prisma.quote.findMany({
            where: {
                tenantId,
                createdAt: { gte: startOfMonth },
                orderStatus: 'confirmed'
            },
            select: { orderTotal: true, finalPrice: true }
        });

        const revenueMonth = quotesMonth.reduce((sum, q) => sum + (q.orderTotal || q.finalPrice || 0), 0);
        const avgTicket = quotesMonth.length > 0 ? revenueMonth / quotesMonth.length : 0;

        // 2. Operational Metrics
        const pendingQuotes = await prisma.quote.count({
            where: { tenantId, status: 'pending' }
        });

        const recipesToValidate = await prisma.quote.count({
            where: { tenantId, recipeRawText: { not: '' }, status: 'analyzing' } // Assuming 'analyzing' or similar status for OCR
        });
        // Actually, based on flow, OCR happens before Quote creation usually, but let's count pending quotes with images as proxy if needed, 
        // or just 'pending' is enough. Let's stick to 'pending' quotes as general backlog.

        // 3. Sales Funnel / Commercial
        const totalQuotesMonth = await prisma.quote.count({
            where: { tenantId, createdAt: { gte: startOfMonth } }
        });
        const conversionRate = totalQuotesMonth > 0 ? (quotesMonth.length / totalQuotesMonth) * 100 : 0;

        // 4. Top Selling Compounds (Text analysis on JSON/String)
        // This is expensive, so we limit to last 100 confirmed orders
        const lastOrders = await prisma.quote.findMany({
            where: { tenantId, orderStatus: 'confirmed' },
            orderBy: { createdAt: 'desc' },
            take: 100,
            select: { compounds: true }
        });

        const compoundFreq: Record<string, number> = {};
        lastOrders.forEach(order => {
            try {
                // compounds stored as JSON string: [{"name":"Minoxidil",...}]
                if (order.compounds) {
                    const items = JSON.parse(order.compounds);
                    if (Array.isArray(items)) {
                        items.forEach((item: any) => {
                            if (item.name) {
                                const name = item.name.trim(); // Normalize?
                                compoundFreq[name] = (compoundFreq[name] || 0) + 1;
                            }
                        });
                    }
                }
            } catch (e) {
                // ignore parsing errors
            }
        });

        const topCompounds = Object.entries(compoundFreq)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([name, count]) => ({ name, count }));

        // 5. Revenue Trend (Last 7 days)
        const dailyRevenue: Record<string, number> = {};
        // Initialize last 7 days with 0
        for (let i = 6; i >= 0; i--) {
            const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
            const dayStr = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
            dailyRevenue[dayStr] = 0;
        }

        const quotesLast7Days = await prisma.quote.findMany({
            where: {
                tenantId,
                createdAt: { gte: last7Days },
                orderStatus: 'confirmed'
            },
            select: { createdAt: true, orderTotal: true, finalPrice: true }
        });

        quotesLast7Days.forEach(q => {
            const dayStr = new Date(q.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
            if (dailyRevenue[dayStr] !== undefined) {
                dailyRevenue[dayStr] += (q.orderTotal || q.finalPrice || 0);
            }
        });

        const revenueTrend = Object.entries(dailyRevenue).map(([date, value]) => ({ date, value }));

        return {
            revenueToday,
            revenueMonth,
            avgTicket,
            pendingQuotes,
            conversionRate,
            topCompounds,
            revenueTrend
        };
    }
}

export const commercialDashboardService = new CommercialDashboardService();
