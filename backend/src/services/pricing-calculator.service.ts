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
  costPerGram: number;
  totalCost: number;
  found: boolean;
  fcCode?: string | null;
}

export interface PricingResult {
  success: boolean;
  ingredients: IngredientBreakdown[];
  rawMaterialCost: number;
  factorApplied: number;
  factorType: string;
  costAfterFactor: number;
  laborCost: number;
  capsuleCostUnit: number;
  capsuleCostTotal: number;
  excipientPercent: number;
  excipientCost: number;
  packagingCost: number;
  cmvPercent: number;
  cmvValue: number;
  adjustmentPercent: number;
  adjustmentFixed: number;
  adjustmentTotal: number;
  subtotal: number;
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
    let rawMaterialCost = 0;

    for (const ing of ingredients) {
      const quantityInGrams = this.convertToGrams(ing.quantity, ing.unit);

      const cachedProduct = await prisma.pricingProduct.findFirst({
        where: {
          tenantId,
          isActive: true,
          name: { contains: ing.name.trim(), mode: 'insensitive' },
        },
      });

      const costPerGram = cachedProduct?.costPerGram || 0;
      const totalCost = costPerGram * quantityInGrams * numberOfUnits;

      ingredientBreakdowns.push({
        name: ing.name,
        quantity: ing.quantity,
        unit: ing.unit,
        costPerGram,
        totalCost,
        found: !!cachedProduct,
        fcCode: cachedProduct?.fcCode,
      });

      rawMaterialCost += totalCost;
    }

    let factorApplied: number;
    let factorType: string;

    if (rule.type === 'blend' && rule.tiers.length > 0) {
      factorApplied = this.getBlendFactor(rawMaterialCost, rule.tiers);
      factorType = 'blend';
    } else {
      factorApplied = rule.fixedFactor;
      factorType = 'fixed';
    }

    const costAfterFactor = rawMaterialCost * factorApplied;

    const laborCost = rule.laborCost * numberOfUnits;

    const capsuleCostUnit = rule.capsuleCost ?? 0;
    const capsuleCostTotal = capsuleCostUnit * numberOfUnits;

    const excipientPercent = rule.excipientPercent ?? 0;
    const excipientCost = rawMaterialCost * (excipientPercent / 100);

    const packagingCost = rule.packagingCost ?? 0;

    const cmvPercent = rule.cmvPercent;
    const baseForCmv = costAfterFactor + laborCost + capsuleCostTotal + excipientCost + packagingCost;
    const cmvValue = baseForCmv * (cmvPercent / 100);

    let subtotal = costAfterFactor + laborCost + capsuleCostTotal + excipientCost + packagingCost + cmvValue;

    const adjustmentPercent = rule.adjustmentPercent;
    const adjustmentFixed = rule.adjustmentFixed;
    const adjustmentFromPercent = subtotal * (adjustmentPercent / 100);
    const adjustmentTotal = adjustmentFromPercent + adjustmentFixed;
    subtotal += adjustmentTotal;

    const minimumPrice = rule.minimumPrice;
    const finalPrice = parseFloat(Math.max(subtotal, minimumPrice).toFixed(2));

    const breakdownText = [
      `📋 *Orçamento - ${rule.name}*`,
      ``,
      `🧪 *Ingredientes:*`,
      ...ingredientBreakdowns.map(i =>
        `  ${i.found ? '✅' : '⚠️'} ${i.name} ${i.quantity}${i.unit} — R$ ${i.totalCost.toFixed(2)}`
      ),
      ``,
      `💰 *Custo matéria-prima:* R$ ${rawMaterialCost.toFixed(2)}`,
      `📊 *Fator (${factorType}):* ${factorApplied.toFixed(2)}x → R$ ${costAfterFactor.toFixed(2)}`,
      `👨‍🔬 *Mão de obra:* R$ ${laborCost.toFixed(2)} (${numberOfUnits} un × R$ ${rule.laborCost.toFixed(2)})`,
      capsuleCostTotal > 0 ? `💊 *Cápsulas:* R$ ${capsuleCostTotal.toFixed(2)} (${numberOfUnits} un × R$ ${capsuleCostUnit.toFixed(2)})` : '',
      excipientCost > 0 ? `🧂 *Excipiente (${excipientPercent}%):* R$ ${excipientCost.toFixed(2)}` : '',
      packagingCost > 0 ? `📦 *Embalagem:* R$ ${packagingCost.toFixed(2)}` : '',
      `📈 *CMV (${cmvPercent}%):* R$ ${cmvValue.toFixed(2)}`,
      adjustmentTotal !== 0 ? `🔧 *Ajuste:* R$ ${adjustmentTotal.toFixed(2)}` : '',
      ``,
      `💵 *TOTAL: R$ ${finalPrice.toFixed(2)}*`,
    ].filter(Boolean).join('\n');

    pricingLogger.info({
      tenantId,
      ruleName: rule.name,
      rawMaterialCost,
      factorApplied,
      factorType,
      laborCost,
      capsuleCostTotal,
      excipientCost,
      packagingCost,
      cmvPercent,
      finalPrice,
    }, 'Quote calculated');

    return {
      success: true,
      ingredients: ingredientBreakdowns,
      rawMaterialCost,
      factorApplied,
      factorType,
      costAfterFactor,
      laborCost,
      capsuleCostUnit,
      capsuleCostTotal,
      excipientPercent,
      excipientCost,
      packagingCost,
      cmvPercent,
      cmvValue,
      adjustmentPercent,
      adjustmentFixed,
      adjustmentTotal,
      subtotal,
      minimumPrice,
      finalPrice,
      numberOfUnits,
      ruleName: rule.name,
      breakdown: breakdownText,
    };
  }

  private getBlendFactor(cost: number, tiers: Array<{ costFrom: number; costTo: number; factor: number }>): number {
    for (const tier of tiers) {
      if (cost >= tier.costFrom && (tier.costTo === 0 || cost <= tier.costTo)) {
        return tier.factor;
      }
    }
    if (tiers.length > 0) {
      return tiers[tiers.length - 1].factor;
    }
    return 2.5;
  }

  private convertToGrams(quantity: number, unit: string): number {
    const u = unit.toLowerCase().trim();
    switch (u) {
      case 'kg': return quantity * 1000;
      case 'mg': return quantity / 1000;
      case 'mcg':
      case 'µg': return quantity / 1000000;
      case 'ml': return quantity;
      case 'l': return quantity * 1000;
      case 'ui':
      case 'g':
      default: return quantity;
    }
  }

  private emptyResult(numberOfUnits: number, error: string): PricingResult {
    return {
      success: false,
      ingredients: [],
      rawMaterialCost: 0,
      factorApplied: 0,
      factorType: 'none',
      costAfterFactor: 0,
      laborCost: 0,
      capsuleCostUnit: 0,
      capsuleCostTotal: 0,
      excipientPercent: 0,
      excipientCost: 0,
      packagingCost: 0,
      cmvPercent: 0,
      cmvValue: 0,
      adjustmentPercent: 0,
      adjustmentFixed: 0,
      adjustmentTotal: 0,
      subtotal: 0,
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
