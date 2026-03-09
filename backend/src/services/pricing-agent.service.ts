import logger from '../lib/logger';
import { prisma } from '../lib/prisma';

const pricingLogger = logger.child({ service: 'pricing-agent' });

export interface PriceRequest {
  name: string;
  concentration: string;
  quantity: string;
  unit: string;
}

export interface PriceResult {
  name: string;
  concentration: string;
  quantity: string;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  available: boolean;
  notes?: string;
}

export interface QuoteResult {
  items: PriceResult[];
  subtotal: number;
  baseManipulationFee: number;
  margin: number;
  marginAmount: number;
  finalPrice: number;
  currency: string;
  estimatedDays?: number;
}

class PricingAgentService {
  async fetchPrices(
    compounds: PriceRequest[],
    apiUrl: string,
    apiKey: string,
    method: string = 'http',
    tenantId?: string
  ): Promise<PriceResult[]> {
    if (tenantId) {
      const dbPrices = await this.fetchFromDatabase(compounds, tenantId);
      if (dbPrices.some(p => p.unitPrice > 0)) {
        pricingLogger.info({ tenantId, matched: dbPrices.filter(p => p.unitPrice > 0).length }, 'Prices fetched from product catalog');
        return dbPrices;
      }
    }

    if (!apiUrl) {
      pricingLogger.warn('No pricing API URL configured and no products in catalog, using estimated prices');
      return this.estimatePrices(compounds);
    }

    if (method === 'http') {
      return this.fetchViaHttp(compounds, apiUrl, apiKey);
    }

    pricingLogger.warn({ method }, 'Unknown pricing method, falling back to estimates');
    return this.estimatePrices(compounds);
  }

  private async fetchFromDatabase(compounds: PriceRequest[], tenantId: string): Promise<PriceResult[]> {
    try {
      const products = await prisma.product.findMany({
        where: { tenantId, available: true },
      });

      return compounds.map(c => {
        const nameNorm = c.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const match = products.find((p: any) => {
          const pName = p.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          return pName === nameNorm
            || pName.includes(nameNorm)
            || nameNorm.includes(pName);
        });

        if (match) {
          const requestedQty = parseInt(c.quantity) || parseInt(match.defaultQuantity) || 1;
          const defaultQty = parseInt(match.defaultQuantity) || 1;
          const priceRatio = requestedQty / defaultQty;
          const totalPrice = match.unitPrice * priceRatio;
          return {
            name: match.name,
            concentration: c.concentration || match.concentration,
            quantity: c.quantity || match.defaultQuantity,
            unit: c.unit || match.unit,
            unitPrice: match.unitPrice,
            totalPrice: parseFloat(totalPrice.toFixed(2)),
            available: match.available,
            notes: match.notes || undefined,
          };
        }

        return {
          name: c.name,
          concentration: c.concentration,
          quantity: c.quantity,
          unit: c.unit,
          unitPrice: 0,
          totalPrice: 0,
          available: true,
          notes: 'Produto não encontrado no catálogo - preço será confirmado pela equipe',
        };
      });
    } catch (error: any) {
      pricingLogger.error({ error: error.message }, 'Failed to fetch prices from database');
      return this.estimatePrices(compounds);
    }
  }

  private async fetchViaHttp(
    compounds: PriceRequest[],
    apiUrl: string,
    apiKey: string
  ): Promise<PriceResult[]> {
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { 'Authorization': `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({ compounds }),
      });

      if (!response.ok) {
        pricingLogger.warn({ status: response.status, apiUrl }, 'Pricing API returned error, using estimates');
        return this.estimatePrices(compounds);
      }

      const data = await response.json();

      if (Array.isArray(data.prices)) {
        return data.prices.map((p: any, i: number) => ({
          name: p.name || compounds[i]?.name || '',
          concentration: p.concentration || compounds[i]?.concentration || '',
          quantity: p.quantity || compounds[i]?.quantity || '',
          unit: p.unit || compounds[i]?.unit || '',
          unitPrice: typeof p.unitPrice === 'number' ? p.unitPrice : 0,
          totalPrice: typeof p.totalPrice === 'number' ? p.totalPrice : 0,
          available: p.available !== false,
          notes: p.notes || undefined,
        }));
      }

      pricingLogger.warn('Unexpected API response format, using estimates');
      return this.estimatePrices(compounds);
    } catch (error: any) {
      pricingLogger.error({ error: error.message, apiUrl }, 'Failed to fetch prices from API');
      return this.estimatePrices(compounds);
    }
  }

  private estimatePrices(compounds: PriceRequest[]): PriceResult[] {
    return compounds.map(c => ({
      name: c.name,
      concentration: c.concentration,
      quantity: c.quantity,
      unit: c.unit,
      unitPrice: 0,
      totalPrice: 0,
      available: true,
      notes: 'Preço será confirmado pela equipe',
    }));
  }

  calculateQuote(
    prices: PriceResult[],
    marginPercent: number = 0,
    discountRules?: string,
  ): QuoteResult {
    const subtotal = prices.reduce((sum, p) => sum + p.totalPrice, 0);
    const marginAmount = subtotal * (marginPercent / 100);
    const finalPrice = subtotal + marginAmount;

    return {
      items: prices,
      subtotal,
      baseManipulationFee: 0,
      margin: marginPercent,
      marginAmount,
      finalPrice,
      currency: 'BRL',
    };
  }

  formatQuoteMessage(
    quote: QuoteResult,
    introMessage: string,
    footerMessage: string
  ): string {
    const itemLines = quote.items.map((item, i) => {
      const statusIcon = item.available ? '✅' : '⚠️';
      const concStr = item.concentration ? ` ${item.concentration}` : '';
      return `${statusIcon} ${item.name}${concStr} — ${item.quantity} ${item.unit}`;
    }).join('\n');

    const unavailableItems = quote.items.filter(i => !i.available);

    let priceSection = `\n\n🏷️ *Valor da Fórmula: R$ ${quote.finalPrice.toFixed(2)}*`;

    let warningSection = '';
    if (unavailableItems.length > 0) {
      warningSection = `\n\n⚠️ _Alguns itens precisam de verificação. A equipe entrará em contato se necessário._`;
    }

    return `${introMessage}\n\n📋 *Compostos da fórmula:*\n\n${itemLines}${priceSection}${warningSection}\n\n${footerMessage}`;
  }
}

export const pricingAgentService = new PricingAgentService();
