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

export interface CapsuleInfo {
  size: string;
  capacityMg: number;
  pricePerUnit: number;
}

export interface PricingResult {
  success: boolean;
  ingredients: IngredientBreakdown[];
  custoIngredientes: number;
  capsuleSize: string;
  capsuleCapacityMg: number;
  capsulePriceUnit: number;
  custoCapsulas: number;
  activeWeightMg: number;
  excipientWeightMg: number;
  excipientCostPerGram: number;
  custoExcipiente: number;
  custoEmbalagem: number;
  custoMateriaPrima: number;
  factorApplied: number;
  factorType: string;
  custoComFator: number;
  laborCost: number;
  custoManipulacao: number;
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

const DEFAULT_CAPSULES: CapsuleInfo[] = [
  { size: '5', capacityMg: 100, pricePerUnit: 0.05 },
  { size: '4', capacityMg: 145, pricePerUnit: 0.06 },
  { size: '3', capacityMg: 200, pricePerUnit: 0.06 },
  { size: '2', capacityMg: 260, pricePerUnit: 0.07 },
  { size: '1', capacityMg: 365, pricePerUnit: 0.07 },
  { size: '0', capacityMg: 500, pricePerUnit: 0.08 },
  { size: '00', capacityMg: 680, pricePerUnit: 0.10 },
  { size: '000', capacityMg: 1000, pricePerUnit: 0.15 },
];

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

    let capsules: CapsuleInfo[] = DEFAULT_CAPSULES;
    try {
      const parsed = JSON.parse(rule.capsuleSizes || '[]');
      if (Array.isArray(parsed) && parsed.length > 0) capsules = parsed;
    } catch {}
    capsules.sort((a, b) => a.capacityMg - b.capacityMg);

    const ingredientBreakdowns: IngredientBreakdown[] = [];
    let activeWeightMgPerUnit = 0;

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

      activeWeightMgPerUnit += quantityMg;
    }

    const custoIngredientes = ingredientBreakdowns.reduce((sum, i) => sum + i.totalCost, 0);

    const selectedCapsule = capsules.find(c => c.capacityMg >= activeWeightMgPerUnit)
      || capsules[capsules.length - 1];

    const custoCapsulas = selectedCapsule.pricePerUnit * numberOfUnits;

    const excipientWeightMg = Math.max(0, selectedCapsule.capacityMg - activeWeightMgPerUnit);
    const excipientCostPerGram = rule.excipientCostPerGram ?? 0.02;
    const custoExcipiente = (excipientWeightMg / 1000) * excipientCostPerGram * numberOfUnits;

    const custoEmbalagem = rule.packagingCost ?? 5;

    const custoMateriaPrima = custoIngredientes + custoCapsulas + custoExcipiente + custoEmbalagem;

    let factorApplied: number;
    let factorType: string;

    if (rule.type === 'blend' && rule.tiers.length > 0) {
      factorApplied = this.getBlendFactor(custoMateriaPrima, rule.tiers);
      factorType = 'blend';
    } else {
      factorApplied = rule.fixedFactor;
      factorType = 'fixed';
    }

    const custoComFator = custoMateriaPrima * factorApplied;

    const custoManipulacao = rule.laborCost * numberOfUnits;

    const cmvPercent = rule.cmvPercent;
    const baseParaCmv = custoComFator + custoManipulacao;
    const cmvValue = baseParaCmv * (cmvPercent / 100);

    let subtotal = custoComFator + custoManipulacao + cmvValue;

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
      `🧪 *Ingredientes (${ingredientBreakdowns.length}):*`,
      ...ingredientBreakdowns.map(i =>
        `  ${i.found ? '✅' : '⚠️'} ${i.name} ${i.quantity}${i.unit} (${i.quantityGrams.toFixed(3)}g) — R$ ${i.totalCost.toFixed(2)}`
      ),
      ``,
      `💰 *Custo ingredientes:* R$ ${custoIngredientes.toFixed(2)}`,
      `💊 *Cápsula tam. ${selectedCapsule.size}* (${selectedCapsule.capacityMg}mg): R$ ${custoCapsulas.toFixed(2)} (${numberOfUnits} × R$ ${selectedCapsule.pricePerUnit.toFixed(2)})`,
      `🧂 *Excipiente QSP:* ${excipientWeightMg.toFixed(0)}mg × R$ ${excipientCostPerGram.toFixed(2)}/g × ${numberOfUnits}un = R$ ${custoExcipiente.toFixed(2)}`,
      `📦 *Embalagem:* R$ ${custoEmbalagem.toFixed(2)}`,
      ``,
      `📊 *Matéria-prima total:* R$ ${custoMateriaPrima.toFixed(2)}`,
      `📈 *Fator (${factorType}) ${factorApplied.toFixed(2)}x:* R$ ${custoComFator.toFixed(2)}`,
      `👨‍🔬 *Manipulação:* R$ ${custoManipulacao.toFixed(2)} (${numberOfUnits} × R$ ${rule.laborCost.toFixed(2)})`,
      `📈 *CMV (${cmvPercent}%):* R$ ${cmvValue.toFixed(2)}`,
      adjustmentTotal !== 0 ? `🔧 *Ajuste:* R$ ${adjustmentTotal.toFixed(2)}` : '',
      ``,
      `💵 *TOTAL: R$ ${finalPrice.toFixed(2)}*`,
    ].filter(Boolean).join('\n');

    pricingLogger.info({
      tenantId,
      ruleName: rule.name,
      custoIngredientes,
      capsuleSize: selectedCapsule.size,
      activeWeightMg: activeWeightMgPerUnit,
      excipientWeightMg,
      custoMateriaPrima,
      factorApplied,
      custoManipulacao,
      cmvPercent,
      finalPrice,
    }, 'FC-style quote calculated');

    return {
      success: true,
      ingredients: ingredientBreakdowns,
      custoIngredientes,
      capsuleSize: selectedCapsule.size,
      capsuleCapacityMg: selectedCapsule.capacityMg,
      capsulePriceUnit: selectedCapsule.pricePerUnit,
      custoCapsulas,
      activeWeightMg: activeWeightMgPerUnit,
      excipientWeightMg,
      excipientCostPerGram,
      custoExcipiente,
      custoEmbalagem,
      custoMateriaPrima,
      factorApplied,
      factorType,
      custoComFator,
      laborCost: rule.laborCost,
      custoManipulacao,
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
      capsuleSize: '',
      capsuleCapacityMg: 0,
      capsulePriceUnit: 0,
      custoCapsulas: 0,
      activeWeightMg: 0,
      excipientWeightMg: 0,
      excipientCostPerGram: 0,
      custoExcipiente: 0,
      custoEmbalagem: 0,
      custoMateriaPrima: 0,
      factorApplied: 0,
      factorType: 'none',
      custoComFator: 0,
      laborCost: 0,
      custoManipulacao: 0,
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
