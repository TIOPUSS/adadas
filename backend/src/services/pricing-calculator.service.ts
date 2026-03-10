import { prisma } from '../lib/prisma';
import logger from '../lib/logger';

const pricingLogger = logger.child({ service: 'pricing-calculator' });

export interface PricingInput {
  tenantId: string;
  ingredients: Array<{
    name: string;
    quantity: number;
    unit: string;
  }>;
  numberOfUnits?: number;
  ruleId?: string;
}

export interface IngredientBreakdown {
  name: string;
  quantity: number;
  unit: string;
  quantityGrams: number;
  costPerGram: number;
  totalCost: number;
  found: boolean;
  fcCode?: string | null;
}

export interface PricingResult {
  success: boolean;
  ingredients: IngredientBreakdown[];
  custoIngredientes: number;
  factorApplied: number;
  factorType: string;
  custoComFator: number;
  laborCost: number;
  custoManipulacao: number;
  minimumPrice: number;
  finalPrice: number;
  numberOfUnits: number;
  ruleName: string;
  breakdown: string;
  error?: string;
}

class PricingCalculatorService {
  async calculate(input: PricingInput): Promise<PricingResult> {
    const { tenantId, ingredients, numberOfUnits = 1 } = input;

    const rule = input.ruleId
      ? await prisma.pricingRule.findFirst({
          where: { id: input.ruleId, tenantId, isActive: true },
          include: { tiers: { orderBy: { sortOrder: 'asc' } } },
        })
      : await prisma.pricingRule.findFirst({
          where: { tenantId, isActive: true },
          include: { tiers: { orderBy: { sortOrder: 'asc' } } },
          orderBy: { updatedAt: 'desc' },
        });

    if (!rule) {
      return this.emptyResult(numberOfUnits, 'Nenhuma regra de precificação ativa encontrada');
    }

    const ingredientBreakdowns: IngredientBreakdown[] = [];

    for (const ing of ingredients) {
      const quantityMg = this.convertToMg(ing.quantity, ing.unit);

      const cachedProduct = await prisma.pricingProduct.findFirst({
        where: {
          tenantId,
          isActive: true,
          name: { contains: ing.name.trim(), mode: 'insensitive' },
        },
      });

      const costPerGram = cachedProduct?.costPerGram || 0;
      const quantityGrams = quantityMg / 1000;
      const totalCost = costPerGram * quantityGrams * numberOfUnits;

      ingredientBreakdowns.push({
        name: ing.name,
        quantity: ing.quantity,
        unit: ing.unit,
        quantityGrams,
        costPerGram,
        totalCost,
        found: !!cachedProduct,
        fcCode: cachedProduct?.fcCode,
      });
    }

    const custoIngredientes = ingredientBreakdowns.reduce((sum, i) => sum + i.totalCost, 0);

    let factorApplied: number;
    let factorType: string;

    if (rule.type === 'blend' && rule.tiers.length > 0) {
      factorApplied = this.getSmallestBlendFactor(rule.tiers);
      factorType = 'blend';
    } else {
      factorApplied = rule.fixedFactor;
      factorType = 'fixed';
    }

    const custoComFator = custoIngredientes * factorApplied;

    const custoManipulacao = rule.laborCost;

    const subtotal = custoComFator + custoManipulacao;

    const minimumPrice = rule.minimumPrice;
    const finalPrice = parseFloat(Math.max(subtotal, minimumPrice).toFixed(2));

    const breakdownText = [
      `📋 *Orçamento - ${rule.name}*`,
      ``,
      `🧪 *Ingredientes (${ingredientBreakdowns.length}):*`,
      ...ingredientBreakdowns.map(i =>
        `  ${i.found ? '✅' : '⚠️'} ${i.name} ${i.quantity}${i.unit} (${i.quantityGrams.toFixed(3)}g) — R$ ${i.totalCost.toFixed(2)}`
      ),
      ``,
      `💰 *Soma dos ativos:* R$ ${custoIngredientes.toFixed(2)}`,
      `📈 *Fator (${factorType}) ${factorApplied.toFixed(2)}x:* R$ ${custoComFator.toFixed(2)}`,
      `👨‍🔬 *Mão de obra:* R$ ${custoManipulacao.toFixed(2)}`,
      ``,
      `💵 *TOTAL: R$ ${finalPrice.toFixed(2)}*`,
      minimumPrice > 0 && subtotal < minimumPrice ? `⚠️ Preço mínimo aplicado (R$ ${minimumPrice.toFixed(2)})` : '',
    ].filter(Boolean).join('\n');

    pricingLogger.info({
      tenantId,
      ruleName: rule.name,
      custoIngredientes,
      factorApplied,
      custoManipulacao,
      finalPrice,
    }, 'Pricing calculated');

    return {
      success: true,
      ingredients: ingredientBreakdowns,
      custoIngredientes,
      factorApplied,
      factorType,
      custoComFator,
      laborCost: rule.laborCost,
      custoManipulacao,
      minimumPrice,
      finalPrice,
      numberOfUnits,
      ruleName: rule.name,
      breakdown: breakdownText,
    };
  }

  private getSmallestBlendFactor(tiers: Array<{ costFrom: number; costTo: number; factor: number }>): number {
    if (tiers.length === 0) return 2.5;
    let smallest = tiers[0].factor;
    for (const tier of tiers) {
      if (tier.factor < smallest) smallest = tier.factor;
    }
    return smallest;
  }

  private convertToMg(quantity: number, unit: string): number {
    const u = unit.toLowerCase().trim();
    switch (u) {
      case 'kg': return quantity * 1000000;
      case 'g': return quantity * 1000;
      case 'mg': return quantity;
      case 'mcg':
      case 'µg': return quantity / 1000;
      case 'ml': return quantity * 1000;
      case 'l': return quantity * 1000000;
      case 'ui': return quantity * 0.025;
      default: return quantity;
    }
  }

  private emptyResult(numberOfUnits: number, error: string): PricingResult {
    return {
      success: false,
      ingredients: [],
      custoIngredientes: 0,
      factorApplied: 0,
      factorType: 'none',
      custoComFator: 0,
      laborCost: 0,
      custoManipulacao: 0,
      minimumPrice: 0,
      finalPrice: 0,
      numberOfUnits,
      ruleName: '',
      breakdown: '',
      error,
    };
  }
}

export const pricingCalculatorService = new PricingCalculatorService();
