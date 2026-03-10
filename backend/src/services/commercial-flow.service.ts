import { prisma } from '../lib/prisma';
import { getLLMProvider, LLMMessage } from './llm';
import { visionService, CompoundInfo } from './vision.service';
import { pricingAgentService, PriceRequest } from './pricing-agent.service';
import { fcertaApiService } from './fcerta-api.service';
import { getPaymentGatewayProvider } from './payment-gateway';
import { followupScheduler } from './followup-scheduler.service';
import { postSaleService } from './post-sale.service';
import { decryptIfNeeded } from '../lib/crypto';
import { pricingCalculatorService } from './pricing-calculator.service';
import logger from '../lib/logger';

const flowLogger = logger.child({ service: 'commercial-flow' });

export interface CommercialFlowResult {
  response: string;
  newState: string;
  shouldTransfer: boolean;
  quoteId?: string;
  resetToIdle?: boolean;
}

interface CommercialContext {
  messageHistory?: { role: 'user' | 'assistant'; content: string }[];
  formulaName?: string;
  hasFormula?: boolean;
  semReceita?: boolean;
  compounds?: CompoundInfo[];
  recipeRawText?: string;
  recipeImagePath?: string;
  retryCount?: number;
  quoteId?: string;
  lastBotMessageAt?: string;
  isReturningCustomer?: boolean;
  previousOrderCount?: number;
  discountApplied?: number;
  discountAmount?: number;
  upsellItems?: { name: string; price: number; description: string }[];
  deliveryMethod?: 'shipping' | 'pickup';
  deliveryAddress?: string;
  deliveryCep?: string;
  deliveryRegion?: string;
  deliveryFee?: number;
  isFreeShipping?: boolean;
  paymentMethod?: string;
  orderTotal?: number;
  unclearCount?: number;
  commercialData?: any;
}

const COMMERCIAL_STATES = {
  COMMERCIAL_START: 'COMMERCIAL_START',
  ASKING_FORMULA: 'ASKING_FORMULA',
  AWAITING_RECIPE: 'AWAITING_RECIPE',
  SUGGESTING_WITHOUT_RECIPE: 'SUGGESTING_WITHOUT_RECIPE',
  VALIDATING_RECIPE: 'VALIDATING_RECIPE',
  EXTRACTING_COMPOUNDS: 'EXTRACTING_COMPOUNDS',
  FETCHING_PRICES: 'FETCHING_PRICES',
  PRESENTING_QUOTE: 'PRESENTING_QUOTE',
  QUOTE_FOLLOWUP: 'QUOTE_FOLLOWUP',
  COMMERCIAL_HANDOFF: 'COMMERCIAL_HANDOFF',
  QUOTE_REVIEW: 'QUOTE_REVIEW',
  COMPETITOR_HANDOFF: 'COMPETITOR_HANDOFF',
  DISCOUNT_OFFERED: 'DISCOUNT_OFFERED',
  UPSELL_OFFERED: 'UPSELL_OFFERED',
  DELIVERY_METHOD: 'DELIVERY_METHOD',
  DELIVERY_ADDRESS: 'DELIVERY_ADDRESS',
  DELIVERY_FEE_CONFIRM: 'DELIVERY_FEE_CONFIRM',
  PAYMENT_OPTIONS: 'PAYMENT_OPTIONS',
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  PAYMENT_LINK_SENT: 'PAYMENT_LINK_SENT',
  PAYMENT_FOLLOWUP: 'PAYMENT_FOLLOWUP',
  CONFIRMING_DELIVERY_ADDRESS: 'CONFIRMING_DELIVERY_ADDRESS',
  ORDER_CONFIRMED: 'ORDER_CONFIRMED',
  POST_SALE: 'POST_SALE',
} as const;

class CommercialFlowService {
  private resolveTemplate(template: string, vars: Record<string, string>): string {
    let result = template;
    for (const [key, value] of Object.entries(vars)) {
      result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value ?? '');
    }
    result = result.replace(/\{\{[a-z_]+\}\}/g, '');
    return result.trim();
  }

  async processMessage(
    tenantId: string,
    contactId: string,
    message: string,
    mediaPath?: string,
    mediaType?: string,
  ): Promise<CommercialFlowResult> {
    const [contact, commercialConfig, tenant] = await Promise.all([
      prisma.contact.findUnique({
        where: { id: contactId },
        select: {
          id: true,
          conversationState: true,
          conversationContext: true,
          commercialData: true,
          name: true,
          pushName: true,
          remoteJid: true,
        },
      }),
      prisma.commercialConfig.findUnique({ where: { tenantId } }),
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { groqApiKey: true, googleApiKey: true, openaiApiKey: true, llmProvider: true, llmFallback: true, name: true },
      }),
    ]);

    if (!contact) {
      throw new Error(`Contato ${contactId} não encontrado`);
    }

    const config = commercialConfig || this.getDefaultConfig();
    const currentState = contact.conversationState || 'COMMERCIAL_START';
    const customerName = contact.pushName || contact.name || 'cliente';

    let context: CommercialContext = {};
    if (contact.commercialData) {
      try {
        context = JSON.parse(contact.commercialData);
      } catch {
        context = {};
      }
    }

    if (!context.messageHistory) {
      context.messageHistory = [];
    }
    context.messageHistory.push({ role: 'user', content: message });
    if (context.messageHistory.length > 16) {
      context.messageHistory = context.messageHistory.slice(-16);
    }

    let result: CommercialFlowResult;

    if (mediaPath && mediaType === 'image') {
      const imageStates: string[] = [COMMERCIAL_STATES.COMMERCIAL_START, COMMERCIAL_STATES.ASKING_FORMULA, COMMERCIAL_STATES.AWAITING_RECIPE];
      if (!imageStates.includes(currentState)) {
        context.compounds = undefined;
        context.quoteId = undefined;
        context.unclearCount = 0;
        result = await this.handleCommercialStart(tenantId, contactId, message, config, context, tenant, mediaPath, mediaType);
        if (result.newState === COMMERCIAL_STATES.PRESENTING_QUOTE) {
          context.messageHistory.push({ role: 'assistant', content: result.response });
          context.lastBotMessageAt = new Date().toISOString();
          await this.saveContext(contactId, result.newState, context);
          flowLogger.info({ contactId, tenantId, transition: `${currentState} -> ${result.newState}`, hasQuote: !!result.quoteId }, 'Commercial flow processed');
          return result;
        }
      }
    }

    const metaRedirect = await this.smartMetaClassify(message, currentState, tenant, customerName, context);
    if (metaRedirect) {
      result = metaRedirect;
    } else {
      switch (currentState) {
        case COMMERCIAL_STATES.COMMERCIAL_START:
          result = await this.handleCommercialStart(tenantId, contactId, message, config, context, tenant, mediaPath, mediaType);
          break;

        case COMMERCIAL_STATES.ASKING_FORMULA:
          result = await this.handleAskingFormula(tenantId, contactId, message, config, context, tenant, mediaPath, mediaType);
          break;

        case COMMERCIAL_STATES.AWAITING_RECIPE:
          result = await this.handleAwaitingRecipe(tenantId, contactId, message, config, context, tenant, mediaPath, mediaType);
          break;

        case COMMERCIAL_STATES.SUGGESTING_WITHOUT_RECIPE:
          result = await this.handleSuggestingWithoutRecipe(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.PRESENTING_QUOTE:
        case COMMERCIAL_STATES.QUOTE_FOLLOWUP:
          result = await this.handleQuoteFollowup(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.QUOTE_REVIEW:
          result = await this.handleQuoteReview(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.DISCOUNT_OFFERED:
          result = await this.handleDiscountOffered(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.COMPETITOR_HANDOFF:
          result = {
            response: this.resolveTemplate(config.competitorHandoffMessage, { nome_cliente: customerName }),
            newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
            shouldTransfer: true,
          };
          break;

        case COMMERCIAL_STATES.UPSELL_OFFERED:
          result = await this.handleUpsellOffered(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.DELIVERY_METHOD:
          result = await this.handleDeliveryMethod(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.DELIVERY_ADDRESS:
          result = await this.handleDeliveryAddress(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.DELIVERY_FEE_CONFIRM:
          result = await this.handleDeliveryFeeConfirm(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.PAYMENT_OPTIONS:
          result = await this.handlePaymentOptions(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.PAYMENT_PENDING:
          result = await this.handlePaymentPending(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.PAYMENT_LINK_SENT:
          result = await this.handlePaymentLinkSent(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.PAYMENT_FOLLOWUP:
          result = await this.handlePaymentFollowup(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.CONFIRMING_DELIVERY_ADDRESS:
          result = await this.handleConfirmingDeliveryAddress(tenantId, contactId, message, config, context, tenant, customerName);
          break;

        case COMMERCIAL_STATES.ORDER_CONFIRMED:
        case COMMERCIAL_STATES.POST_SALE:
          result = {
            response: 'Seu pedido já foi confirmado! Em breve entraremos em contato.',
            newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
            shouldTransfer: true,
          };
          break;

        default:
          result = await this.handleCommercialStart(tenantId, contactId, message, config, context, tenant);
          break;
      }
    }

    context.messageHistory.push({ role: 'assistant', content: result.response });
    context.lastBotMessageAt = new Date().toISOString();

    const updateData: any = {
      conversationState: result.newState,
      commercialData: JSON.stringify(context),
    };

    if (result.resetToIdle) {
      updateData.isBotActive = true;
      updateData.commercialData = null;
      updateData.detectedIntent = null;
    }

    if (result.shouldTransfer) {
      updateData.isBotActive = false;
      updateData.status = 'human';
    }

    await prisma.contact.update({
      where: { id: contactId },
      data: updateData,
    });

    flowLogger.info({
      contactId,
      tenantId,
      transition: `${currentState} -> ${result.newState}`,
      hasQuote: !!result.quoteId,
    }, 'Commercial flow processed');

    return result;
  }

  private async saveContext(contactId: string, newState: string, context: CommercialContext) {
    await prisma.contact.update({
      where: { id: contactId },
      data: {
        conversationState: newState,
        commercialData: JSON.stringify(context),
      },
    });
  }

  private async smartMetaClassify(
    message: string,
    currentState: string,
    tenant: any,
    customerName: string,
    context: CommercialContext,
  ): Promise<CommercialFlowResult | null> {
    const lower = message.toLowerCase().trim().replace(/[!.,?]/g, '');

    if (/^(oi|ola|olá|bom dia|boa tarde|boa noite|ei|eae|fala|hey)$/i.test(lower)) {
      if (currentState === COMMERCIAL_STATES.COMMERCIAL_START || currentState === COMMERCIAL_STATES.ASKING_FORMULA) {
        return null;
      }
      return {
        response: `Oi ${customerName}! 😊 Estamos no meio do seu atendimento. Em que posso te ajudar agora?`,
        newState: currentState,
        shouldTransfer: false,
      };
    }

    const humanKeywords = ['falar com alguém', 'falar com alguem', 'atendente', 'humano', 'pessoa real', 'gerente', 'responsável', 'responsavel', 'quero falar com'];
    if (humanKeywords.some(k => lower.includes(k))) {
      return {
        response: `Claro, ${customerName}! Vou te transferir para um de nossos atendentes agora. Aguarde um momento! 🤝`,
        newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
        shouldTransfer: true,
      };
    }

    const cancelKeywords = ['cancelar tudo', 'desisto de tudo', 'esquece', 'deixa pra lá', 'deixa pra la', 'não quero mais nada', 'nao quero mais'];
    if (cancelKeywords.some(k => lower.includes(k))) {
      return {
        response: `Tudo bem, ${customerName}! Cancelei o atendimento. Se precisar de algo no futuro, é só mandar mensagem. Estamos aqui! 👋`,
        newState: 'IDLE',
        shouldTransfer: false,
        resetToIdle: true,
      };
    }

    const thankKeywords = ['obrigado', 'obrigada', 'valeu', 'muito obrigado', 'brigadão', 'brigado', 'agradecido'];
    const statesNearEnd: string[] = [COMMERCIAL_STATES.ORDER_CONFIRMED, COMMERCIAL_STATES.POST_SALE, COMMERCIAL_STATES.PAYMENT_LINK_SENT, COMMERCIAL_STATES.CONFIRMING_DELIVERY_ADDRESS];
    if (thankKeywords.some(k => lower.includes(k)) && statesNearEnd.includes(currentState)) {
      return {
        response: `Por nada, ${customerName}! Foi um prazer te atender. Qualquer coisa, estamos por aqui! 💚`,
        newState: currentState,
        shouldTransfer: false,
      };
    }

    if (/^\[(?:audioMessage|stickerMessage|contactMessage|locationMessage)\]$/i.test(message)) {
      const mediaHandlers: Record<string, string> = {
        '[audiomessage]': `${customerName}, no momento não consigo ouvir áudios 🎙️ Pode digitar sua mensagem, por favor?`,
        '[stickermessage]': `😄 Adorei! Mas me diz, como posso te ajudar?`,
        '[contactmessage]': `Recebi o contato, ${customerName}! Mas preciso que me diga como posso te ajudar por aqui.`,
        '[locationmessage]': `Recebi sua localização! Se for sobre entrega, pode informar também o CEP? 📍`,
      };
      const responseText = mediaHandlers[message.toLowerCase()] || `${customerName}, pode me dizer como posso te ajudar?`;
      
      if (currentState === COMMERCIAL_STATES.DELIVERY_ADDRESS && message.toLowerCase() === '[locationmessage]') {
        return null;
      }
      
      return {
        response: responseText,
        newState: currentState,
        shouldTransfer: false,
      };
    }

    const formulaHandlingStates: string[] = [
      COMMERCIAL_STATES.COMMERCIAL_START,
      COMMERCIAL_STATES.ASKING_FORMULA,
      COMMERCIAL_STATES.AWAITING_RECIPE,
      COMMERCIAL_STATES.SUGGESTING_WITHOUT_RECIPE,
      COMMERCIAL_STATES.VALIDATING_RECIPE,
      COMMERCIAL_STATES.EXTRACTING_COMPOUNDS,
      COMMERCIAL_STATES.FETCHING_PRICES,
    ];

    if (!formulaHandlingStates.includes(currentState)) {
      const pharmaRegex = /\b[A-Za-záàâãéèêíïóôõöúüçñÁÀÂÃÉÈÊÍÏÓÔÕÖÚÜÇÑ]{3,}\s+\d+[,.]?\d*\s*(mg|ml|mcg|g|ui|iu|%|µg|caps|cap|comp)\b/gi;
      if (pharmaRegex.test(message)) {
        return {
          response: `${customerName}, percebi que você enviou uma fórmula! 🧪 Vou gerar um novo orçamento. Pode enviar a receita ou digitar os compostos!`,
          newState: COMMERCIAL_STATES.ASKING_FORMULA,
          shouldTransfer: false,
        };
      }
    }

    if (lower.length < 3 && !['ok', 'si', 'nã'].some(k => lower.startsWith(k))) {
      return {
        response: `${customerName}, pode me dizer mais sobre o que precisa? Estou aqui para te ajudar! 😊`,
        newState: currentState,
        shouldTransfer: false,
      };
    }

    return null;
  }

  private async handleCommercialStart(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    mediaPath?: string,
    mediaType?: string,
  ): Promise<CommercialFlowResult> {
    if (mediaPath && (mediaType === 'image' || mediaType === 'document')) {
      return this.processRecipeMedia(tenantId, contactId, mediaPath, config, context, tenant);
    }

    const formulaDetection = await this.detectFormulaInMessage(message, tenant);

    const hasDetectedFormula = formulaDetection.hasFormula || this.looksLikeFormula(message);

    if (hasDetectedFormula) {
      if (formulaDetection.formulaName) {
        context.formulaName = formulaDetection.formulaName;
      }
      context.hasFormula = true;

      try {
        const parsed = await this.analyzeRecipeTextWithLLM(message, tenant);
        if (parsed.compounds.length > 0) {
          context.compounds = parsed.compounds;
          context.recipeRawText = parsed.rawText;
          context.retryCount = 0;
          return this.generateQuote(tenantId, contactId, parsed.compounds, config, context, tenant);
        }
      } catch {
      }

      const formulaLabel = formulaDetection.formulaName
        ? `\n\nIdentifiquei que você está procurando: *${formulaDetection.formulaName}*\n\n`
        : '\n\n';

      return {
        response: `${config.formulaGreeting}${formulaLabel}${config.askRecipeMessage}`,
        newState: COMMERCIAL_STATES.AWAITING_RECIPE,
        shouldTransfer: false,
      };
    }

    return {
      response: `${config.formulaGreeting}\n\n${config.askFormulaMessage}`,
      newState: COMMERCIAL_STATES.ASKING_FORMULA,
      shouldTransfer: false,
    };
  }

  private async handleAskingFormula(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    mediaPath?: string,
    mediaType?: string,
  ): Promise<CommercialFlowResult> {
    if (this.isNegativeResponse(message)) {
      return {
        response: config.noFormulaMessage,
        newState: COMMERCIAL_STATES.AWAITING_RECIPE,
        shouldTransfer: false,
      };
    }

    if (mediaPath && (mediaType === 'image' || mediaType === 'document')) {
      return this.processRecipeMedia(tenantId, contactId, mediaPath, config, context, tenant);
    }

    const intent = await this.classifyFormulaResponse(message, tenant);

    if (intent === 'has_formula_text') {
      return this.processRecipeText(tenantId, contactId, message, config, context, tenant);
    }

    if (intent === 'has_photo') {
      return {
        response: config.askRecipeMessage,
        newState: COMMERCIAL_STATES.AWAITING_RECIPE,
        shouldTransfer: false,
      };
    }

    if (intent === 'wants_human') {
      return {
        response: 'Sem problemas! Vou transferir você para um de nossos especialistas. Aguarde um momento.',
        newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
        shouldTransfer: true,
      };
    }

    return {
      response: `${config.askRecipeMessage}\n\nVocê pode enviar uma *foto da receita* ou *digitar a fórmula* aqui.`,
      newState: COMMERCIAL_STATES.AWAITING_RECIPE,
      shouldTransfer: false,
    };
  }

  private async handleAwaitingRecipe(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    mediaPath?: string,
    mediaType?: string,
  ): Promise<CommercialFlowResult> {
    if (mediaPath && (mediaType === 'image' || mediaType === 'document')) {
      return this.processRecipeMedia(tenantId, contactId, mediaPath, config, context, tenant);
    }

    if (this.looksLikeFormula(message)) {
      return this.processRecipeText(tenantId, contactId, message, config, context, tenant);
    }

    if (this.isNegativeResponse(message) || message.toLowerCase().includes('humano') || message.toLowerCase().includes('atendente')) {
      return {
        response: 'Sem problemas! Vou transferir você para um de nossos especialistas.',
        newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
        shouldTransfer: true,
      };
    }

    const retryCount = (context.retryCount || 0) + 1;
    context.retryCount = retryCount;

    if (retryCount >= config.maxRetries) {
      return {
        response: 'Parece que estamos com dificuldade para entender a fórmula. Vou transferir você para um especialista que poderá te ajudar diretamente.',
        newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
        shouldTransfer: true,
      };
    }

    return {
      response: `Não consegui identificar a fórmula na sua mensagem. ${config.askRecipeMessage}`,
      newState: COMMERCIAL_STATES.AWAITING_RECIPE,
      shouldTransfer: false,
    };
  }

  private async processRecipeMedia(
    tenantId: string,
    contactId: string,
    mediaPath: string,
    config: any,
    context: CommercialContext,
    tenant: any,
  ): Promise<CommercialFlowResult> {
    try {
      const googleApiKey = this.getTenantGoogleApiKey(tenant);
      const validationResult = await visionService.validateRecipe(mediaPath, googleApiKey);

      const hasValidCompounds = validationResult.compounds.length >= 1 && validationResult.confidence >= 0.5;

      if (!hasValidCompounds) {
        const retryCount = (context.retryCount || 0) + 1;
        context.retryCount = retryCount;

        if (retryCount >= config.maxRetries) {
          return {
            response: `${config.invalidRecipeMessage}\n\nVou transferir você para um especialista que poderá verificar a receita diretamente.`,
            newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
            shouldTransfer: true,
          };
        }

        const reasonPrefix = validationResult.invalidReason ? `${validationResult.invalidReason}\n\n` : '';
        return {
          response: `${reasonPrefix}${config.suggestWithoutRecipeMessage || 'Gostaria de ver opções de produtos sem necessidade de receita? (Responda *Sim* ou *Não*)'}`,
          newState: COMMERCIAL_STATES.SUGGESTING_WITHOUT_RECIPE,
          shouldTransfer: false,
        };
      }

      context.compounds = validationResult.compounds;
      context.recipeRawText = validationResult.rawText;
      context.recipeImagePath = mediaPath;
      context.retryCount = 0;

      return this.generateQuote(tenantId, contactId, validationResult.compounds, config, context, tenant, mediaPath);
    } catch (error: any) {
      flowLogger.error({ contactId, error: error.message }, 'Recipe media processing failed');
      return {
        response: 'Tive dificuldades ao analisar a imagem. Poderia tentar enviar novamente ou digitar a fórmula por texto?',
        newState: COMMERCIAL_STATES.AWAITING_RECIPE,
        shouldTransfer: false,
      };
    }
  }

  private async handleSuggestingWithoutRecipe(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const msgLower = message.toLowerCase();

    // Detect competitor mention → handoff with discount offer
    const competitorPhrases = (config.competitorPhrases || '').split(',').map((p: string) => p.trim().toLowerCase()).filter(Boolean);
    if (competitorPhrases.some((phrase: string) => msgLower.includes(phrase))) {
      return {
        response: this.resolveTemplate(config.competitorHandoffMessage, { nome_cliente: customerName }),
        newState: COMMERCIAL_STATES.COMPETITOR_HANDOFF,
        shouldTransfer: false,
      };
    }

    // Use LLM to detect yes/no intent
    let intent = 'unclear';
    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Classifique a resposta do cliente sobre querer ver opções de produtos sem receita médica.
Responda em JSON: {"intent": "yes" | "no" | "has_recipe" | "unclear"}
- yes: cliente quer ver produtos sem receita (sim, quero, pode ser, mostra, claro, vamos ver, por favor)
- no: cliente não quer produtos sem receita (não, obrigado, não quero, prefiro não)
- has_recipe: cliente diz que tem receita ou vai buscar (tenho sim, vou buscar, deixa eu procurar, tenho a receita)
- unclear: resposta ambígua ou fora de contexto`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.1,
        maxTokens: 100,
        jsonMode: true,
      });
      intent = this.safeParseLLMJson(result.content);
    } catch {
      intent = 'unclear';
    }

    if (intent === 'yes') {
      context.semReceita = true;
      const otcCompounds: CompoundInfo[] = context.compounds?.length
        ? context.compounds
        : [{ name: context.formulaName || 'Produto sem receita', concentration: '', quantity: '1', unit: 'unidade' }];
      return this.generateQuote(tenantId, contactId, otcCompounds, config, context, tenant);
    }

    if (intent === 'has_recipe') {
      context.retryCount = 0;
      return {
        response: `Ótimo! 👍 Pode enviar a foto da receita ou digitar os compostos aqui.`,
        newState: COMMERCIAL_STATES.AWAITING_RECIPE,
        shouldTransfer: false,
      };
    }

    if (intent === 'no') {
      return {
        response: `Sem problemas, ${customerName}! Se encontrar a receita, pode enviar aqui a qualquer momento. Também posso conectar você com nossa equipe para mais opções. 😊`,
        newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
        shouldTransfer: true,
      };
    }

    // Unclear — check retry then hand off
    const retryCount = (context.retryCount || 0) + 1;
    context.retryCount = retryCount;
    if (retryCount >= (config.maxRetries || 2)) {
      return {
        response: `Vou conectar você com nossa equipe para te ajudar melhor. Um momento! 🤝`,
        newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
        shouldTransfer: true,
      };
    }

    return {
      response: `Não entendi muito bem. 😊 Você gostaria de ver produtos sem necessidade de receita? Responda *Sim* ou *Não*.`,
      newState: COMMERCIAL_STATES.SUGGESTING_WITHOUT_RECIPE,
      shouldTransfer: false,
    };
  }

  private resolveApiKeyForProvider(tenant: any, providerType: string): string | undefined {
    if (providerType === 'gemini') return decryptIfNeeded(tenant?.googleApiKey) || undefined;
    if (providerType === 'openai') return decryptIfNeeded(tenant?.openaiApiKey) || undefined;
    return decryptIfNeeded(tenant?.groqApiKey) || undefined;
  }

  private getTenantLLMProvider(tenant: any): ReturnType<typeof getLLMProvider> {
    const providerType = (tenant?.llmProvider || 'gemini') as any;
    const fallbackType = tenant?.llmFallback || 'none';
    const apiKey = this.resolveApiKeyForProvider(tenant, providerType);

    if (fallbackType && fallbackType !== 'none' && fallbackType !== providerType) {
      const fallbackKey = this.resolveApiKeyForProvider(tenant, fallbackType);
      const primary = getLLMProvider(apiKey, providerType);
      const fallback = getLLMProvider(fallbackKey, fallbackType);
      return {
        name: `${primary.name}+${fallback.name}`,
        model: primary.model,
        isAvailable: () => primary.isAvailable() || fallback.isAvailable(),
        async complete(opts: any) {
          if (primary.isAvailable()) {
            try { return await primary.complete(opts); } catch {}
          }
          return fallback.complete(opts);
        },
      } as any;
    }

    return getLLMProvider(apiKey, providerType);
  }

  private getTenantGoogleApiKey(tenant: any): string | undefined {
    return decryptIfNeeded(tenant?.googleApiKey) || process.env.GOOGLE_API_KEY || undefined;
  }

  private async analyzeRecipeTextWithLLM(
    text: string,
    tenant: any,
  ): Promise<{ isValid: boolean; compounds: CompoundInfo[]; rawText: string; invalidReason?: string }> {
    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Você é um farmacêutico especialista em fórmulas magistrais. Analise o texto do cliente e extraia os compostos farmacêuticos.

RESPONDA em JSON:
{
  "isValid": true/false,
  "compounds": [
    { "name": "nome do composto", "concentration": "concentração", "quantity": "quantidade", "unit": "unidade" }
  ],
  "invalidReason": "motivo se inválida"
}

Exemplos de compostos válidos:
- Magnésio quelato 300mg → name: "Magnésio Quelato", concentration: "300mg", quantity: "60", unit: "cápsulas"
- Vitamina D3 2000UI → name: "Vitamina D3", concentration: "2000UI", quantity: "60", unit: "cápsulas"
- Minoxidil 5% 100ml → name: "Minoxidil", concentration: "5%", quantity: "100", unit: "ml"

Se a quantidade não for especificada, use "60" como padrão para cápsulas e "100" para ml.
Considere válida qualquer menção a suplementos, vitaminas, minerais ou medicamentos com concentração.`,
          },
          { role: 'user', content: text },
        ],
        temperature: 0.1,
        maxTokens: 800,
        jsonMode: true,
      });

      let parsed: any;
      try {
        const cleaned = result.content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
        parsed = JSON.parse(cleaned);
      } catch {
        const jsonMatch = result.content.match(/\{[\s\S]*\}/);
        parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { compounds: [] };
      }
      return {
        isValid: parsed.isValid !== false && parsed.compounds?.length > 0,
        compounds: (parsed.compounds || []).map((c: any) => ({
          name: c.name || '',
          concentration: c.concentration || '',
          quantity: c.quantity || '60',
          unit: c.unit || 'cápsulas',
        })),
        rawText: text,
        invalidReason: parsed.invalidReason,
      };
    } catch (err: any) {
      return { isValid: false, compounds: [], rawText: text, invalidReason: 'Não consegui interpretar a fórmula' };
    }
  }

  private async processRecipeText(
    tenantId: string,
    contactId: string,
    text: string,
    config: any,
    context: CommercialContext,
    tenant: any,
  ): Promise<CommercialFlowResult> {
    try {
      const googleApiKey = this.getTenantGoogleApiKey(tenant);
      let validationResult;

      if (googleApiKey) {
        try {
          validationResult = await visionService.analyzeText(text, googleApiKey);
        } catch {
          validationResult = await this.analyzeRecipeTextWithLLM(text, tenant);
        }
      } else {
        validationResult = await this.analyzeRecipeTextWithLLM(text, tenant);
      }

      if (validationResult.compounds.length === 0) {
        const retryCount = (context.retryCount || 0) + 1;
        context.retryCount = retryCount;

        if (retryCount >= config.maxRetries) {
          return {
            response: 'Não consegui interpretar a fórmula. Vou transferir você para um especialista.',
            newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
            shouldTransfer: true,
          };
        }

        return {
          response: validationResult.invalidReason || 'Não consegui identificar os compostos na fórmula. Poderia detalhar melhor? Exemplo: "Minoxidil 5% - 100ml"',
          newState: COMMERCIAL_STATES.AWAITING_RECIPE,
          shouldTransfer: false,
        };
      }

      context.compounds = validationResult.compounds;
      context.recipeRawText = text;
      context.retryCount = 0;

      return this.generateQuote(tenantId, contactId, validationResult.compounds, config, context, tenant);
    } catch (error: any) {
      flowLogger.error({ contactId, error: error.message }, 'Recipe text processing failed');
      return {
        response: 'Tive dificuldades ao analisar a fórmula. Poderia enviar novamente de outra forma?',
        newState: COMMERCIAL_STATES.AWAITING_RECIPE,
        shouldTransfer: false,
      };
    }
  }

  private async generateQuote(
    tenantId: string,
    contactId: string,
    compounds: CompoundInfo[],
    config: any,
    context: CommercialContext,
    tenant: any,
    imagePath?: string,
  ): Promise<CommercialFlowResult> {
    try {
      const totalWeight = this.extractTotalWeight(compounds);

      const resolvedCompounds = compounds.map(c => {
        const resolvedQty = this.resolveCompoundQuantity(c, totalWeight);
        return { ...c, quantity: resolvedQty.quantity, unit: resolvedQty.unit };
      });

      let formulaSubtotal = 0;
      let formulaQuoteData: any = null;
      let usedFormulaQuote = false;

      if (config.fcApiEnabled && config.fcMode === 'agent' && config.fcAgentUrl) {
        try {
          const totalUnits = this.extractNumberOfUnits(resolvedCompounds);
          const fcIngredients = resolvedCompounds.map(c => ({
            name: this.simplifyCompoundName(c.name),
            quantity: parseFloat(c.quantity) || 1,
            unit: c.unit || 'mg',
          }));
          const formType = this.detectFormType(resolvedCompounds);

          flowLogger.info({
            ingredients: fcIngredients.map(i => `${i.name} ${i.quantity}${i.unit}`),
            numberOfUnits: totalUnits,
            formType,
          }, 'Calling FC Agent formula quote');

          const fcQuote = await Promise.race([
            fcertaApiService.formulaQuote(tenantId, fcIngredients, totalUnits, formType),
            new Promise<any>((_, reject) => setTimeout(() => reject(new Error('FC formula quote timeout')), 20000)),
          ]);

          if (fcQuote.success && (fcQuote.custoMateriaPrima || fcQuote.rawMaterialCost) > 0) {
            formulaSubtotal = fcQuote.custoMateriaPrima || fcQuote.rawMaterialCost || 0;
            formulaQuoteData = fcQuote;
            usedFormulaQuote = true;

            flowLogger.info({
              custoMateriaPrima: fcQuote.custoMateriaPrima,
              breakdown: fcQuote.breakdown,
              capsuleSize: fcQuote.capsuleSize,
            }, 'FC formula quote received');
          } else {
            flowLogger.warn({ error: fcQuote.error }, 'FC formula quote returned zero or failed');
          }
        } catch (e: any) {
          flowLogger.warn({ error: e.message }, 'FC formula quote failed, falling back to batch pricing');
        }
      }

      if (!usedFormulaQuote) {
        const priceRequests: PriceRequest[] = resolvedCompounds.map(c => ({
          name: c.name,
          concentration: c.concentration,
          quantity: c.quantity,
          unit: c.unit,
        }));

        const prices = await pricingAgentService.fetchPrices(
          priceRequests,
          config.pricingApiUrl || '',
          config.pricingApiKey || '',
          config.pricingApiMethod || 'http',
          tenantId,
        );

        if (config.fcApiEnabled && config.fcMode === 'agent' && config.fcAgentUrl) {
          const missingIdx = prices.map((p, i) => p.unitPrice === 0 ? i : -1).filter(i => i >= 0);
          if (missingIdx.length > 0) {
            try {
              const batchRequest = missingIdx.map(idx => ({
                name: this.simplifyCompoundName(priceRequests[idx].name),
                quantity: priceRequests[idx].quantity,
              }));
              const batchResults = await Promise.race([
                fcertaApiService.batchPricing(tenantId, batchRequest),
                new Promise<any[]>((_, reject) => setTimeout(() => reject(new Error('FC batch timeout')), 15000)),
              ]);
              missingIdx.forEach((priceIdx, batchIdx) => {
                const result = batchResults[batchIdx];
                if (result?.found && result.preco && result.preco > 0) {
                  const qty = parseFloat(priceRequests[priceIdx].quantity) || 1;
                  const totalPrice = parseFloat((result.preco * qty).toFixed(2));
                  prices[priceIdx] = {
                    ...prices[priceIdx],
                    unitPrice: result.preco,
                    totalPrice,
                    notes: `Catálogo FC: ${result.descricao || priceRequests[priceIdx].name}`,
                  };
                }
              });
            } catch (e: any) {
              flowLogger.warn({ error: e.message }, 'FC batch pricing fallback skipped');
            }
          }
        }

        formulaSubtotal = prices.reduce((sum, p) => sum + p.totalPrice, 0);
      }

      const totalUnitsForPricing = Math.max(this.extractNumberOfUnits(resolvedCompounds), 1);

      let simulatedQuote: any = null;
      let usedSimulatedQuote = false;
      let manipulationCost = 0;
      let ingredientPremiumTotal = 0;

      if (config.fcApiEnabled && config.fcMode === 'agent' && config.fcAgentUrl) {
        try {
          const simCompounds = resolvedCompounds
            .filter((c: any) => c.name && c.name.trim().length > 0)
            .map((c: any) => ({
              name: this.simplifyCompoundName(c.name),
              dose: this.extractDose(c),
              unit: this.extractUnit(c),
            }));

          if (simCompounds.length > 0) {
            simulatedQuote = await Promise.race([
              fcertaApiService.simulateQuote(tenantId, simCompounds, totalUnitsForPricing),
              new Promise<any>((_, reject) => setTimeout(() => reject(new Error('Simulate quote timeout')), 20000)),
            ]);
          }
        } catch (e: any) {
          flowLogger.warn({ error: e.message }, 'Failed to simulate quote via FC Agent');
        }
      }

      let formulaCost: number;

      if (simulatedQuote?.success && simulatedQuote.quote?.prreal > 0
          && isFinite(simulatedQuote.quote.prreal) && simulatedQuote.quote.prreal < 100000) {
        usedSimulatedQuote = true;
        formulaCost = simulatedQuote.quote.prcobr || simulatedQuote.quote.prreal;
        manipulationCost = simulatedQuote.breakdown?.manipulationFee || 0;
        ingredientPremiumTotal = simulatedQuote.breakdown?.ingredientsSellValue || 0;

        flowLogger.info({
          simulatedPrice: formulaCost,
          prreal: simulatedQuote.quote.prreal,
          prcobr: simulatedQuote.quote.prcobr,
          breakdown: simulatedQuote.breakdown,
          matchedCompounds: simulatedQuote.compounds?.map((c: any) => `${c.inputName} → ${c.matchedName}`),
          unmatchedCompounds: simulatedQuote.unmatchedCompounds,
          historicalMatch: simulatedQuote.historicalMatch,
          manipFeeSource: simulatedQuote.breakdown?.manipFeeSource,
        }, 'FC Agent simulated quote applied');
      } else {
        const pricingResult = await pricingCalculatorService.calculate({
          tenantId,
          ingredients: resolvedCompounds.map((c: any) => ({
            name: c.name,
            quantity: parseFloat(c.concentration) || parseFloat(c.quantity) || 1,
            unit: c.unit || 'mg',
          })),
          numberOfUnits: totalUnitsForPricing,
        });

        if (pricingResult.success && pricingResult.finalPrice > 0) {
          formulaCost = pricingResult.finalPrice;
          manipulationCost = pricingResult.custoManipulacao;
          flowLogger.info({
            pricingMethod: 'pricing_calculator',
            ruleName: pricingResult.ruleName,
            factorApplied: pricingResult.factorApplied,
            factorType: pricingResult.factorType,
            custoMateriaPrima: pricingResult.custoMateriaPrima,
            finalPrice: pricingResult.finalPrice,
          }, 'Using pricing calculator rules');
        } else {
          const baseFixedCost = config.baseManipulationFee || 29;
          const perUnitCost = 0.50;
          manipulationCost = baseFixedCost + (perUnitCost * totalUnitsForPricing);
          const marginPercent = config.marginPercent || 0;
          const ingredientMarkup = formulaSubtotal * (marginPercent / 100);
          formulaCost = manipulationCost + formulaSubtotal + ingredientMarkup;

          flowLogger.info({ fallbackReason: pricingResult.error || simulatedQuote?.error || 'No pricing rules configured' }, 'Using legacy fallback pricing model');
        }
      }

      const minimumPrice = config.minimumFormulaPrice || 0;
      const finalPrice = parseFloat(Math.max(formulaCost, minimumPrice).toFixed(2));

      flowLogger.info({
        rawMaterialCost: formulaSubtotal,
        totalUnits: totalUnitsForPricing,
        manipulationCost,
        ingredientPremiumTotal,
        formulaCost,
        minimumPrice,
        finalPrice,
        usedFormulaQuote,
        usedSimulatedQuote,
        pricingMethod: usedSimulatedQuote ? 'fc_simulated_quote' : 'base_model',
      }, 'Formula price calculation');

      const compoundsForStorage = resolvedCompounds.map((c, i) => {
        const fcIng = formulaQuoteData?.ingredients?.[i];
        return {
          ...c,
          price: fcIng?.custoTotal || 0,
          unitPrice: fcIng?.precoGrama || 0,
          available: fcIng ? fcIng.encontrado : true,
          notes: fcIng?.encontrado ? `FC: ${fcIng.nome}` : '',
          priceSource: usedFormulaQuote ? 'fc_formula_quote' : 'estimate',
          fcCodigo: fcIng?.codigo || null,
        };
      });

      const quoteBreakdown = {
        items: resolvedCompounds.map((c, i) => ({
          name: c.name,
          concentration: c.concentration,
          quantity: c.quantity,
          unit: c.unit,
          unitPrice: compoundsForStorage[i].unitPrice,
          totalPrice: compoundsForStorage[i].price,
          available: compoundsForStorage[i].available,
        })),
        subtotal: formulaSubtotal,
        manipulationCost,
        totalUnits: totalUnitsForPricing,
        ingredientPremium: ingredientPremiumTotal,
        finalPrice,
        minimumPrice,
        currency: 'BRL',
        pricingMethod: usedSimulatedQuote ? 'fc_simulated_quote' : 'base_model',
        priceSource: usedSimulatedQuote ? 'fc_simulated_quote' : (usedFormulaQuote ? 'fc_formula_quote' : 'fallback'),
        fcBreakdown: simulatedQuote?.breakdown || formulaQuoteData?.breakdown || null,
        capsuleSize: formulaQuoteData?.capsuleSize || null,
        isEstimated: usedSimulatedQuote ? (simulatedQuote.quote?.isEstimated ?? true) : true,
        simulatedQuote: usedSimulatedQuote ? {
          prreal: simulatedQuote.quote.prreal,
          prcobr: simulatedQuote.quote.prcobr,
          historicalMatch: simulatedQuote.historicalMatch,
          manipFeeSource: simulatedQuote.breakdown?.manipFeeSource,
        } : null,
      };

      const validUntil = new Date();
      validUntil.setHours(validUntil.getHours() + 24);

      const dbQuote = await prisma.quote.create({
        data: {
          tenantId,
          contactId,
          compounds: JSON.stringify(compoundsForStorage),
          totalPrice: formulaSubtotal,
          marginApplied: config.marginPercent || 0,
          finalPrice,
          priceBreakdown: JSON.stringify(quoteBreakdown),
          recipeRawText: context.recipeRawText || '',
          recipeImagePath: imagePath || null,
          status: 'pending',
          validUntil,
        },
      });

      context.quoteId = dbQuote.id;

      const compoundsSummary = resolvedCompounds.map(c =>
        `✅ *${c.name}* ${c.concentration} — ${c.quantity} ${c.unit}`
      ).join('\n');

      let response: string;
      if (finalPrice > 0) {
        response = pricingAgentService.formatQuoteMessage(
          quoteBreakdown as any,
          config.quoteIntroMessage,
          config.quoteFooterMessage,
        );
      } else {
        response = `${config.quoteIntroMessage}\n\n📋 *Compostos identificados:*\n\n${compoundsSummary}\n\n💰 Os preços serão confirmados por um de nossos especialistas em breve.\n\n${config.quoteFooterMessage}`;
      }

      return {
        response,
        newState: COMMERCIAL_STATES.PRESENTING_QUOTE,
        shouldTransfer: false,
        quoteId: dbQuote.id,
      };
    } catch (error: any) {
      flowLogger.error({ contactId, error: error.message }, 'Quote generation failed');
      return {
        response: 'Identifiquei os compostos da fórmula, mas preciso de um especialista para calcular o orçamento. Vou transferir você agora.',
        newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
        shouldTransfer: true,
      };
    }
  }

  private async handleQuoteFollowup(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const intent = await this.classifyQuoteResponse(message, tenant);

    const acceptOrder = async () => {
      if (context.quoteId) {
        await prisma.quote.update({
          where: { id: context.quoteId },
          data: { status: 'accepted' },
        });
      }
    };

    if (intent === 'accept') {
      await acceptOrder();

      if (config.upsellEnabled) {
        return this.presentUpsell(config, context, customerName);
      }

      return {
        response: config.deliveryAskMessage,
        newState: COMMERCIAL_STATES.DELIVERY_METHOD,
        shouldTransfer: false,
        quoteId: context.quoteId,
      };
    }

    if (intent === 'ask_payment') {
      await acceptOrder();

      const paymentMethods = (config.paymentMethods || []).join(', ') || 'PIX, boleto e cartão';
      const response = `Ótimo, ${customerName}! Pedido confirmado 🎉\n\nAceitamos: *${paymentMethods}*.\n\nAntes de gerar o link de pagamento, me diga: ${config.deliveryAskMessage}`;

      if (config.upsellEnabled) {
        return this.presentUpsell(config, context, customerName);
      }

      return {
        response,
        newState: COMMERCIAL_STATES.DELIVERY_METHOD,
        shouldTransfer: false,
        quoteId: context.quoteId,
      };
    }

    if (intent === 'ask_delivery') {
      await acceptOrder();

      const deliveryInfo = config.deliveryEnabled
        ? `📦 *Envio*: R$ ${config.deliveryFeeCuritiba?.toFixed(2) || '15,00'} (Curitiba) / R$ ${config.deliveryFeeMetro?.toFixed(2) || '20,00'} (região metropolitana).\n🏪 *Retirada*: gratuita em nossa farmácia${config.pickupAddress ? ` — ${config.pickupAddress}` : ''}.\n${config.freeShippingThreshold ? `✨ Frete grátis em pedidos acima de R$ ${config.freeShippingThreshold.toFixed(2)}!` : ''}`
        : `🏪 Retirada disponível${config.pickupAddress ? ` em ${config.pickupAddress}` : ''}.`;

      const response = `${deliveryInfo}\n\n${config.deliveryAskMessage}`;

      if (config.upsellEnabled) {
        return this.presentUpsell(config, context, customerName);
      }

      return {
        response,
        newState: COMMERCIAL_STATES.DELIVERY_METHOD,
        shouldTransfer: false,
        quoteId: context.quoteId,
      };
    }

    if (intent === 'reject') {
      const response = this.resolveTemplate(config.quoteRefusalMessage, { nome_cliente: customerName });
      return {
        response,
        newState: COMMERCIAL_STATES.QUOTE_REVIEW,
        shouldTransfer: false,
      };
    }

    if (intent === 'negotiate') {
      return {
        response: `Entendo, ${customerName}! 😊 Me conta mais — o que te preocupou no valor? Assim posso ver as melhores opções para você.`,
        newState: COMMERCIAL_STATES.QUOTE_REVIEW,
        shouldTransfer: false,
      };
    }

    if (intent === 'question') {
      return {
        response: `Claro, ${customerName}! 😊 Pode perguntar — respondo e, quando quiser confirmar o pedido, é só me dizer!`,
        newState: COMMERCIAL_STATES.QUOTE_FOLLOWUP,
        shouldTransfer: false,
      };
    }

    if (intent === 'new_order') {
      return {
        response: `Perfeito, ${customerName}! 🧪 Pode enviar a nova receita ou digitar a fórmula que faço o orçamento na hora!`,
        newState: COMMERCIAL_STATES.ASKING_FORMULA,
        shouldTransfer: false,
      };
    }

    const unclearCount = (context.unclearCount || 0) + 1;
    context.unclearCount = unclearCount;

    if (unclearCount >= 2) {
      context.unclearCount = 0;
      return {
        response: `${customerName}, parece que você precisa de um atendimento mais personalizado. Vou te transferir para um de nossos especialistas que pode te ajudar melhor! 😊`,
        newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
        shouldTransfer: true,
      };
    }

    return {
      response: `${customerName}, me diz o que gostaria de fazer:\n\n✅ *Sim* — confirmar o pedido\n❌ *Não* — cancelar\n💬 Ou pode perguntar sobre *entrega*, *pagamento* ou tirar dúvidas!`,
      newState: COMMERCIAL_STATES.QUOTE_FOLLOWUP,
      shouldTransfer: false,
    };
  }

  private async handleQuoteReview(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const reason = await this.classifyRefusalReason(message, tenant);

    if (reason === 'competitor') {
      const competitorPhrases = (config.competitorPhrases || '').split(',').map((p: string) => p.trim().toLowerCase());
      const msgLower = message.toLowerCase();
      const mentionedCompetitor = competitorPhrases.some((phrase: string) => phrase && msgLower.includes(phrase));

      if (mentionedCompetitor || reason === 'competitor') {
        const response = this.resolveTemplate(config.competitorHandoffMessage, { nome_cliente: customerName });
        return {
          response,
          newState: COMMERCIAL_STATES.COMPETITOR_HANDOFF,
          shouldTransfer: true,
        };
      }
    }

    if (reason === 'too_expensive') {
      return this.offerDiscount(tenantId, contactId, config, context, tenant, customerName);
    }

    if (reason === 'not_now') {
      if (context.quoteId) {
        await prisma.quote.update({
          where: { id: context.quoteId },
          data: { status: 'rejected' },
        });
      }
      return {
        response: `Sem problemas, ${customerName}! Quando precisar, estaremos aqui. Até breve! 😊`,
        newState: 'IDLE',
        shouldTransfer: false,
      };
    }

    return this.offerDiscount(tenantId, contactId, config, context, tenant, customerName);
  }

  private async offerDiscount(
    tenantId: string,
    contactId: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const previousOrders = await prisma.quote.count({
      where: { contactId, tenantId, status: 'accepted' },
    });
    const isReturning = previousOrders >= (config.loyaltyOrderThreshold || 1);

    context.isReturningCustomer = isReturning;
    context.previousOrderCount = previousOrders;

    let discountPercent: number;
    let templateMessage: string;

    if (isReturning) {
      discountPercent = config.loyaltyDiscountPercent || 10;
      templateMessage = config.loyaltyDiscountMessage;
    } else {
      discountPercent = config.defaultDiscountPercent || 10;
      templateMessage = config.discountOfferMessage;
    }

    let currentPrice = 0;
    if (context.quoteId) {
      const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
      if (quoteData) {
        currentPrice = quoteData.finalPrice || 0;
      }
    }

    const discountAmount = currentPrice * (discountPercent / 100);
    const discountedPrice = currentPrice - discountAmount;

    context.discountApplied = discountPercent;
    context.discountAmount = discountAmount;

    const response = this.resolveTemplate(templateMessage, {
      nome_cliente: customerName,
      percentual_desconto: discountPercent.toString(),
      valor_com_desconto: discountedPrice.toFixed(2),
      valor_economizado: discountAmount.toFixed(2),
      formula_nome: context.formulaName || 'sua fórmula',
    });

    return {
      response,
      newState: COMMERCIAL_STATES.DISCOUNT_OFFERED,
      shouldTransfer: false,
    };
  }

  private async handleDiscountOffered(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const intent = await this.classifyDiscountResponse(message, tenant);

    if (intent === 'accept') {
      if (context.quoteId && context.discountApplied) {
        const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
        if (quoteData) {
          const discountAmount = quoteData.finalPrice * (context.discountApplied / 100);
          const newFinalPrice = quoteData.finalPrice - discountAmount;
          const orderTotal = newFinalPrice + (quoteData.upsellTotal || 0) + (quoteData.deliveryFee || 0);

          await prisma.quote.update({
            where: { id: context.quoteId },
            data: {
              status: 'accepted',
              discountPercent: context.discountApplied,
              discountAmount: discountAmount,
              discountReason: context.isReturningCustomer ? 'loyalty' : 'standard',
              isLoyaltyDiscount: context.isReturningCustomer || false,
              finalPrice: newFinalPrice,
              orderTotal: orderTotal,
            },
          });
        }
      }

      if (config.upsellEnabled) {
        return this.presentUpsell(config, context, customerName);
      }

      return {
        response: config.deliveryAskMessage,
        newState: COMMERCIAL_STATES.DELIVERY_METHOD,
        shouldTransfer: false,
        quoteId: context.quoteId,
      };
    }

    if (intent === 'reject') {
      if (context.quoteId) {
        await prisma.quote.update({
          where: { id: context.quoteId },
          data: { status: 'rejected' },
        });
      }
      return {
        response: `Sem problemas, ${customerName}! Se mudar de ideia, estamos aqui. Até mais! 😊`,
        newState: 'IDLE',
        shouldTransfer: false,
      };
    }

    if (intent === 'negotiate_more') {
      const response = this.resolveTemplate(config.competitorHandoffMessage, { nome_cliente: customerName });
      return {
        response,
        newState: COMMERCIAL_STATES.COMPETITOR_HANDOFF,
        shouldTransfer: true,
      };
    }

    return {
      response: 'Deseja aceitar o desconto? Responda com *sim* para aproveitar ou *não* para recusar.',
      newState: COMMERCIAL_STATES.DISCOUNT_OFFERED,
      shouldTransfer: false,
    };
  }

  private presentUpsell(
    config: any,
    context: CommercialContext,
    customerName: string,
  ): CommercialFlowResult {
    let upsellItems: { name: string; price: number; description: string }[] = [];
    try {
      upsellItems = JSON.parse(config.upsellTemplates || '[]');
    } catch {
      upsellItems = [];
    }

    if (upsellItems.length === 0) {
      return {
        response: config.deliveryAskMessage,
        newState: COMMERCIAL_STATES.DELIVERY_METHOD,
        shouldTransfer: false,
        quoteId: context.quoteId,
      };
    }

    const sugestoes = upsellItems.map((item, i) =>
      `${i + 1}. *${item.name}* — R$ ${item.price.toFixed(2)}\n   ${item.description}`
    ).join('\n\n');

    const response = this.resolveTemplate(config.upsellMessage, {
      nome_cliente: customerName,
      formula_nome: context.formulaName || 'sua fórmula',
      sugestoes: sugestoes,
    });

    return {
      response,
      newState: COMMERCIAL_STATES.UPSELL_OFFERED,
      shouldTransfer: false,
    };
  }

  private async handleUpsellOffered(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const intent = await this.classifyUpsellResponse(message, tenant);

    if (intent === 'accept') {
      let upsellItems: { name: string; price: number; description: string }[] = [];
      try {
        upsellItems = JSON.parse(config.upsellTemplates || '[]');
      } catch {
        upsellItems = [];
      }

      const selectedItems = this.parseSelectedUpsellItems(message, upsellItems);
      const upsellTotal = selectedItems.reduce((sum, item) => sum + item.price, 0);

      context.upsellItems = selectedItems;

      if (context.quoteId) {
        const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
        if (quoteData) {
          const orderTotal = quoteData.finalPrice + upsellTotal + (quoteData.deliveryFee || 0);
          await prisma.quote.update({
            where: { id: context.quoteId },
            data: {
              upsellItems: JSON.stringify(selectedItems),
              upsellTotal: upsellTotal,
              orderTotal: orderTotal,
            },
          });
        }
      }

      return {
        response: config.deliveryAskMessage,
        newState: COMMERCIAL_STATES.DELIVERY_METHOD,
        shouldTransfer: false,
        quoteId: context.quoteId,
      };
    }

    const response = this.resolveTemplate(config.upsellRefusalMessage, { nome_cliente: customerName });
    return {
      response: response + '\n\n' + config.deliveryAskMessage,
      newState: COMMERCIAL_STATES.DELIVERY_METHOD,
      shouldTransfer: false,
      quoteId: context.quoteId,
    };
  }

  private async handleDeliveryMethod(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const intent = await this.classifyDeliveryMethod(message, tenant);

    if (intent === 'shipping') {
      context.deliveryMethod = 'shipping';
      return {
        response: config.deliveryAddressMessage,
        newState: COMMERCIAL_STATES.DELIVERY_ADDRESS,
        shouldTransfer: false,
      };
    }

    if (intent === 'pickup') {
      context.deliveryMethod = 'pickup';
      context.deliveryFee = 0;

      if (context.quoteId) {
        const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
        if (quoteData) {
          const orderTotal = quoteData.finalPrice + (quoteData.upsellTotal || 0);
          await prisma.quote.update({
            where: { id: context.quoteId },
            data: {
              deliveryMethod: 'pickup',
              deliveryFee: 0,
              orderTotal: orderTotal,
            },
          });
        }
      }

      const response = this.resolveTemplate(config.pickupMessage, {
        nome_cliente: customerName,
        endereco_retirada: config.pickupAddress || '',
        horario_funcionamento: config.pickupHours || '',
      });

      return {
        response,
        newState: COMMERCIAL_STATES.PAYMENT_OPTIONS,
        shouldTransfer: false,
      };
    }

    return {
      response: config.deliveryAskMessage,
      newState: COMMERCIAL_STATES.DELIVERY_METHOD,
      shouldTransfer: false,
    };
  }

  private async handleDeliveryAddress(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const cepMatch = message.match(/\d{5}-?\d{3}/);

    if (!cepMatch) {
      return {
        response: 'Não consegui identificar o CEP no endereço. Por favor, inclua o CEP (formato: 12345-678) junto ao endereço completo.',
        newState: COMMERCIAL_STATES.DELIVERY_ADDRESS,
        shouldTransfer: false,
      };
    }

    const cep = cepMatch[0].replace('-', '');
    const cepPrefix = parseInt(cep.substring(0, 5), 10);

    context.deliveryAddress = message;
    context.deliveryCep = cepMatch[0];

    const curitibaRanges = this.parseCepRanges(config.curitibaCepRanges || '80000-83999');
    const metroRanges = this.parseCepRanges(config.metroCepRanges || '84000-84999');

    let fee = 0;
    let region = '';

    const inCuritiba = curitibaRanges.some(([min, max]) => cepPrefix >= min && cepPrefix <= max);
    const inMetro = metroRanges.some(([min, max]) => cepPrefix >= min && cepPrefix <= max);

    if (inCuritiba) {
      fee = config.deliveryFeeCuritiba || 15;
      region = 'Curitiba';
    } else if (inMetro) {
      fee = config.deliveryFeeMetro || 20;
      region = 'Região Metropolitana';
    } else {
      if (config.pickupAddress) {
        context.deliveryMethod = 'pickup';
        context.deliveryFee = 0;
        if (context.quoteId) {
          const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
          if (quoteData) {
            await prisma.quote.update({
              where: { id: context.quoteId },
              data: { deliveryMethod: 'pickup', deliveryFee: 0, orderTotal: quoteData.finalPrice + (quoteData.upsellTotal || 0) },
            });
          }
        }
        const pickupMsg = this.resolveTemplate(config.pickupMessage, {
          nome_cliente: customerName,
          endereco_retirada: config.pickupAddress || '',
          horario_funcionamento: config.pickupHours || '',
        });
        return {
          response: `Infelizmente não realizamos entregas para o CEP ${cepMatch[0]}. Mas você pode retirar na loja!\n\n${pickupMsg}`,
          newState: COMMERCIAL_STATES.PAYMENT_OPTIONS,
          shouldTransfer: false,
        };
      }
      return {
        response: `Infelizmente, ainda não realizamos entregas para o CEP ${cepMatch[0]}. Vou transferir para nosso time verificar opções de envio para sua região. 🤝`,
        newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
        shouldTransfer: true,
      };
    }

    context.deliveryRegion = region;

    let currentOrderValue = 0;
    if (context.quoteId) {
      const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
      if (quoteData) {
        currentOrderValue = quoteData.finalPrice + (quoteData.upsellTotal || 0);
      }
    }

    if (currentOrderValue >= (config.freeShippingThreshold || 400)) {
      context.deliveryFee = 0;
      context.isFreeShipping = true;

      if (context.quoteId) {
        const orderTotal = currentOrderValue;
        await prisma.quote.update({
          where: { id: context.quoteId },
          data: {
            deliveryMethod: 'shipping',
            deliveryAddress: message,
            deliveryCep: cepMatch[0],
            deliveryRegion: region,
            deliveryFee: 0,
            isFreeShipping: true,
            orderTotal: orderTotal,
          },
        });
      }

      const response = this.resolveTemplate(config.freeShippingMessage, {
        nome_cliente: customerName,
        valor_pedido: currentOrderValue.toFixed(2),
        valor_frete: fee.toFixed(2),
      });

      return {
        response: response + '\n\n' + this.resolveTemplate(config.deliveryAskMessage, {}).replace(/Como deseja.*$/s, 'Vamos ao pagamento?'),
        newState: COMMERCIAL_STATES.PAYMENT_OPTIONS,
        shouldTransfer: false,
      };
    }

    context.deliveryFee = fee;
    context.isFreeShipping = false;

    const valorTotal = (currentOrderValue + fee).toFixed(2);

    const response = this.resolveTemplate(config.deliveryFeeMessage, {
      nome_cliente: customerName,
      regiao: region,
      valor_frete: fee.toFixed(2),
      valor_produtos: currentOrderValue.toFixed(2),
      valor_total: valorTotal,
    });

    return {
      response,
      newState: COMMERCIAL_STATES.DELIVERY_FEE_CONFIRM,
      shouldTransfer: false,
    };
  }

  private async handleDeliveryFeeConfirm(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const intent = await this.classifyAcceptReject(message, tenant);

    if (intent === 'accept') {
      let orderTotal = 0;
      if (context.quoteId) {
        const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
        if (quoteData) {
          orderTotal = quoteData.finalPrice + (quoteData.upsellTotal || 0) + (context.deliveryFee || 0);
          await prisma.quote.update({
            where: { id: context.quoteId },
            data: {
              deliveryMethod: 'shipping',
              deliveryAddress: context.deliveryAddress || '',
              deliveryCep: context.deliveryCep || '',
              deliveryRegion: context.deliveryRegion || '',
              deliveryFee: context.deliveryFee || 0,
              isFreeShipping: false,
              orderTotal: orderTotal,
            },
          });
        }
      }

      context.orderTotal = orderTotal;
      const paymentOpts = this.buildPaymentOptionsMessage(config, customerName, orderTotal);

      return {
        response: `Ótimo! Entrega confirmada! ✅\n\n${paymentOpts}`,
        newState: COMMERCIAL_STATES.PAYMENT_PENDING,
        shouldTransfer: false,
      };
    }

    if (intent === 'reject') {
      const pickupResponse = this.resolveTemplate(config.pickupMessage, {
        nome_cliente: customerName,
        endereco_retirada: config.pickupAddress || '',
        horario_funcionamento: config.pickupHours || '',
      });

      if (config.pickupAddress) {
        context.deliveryMethod = 'pickup';
        context.deliveryFee = 0;

        let orderTotal = 0;
        if (context.quoteId) {
          const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
          if (quoteData) {
            orderTotal = quoteData.finalPrice + (quoteData.upsellTotal || 0);
            await prisma.quote.update({
              where: { id: context.quoteId },
              data: {
                deliveryMethod: 'pickup',
                deliveryFee: 0,
                orderTotal: orderTotal,
              },
            });
          }
        }

        context.orderTotal = orderTotal;
        const paymentOpts = this.buildPaymentOptionsMessage(config, customerName, orderTotal);

        return {
          response: `Sem problemas! Que tal retirar na loja?\n\n${pickupResponse}\n\n${paymentOpts}`,
          newState: COMMERCIAL_STATES.PAYMENT_PENDING,
          shouldTransfer: false,
        };
      }

      return {
        response: this.resolveTemplate(config.competitorHandoffMessage, { nome_cliente: customerName }),
        newState: COMMERCIAL_STATES.COMPETITOR_HANDOFF,
        shouldTransfer: true,
      };
    }

    return {
      response: 'Deseja confirmar a entrega? Responda com *sim* para confirmar ou *não* para ver outras opções.',
      newState: COMMERCIAL_STATES.DELIVERY_FEE_CONFIRM,
      shouldTransfer: false,
    };
  }

  private async handlePaymentOptions(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    let orderTotal = 0;
    if (context.quoteId) {
      const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
      if (quoteData) {
        orderTotal = quoteData.finalPrice + (quoteData.upsellTotal || 0) + (quoteData.deliveryFee || 0);
        await prisma.quote.update({
          where: { id: context.quoteId },
          data: { orderTotal },
        });
      }
    }

    context.orderTotal = orderTotal;

    const response = this.buildPaymentOptionsMessage(config, customerName, orderTotal);

    return {
      response,
      newState: COMMERCIAL_STATES.PAYMENT_PENDING,
      shouldTransfer: false,
    };
  }

  private async handlePaymentPending(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const methods = (config.paymentMethods || 'pix,cartao,boleto').split(',').map((m: string) => m.trim());
    const selectedMethod = this.parsePaymentMethod(message, methods);

    if (!selectedMethod) {
      const hasReceipt = message.toLowerCase().includes('comprovante') ||
        message.toLowerCase().includes('paguei') ||
        message.toLowerCase().includes('transferi') ||
        message.toLowerCase().includes('pago') ||
        message.toLowerCase().includes('enviado');

      if (hasReceipt && context.paymentMethod) {
        let orderTotal = context.orderTotal || 0;
        if (context.quoteId) {
          const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
          if (quoteData) {
            orderTotal = quoteData.orderTotal || orderTotal;
          }
        }

        if (context.quoteId) {
          await prisma.quote.update({
            where: { id: context.quoteId },
            data: {
              orderStatus: 'confirmed',
              paymentStatus: 'received',
            },
          });
        }

        const deliveryMethodLabel = context.deliveryMethod === 'pickup' ? 'Retirada na loja' : 'Envio';
        const resumoPedido = this.buildOrderSummary(context);

        const response = this.resolveTemplate(config.orderConfirmMessage, {
          nome_cliente: customerName,
          resumo_pedido: resumoPedido,
          valor_total: orderTotal.toFixed(2),
          forma_pagamento: context.paymentMethod || '',
          forma_entrega: deliveryMethodLabel,
        });

        this.syncToFCAsync(tenantId, context.quoteId, config);

        return {
          response,
          newState: COMMERCIAL_STATES.ORDER_CONFIRMED,
          shouldTransfer: true,
          quoteId: context.quoteId,
        };
      }

      return {
        response: 'Não entendi a forma de pagamento. Por favor, escolha uma das opções disponíveis (1, 2 ou 3).',
        newState: COMMERCIAL_STATES.PAYMENT_PENDING,
        shouldTransfer: false,
      };
    }

    context.paymentMethod = selectedMethod;

    let orderTotal = context.orderTotal || 0;
    if (context.quoteId) {
      const quoteData = await prisma.quote.findUnique({ where: { id: context.quoteId } });
      if (quoteData) {
        orderTotal = quoteData.orderTotal || orderTotal;
      }
      await prisma.quote.update({
        where: { id: context.quoteId },
        data: {
          paymentMethod: selectedMethod,
          paymentStatus: 'awaiting',
          orderTotal: orderTotal,
        },
      });
    }

    const gateway = this.getGateway(config);

    if (gateway) {
      return this.createGatewayPayment(tenantId, contactId, selectedMethod, orderTotal, config, context, customerName, gateway);
    }

    if (selectedMethod === 'pix') {
      const response = this.resolveTemplate(config.pixConfirmMessage, {
        nome_cliente: customerName,
        tipo_chave: config.pixKeyType || 'cpf',
        chave_pix: config.pixKey || '',
        valor_total: orderTotal.toFixed(2),
      });

      return {
        response,
        newState: COMMERCIAL_STATES.PAYMENT_PENDING,
        shouldTransfer: false,
      };
    }

    const deliveryMethodLabel = context.deliveryMethod === 'pickup' ? 'Retirada na loja' : 'Envio';
    const resumoPedido = this.buildOrderSummary(context);

    if (context.quoteId) {
      await prisma.quote.update({
        where: { id: context.quoteId },
        data: {
          orderStatus: 'confirmed',
          paymentStatus: 'received',
        },
      });
    }

    const response = this.resolveTemplate(config.orderConfirmMessage, {
      nome_cliente: customerName,
      resumo_pedido: resumoPedido,
      valor_total: orderTotal.toFixed(2),
      forma_pagamento: selectedMethod === 'cartao' ? 'Cartão' : selectedMethod === 'boleto' ? 'Boleto' : selectedMethod,
      forma_entrega: deliveryMethodLabel,
    });

    this.syncToFCAsync(tenantId, context.quoteId, config);

    return {
      response,
      newState: COMMERCIAL_STATES.ORDER_CONFIRMED,
      shouldTransfer: true,
      quoteId: context.quoteId,
    };
  }

  private getGateway(config: any) {
    if (config.paymentGatewayProvider && config.paymentGatewayProvider !== 'manual' && config.paymentGatewayApiKey) {
      return getPaymentGatewayProvider(
        config.paymentGatewayProvider,
        decryptIfNeeded(config.paymentGatewayApiKey) || '',
        config.paymentGatewaySandbox ?? true,
      );
    }
    return null;
  }

  private async createGatewayPayment(
    tenantId: string,
    contactId: string,
    method: string,
    orderTotal: number,
    config: any,
    context: CommercialContext,
    customerName: string,
    gateway: any,
  ): Promise<CommercialFlowResult> {
    const billingTypeMap: Record<string, 'PIX' | 'BOLETO' | 'CREDIT_CARD'> = {
      pix: 'PIX',
      cartao: 'CREDIT_CARD',
      boleto: 'BOLETO',
    };

    const billingType = billingTypeMap[method] || 'PIX';

    const contact = await prisma.contact.findUnique({
      where: { id: contactId },
      select: { name: true, pushName: true, remoteJid: true },
    });

    const appDomain = process.env.REPLIT_DOMAINS || process.env.REPLIT_DEV_DOMAIN || '';
    const notificationUrl = appDomain ? `https://${appDomain}/webhook/payment/${tenantId}` : undefined;

    const result = await gateway.createPayment({
      amount: orderTotal,
      description: `Pedido - ${context.formulaName || 'Fórmula'}`,
      customerName: contact?.pushName || contact?.name || customerName,
      customerPhone: contact?.remoteJid?.replace('@s.whatsapp.net', '') || '',
      billingType,
      externalReference: context.quoteId || '',
      notificationUrl,
    });

    if (!result.success) {
      flowLogger.error({ error: result.error, method }, 'Gateway payment creation failed, falling back to manual');

      if (method === 'pix') {
        const response = this.resolveTemplate(config.pixConfirmMessage, {
          nome_cliente: customerName,
          tipo_chave: config.pixKeyType || 'cpf',
          chave_pix: config.pixKey || '',
          valor_total: orderTotal.toFixed(2),
        });
        return { response, newState: COMMERCIAL_STATES.PAYMENT_PENDING, shouldTransfer: false };
      }
      return {
        response: 'Houve uma dificuldade ao gerar o pagamento automático. Vou transferir para um atendente ajudar.',
        newState: COMMERCIAL_STATES.COMMERCIAL_HANDOFF,
        shouldTransfer: true,
      };
    }

    if (context.quoteId) {
      await prisma.quote.update({
        where: { id: context.quoteId },
        data: {
          externalPaymentId: result.externalPaymentId,
          paymentLink: result.paymentLink || '',
          pixPayload: result.pixCopyPaste || '',
          gatewayProvider: gateway.name,
          gatewayRawResponse: JSON.stringify(result.rawResponse || {}),
          paymentLinkSentAt: new Date(),
          paymentStatus: 'awaiting',
        },
      });
    }

    let responseMsg = '';

    if (method === 'pix' && result.pixCopyPaste) {
      responseMsg = `Aqui está o PIX para pagamento:\n\n💲 *PIX Copia e Cola:*\n\`${result.pixCopyPaste}\`\n\n💰 *Valor:* R$ ${orderTotal.toFixed(2)}\n\nApós o pagamento, a confirmação será automática! Caso precise, envie o comprovante aqui. ✅`;
    } else if (method === 'boleto' && result.boletoUrl) {
      responseMsg = `Aqui está o boleto para pagamento:\n\n📄 *Link do Boleto:* ${result.boletoUrl}\n\n📊 *Código de Barras:* ${result.boletoBarcode || ''}\n\n💰 *Valor:* R$ ${orderTotal.toFixed(2)}\n\nA confirmação do pagamento será automática! ✅`;
    } else if (result.paymentLink) {
      responseMsg = `Aqui está o link para pagamento:\n\n🔗 ${result.paymentLink}\n\n💰 *Valor:* R$ ${orderTotal.toFixed(2)}\n\nA confirmação será automática após o pagamento! ✅`;
    } else {
      responseMsg = `Pagamento gerado com sucesso! Valor: R$ ${orderTotal.toFixed(2)}. A confirmação será automática. ✅`;
    }

    try {
      await followupScheduler.scheduleFollowups({
        tenantId,
        contactId,
        quoteId: context.quoteId || '',
        customerName,
        orderTotal,
      });
    } catch (err: any) {
      flowLogger.warn({ error: err.message }, 'Failed to schedule follow-ups');
    }

    return {
      response: responseMsg,
      newState: COMMERCIAL_STATES.PAYMENT_LINK_SENT,
      shouldTransfer: false,
      quoteId: context.quoteId,
    };
  }

  private async handlePaymentLinkSent(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const hasReceipt = message.toLowerCase().includes('comprovante') ||
      message.toLowerCase().includes('paguei') ||
      message.toLowerCase().includes('transferi') ||
      message.toLowerCase().includes('pago') ||
      message.toLowerCase().includes('enviado');

    if (hasReceipt) {
      if (context.quoteId) {
        const quote = await prisma.quote.findUnique({ where: { id: context.quoteId } });
        if (quote?.externalPaymentId) {
          const gateway = this.getGateway(config);
          if (gateway) {
            try {
              const status = await gateway.getPaymentStatus(quote.externalPaymentId);
              if (status.status === 'confirmed' || status.status === 'received') {
                return this.confirmPayment(tenantId, contactId, context, config, customerName);
              }
            } catch {}
          }
        }

        await prisma.quote.update({
          where: { id: context.quoteId },
          data: { paymentStatus: 'manual_review' },
        });
      }

      return {
        response: 'Obrigado por enviar o comprovante! Estou verificando o pagamento. Em instantes você receberá a confirmação. 😊',
        newState: COMMERCIAL_STATES.PAYMENT_LINK_SENT,
        shouldTransfer: false,
      };
    }

    const intent = await this.classifyAcceptReject(message, tenant);

    if (intent === 'reject') {
      if (context.quoteId) {
        await prisma.quote.update({
          where: { id: context.quoteId },
          data: { paymentStatus: 'cancelled', orderStatus: 'cancelled' },
        });
        await followupScheduler.cancelFollowups(context.quoteId);
      }
      return {
        response: `Sem problemas, ${customerName}! Se mudar de ideia, estamos aqui. Até mais! 😊`,
        newState: 'IDLE',
        shouldTransfer: false,
      };
    }

    return {
      response: 'Estou aguardando a confirmação do pagamento. Caso já tenha pago, envie o comprovante ou aguarde a confirmação automática. 😊',
      newState: COMMERCIAL_STATES.PAYMENT_LINK_SENT,
      shouldTransfer: false,
    };
  }

  private async handlePaymentFollowup(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const intent = await this.classifyFollowupResponse(message, tenant);

    if (intent === 'still_interested') {
      // Reengajamento: reenviar link/PIX da cotação
      if (context.quoteId) {
        try {
          const quote = await prisma.quote.findUnique({
            where: { id: context.quoteId },
            select: { paymentLink: true, pixPayload: true, orderTotal: true, gatewayProvider: true },
          });
          if (quote) {
            const total = (quote.orderTotal || context.orderTotal || 0).toFixed(2);
            let reengageMsg = '';
            if (quote.pixPayload) {
              reengageMsg = `Ótimo, ${customerName}! Aqui está o PIX novamente:\n\n💲 *PIX Copia e Cola:*\n\`${quote.pixPayload}\`\n\n💰 *Valor:* R$ ${total}\n\nApós o pagamento, a confirmação é automática! ✅`;
            } else if (quote.paymentLink) {
              reengageMsg = `Ótimo, ${customerName}! Aqui está o link de pagamento novamente:\n\n🔗 ${quote.paymentLink}\n\n💰 *Valor:* R$ ${total}\n\nA confirmação é automática após o pagamento! ✅`;
            } else {
              reengageMsg = `Ótimo, ${customerName}! Estamos aguardando o pagamento de *R$ ${total}*. Qualquer dúvida, é só perguntar! 😊`;
            }
            await followupScheduler.cancelFollowups(context.quoteId);
            return {
              response: reengageMsg,
              newState: COMMERCIAL_STATES.PAYMENT_LINK_SENT,
              shouldTransfer: false,
            };
          }
        } catch (e: any) {
          flowLogger.warn({ error: e.message }, 'Reengagement quote lookup failed');
        }
      }
      return {
        response: `Ótimo, ${customerName}! Vou confirmar os dados do pagamento. Um momento... 😊`,
        newState: COMMERCIAL_STATES.PAYMENT_LINK_SENT,
        shouldTransfer: false,
      };
    }

    if (intent === 'change_order') {
      if (context.quoteId) {
        await followupScheduler.cancelFollowups(context.quoteId);
      }
      return {
        response: 'Sem problemas! O que gostaria de alterar no pedido? Posso ajustar quantidades, itens ou forma de entrega.',
        newState: COMMERCIAL_STATES.QUOTE_FOLLOWUP,
        shouldTransfer: false,
      };
    }

    if (intent === 'cancel') {
      if (context.quoteId) {
        await prisma.quote.update({
          where: { id: context.quoteId },
          data: { paymentStatus: 'cancelled', orderStatus: 'cancelled' },
        });
        await followupScheduler.cancelFollowups(context.quoteId);
      }
      return {
        response: `Tudo bem, ${customerName}! Cancelamos o pedido. Se precisar no futuro, estamos aqui! 😊`,
        newState: 'IDLE',
        shouldTransfer: false,
      };
    }

    // intent === 'unclear' → perguntar diretamente
    const pendingTotal = context.orderTotal ? ` de *R$ ${context.orderTotal.toFixed(2)}*` : '';
    return {
      response: `${customerName}, ainda tem interesse em finalizar o pedido${pendingTotal}? Posso reenviar o link de pagamento ou ajustar algo. 😊`,
      newState: COMMERCIAL_STATES.PAYMENT_FOLLOWUP,
      shouldTransfer: false,
    };
  }

  async confirmPayment(
    tenantId: string,
    contactId: string,
    context: CommercialContext,
    config: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    if (context.quoteId) {
      await prisma.quote.update({
        where: { id: context.quoteId },
        data: {
          paymentStatus: 'received',
          paymentConfirmedAt: new Date(),
          orderStatus: 'confirmed',
        },
      });

      await followupScheduler.cancelFollowups(context.quoteId);
    }

    try {
      await postSaleService.processPostSale(tenantId, contactId, context.quoteId || '');
    } catch (err: any) {
      flowLogger.warn({ error: err.message }, 'Post-sale processing failed');
    }

    const deliveryMethodLabel = context.deliveryMethod === 'pickup' ? 'Retirada na loja' : 'Envio';
    const resumoPedido = this.buildOrderSummary(context);
    const orderTotal = context.orderTotal || 0;

    const response = this.resolveTemplate(config.orderConfirmMessage, {
      nome_cliente: customerName,
      resumo_pedido: resumoPedido,
      valor_total: orderTotal.toFixed(2),
      forma_pagamento: context.paymentMethod || '',
      forma_entrega: deliveryMethodLabel,
    });

    this.syncToFCAsync(tenantId, context.quoteId, config);

    return {
      response,
      newState: COMMERCIAL_STATES.ORDER_CONFIRMED,
      shouldTransfer: true,
      quoteId: context.quoteId,
    };
  }

  buildDeliveryConfirmMessage(context: CommercialContext, config: any, customerName: string): string {
    const address = context.deliveryAddress || '';
    const cep = context.deliveryCep || '';
    const fee = context.deliveryFee || 0;
    const orderTotal = context.orderTotal || 0;

    const template = config.deliveryConfirmAfterPaymentMessage ||
      '✅ Pagamento confirmado, {{nome_cliente}}! 🎉\n\n' +
      'Antes de enviarmos para produção, por favor confirme o endereço de entrega:\n\n' +
      '📍 *Endereço:* {{endereco}}\n' +
      '📮 *CEP:* {{cep}}\n' +
      (fee > 0 ? '🚚 *Frete:* R$ {{valor_frete}}\n' : '🎉 *Frete Grátis!*\n') +
      '💰 *Total:* R$ {{valor_total}}\n\n' +
      'O endereço está correto? Responda *sim* para confirmar ou envie o endereço atualizado.';

    return this.resolveTemplate(template, {
      nome_cliente: customerName,
      endereco: address,
      cep: cep,
      valor_frete: fee.toFixed(2),
      valor_total: orderTotal.toFixed(2),
    });
  }

  private async handleConfirmingDeliveryAddress(
    tenantId: string,
    contactId: string,
    message: string,
    config: any,
    context: CommercialContext,
    tenant: any,
    customerName: string,
  ): Promise<CommercialFlowResult> {
    const lower = message.toLowerCase().trim();

    const confirmsAddress = /^(sim|s|ok|isso|correto|certo|confirmo|confirmar|tá certo|ta certo|pode ser|positivo|isso mesmo|tudo certo|tá ok|ta ok|perfeito|exato)$/i.test(lower)
      || lower.includes('endereço está correto')
      || lower.includes('endereco esta correto')
      || lower.includes('confirmo')
      || lower.includes('tá certo')
      || lower.includes('pode enviar');

    if (confirmsAddress) {
      if (context.quoteId && (!context.orderTotal || context.orderTotal === 0)) {
        const quote = await prisma.quote.findUnique({
          where: { id: context.quoteId },
          select: { orderTotal: true, deliveryFee: true, paymentMethod: true, deliveryAddress: true, deliveryCep: true },
        });
        if (quote) {
          if (quote.orderTotal) context.orderTotal = quote.orderTotal;
          if (quote.deliveryFee) context.deliveryFee = quote.deliveryFee;
          if (quote.paymentMethod) context.paymentMethod = quote.paymentMethod;
          if (quote.deliveryAddress && !context.deliveryAddress) context.deliveryAddress = quote.deliveryAddress;
          if (quote.deliveryCep && !context.deliveryCep) context.deliveryCep = quote.deliveryCep;
        }
      }

      this.syncToFCAsync(tenantId, context.quoteId, config);

      const resumoPedido = this.buildOrderSummary(context);
      const deliveryMethodLabel = 'Envio';

      const thankYouTemplate = config.orderConfirmAfterDeliveryMessage ||
        '🎉 Perfeito, {{nome_cliente}}! Endereço confirmado!\n\n' +
        'Seu pedido já foi enviado para produção. 🏭\n\n' +
        '📋 *Resumo:*\n{{resumo_pedido}}\n\n' +
        '💰 *Total:* R$ {{valor_total}}\n' +
        '💳 *Pagamento:* {{forma_pagamento}}\n' +
        '📦 *Entrega:* {{endereco}}\n\n' +
        'Você será notificado quando o pedido estiver a caminho! Obrigado pela preferência! 💚';

      const response = this.resolveTemplate(thankYouTemplate, {
        nome_cliente: customerName,
        resumo_pedido: resumoPedido,
        valor_total: (context.orderTotal || 0).toFixed(2),
        forma_pagamento: context.paymentMethod || 'PIX',
        forma_entrega: deliveryMethodLabel,
        endereco: context.deliveryAddress || '',
      });

      try {
        await postSaleService.processPostSale(tenantId, contactId, context.quoteId || '');
      } catch (err: any) {
        flowLogger.warn({ error: err.message }, 'Post-sale processing failed after delivery confirm');
      }

      return {
        response,
        newState: COMMERCIAL_STATES.ORDER_CONFIRMED,
        shouldTransfer: true,
        quoteId: context.quoteId,
      };
    }

    const hasCep = /\d{5}-?\d{3}/.test(message);
    if (hasCep || message.length > 15) {
      context.deliveryAddress = message;
      const cepMatch = message.match(/\d{5}-?\d{3}/);
      if (cepMatch) {
        context.deliveryCep = cepMatch[0];
      }

      if (context.quoteId) {
        await prisma.quote.update({
          where: { id: context.quoteId },
          data: {
            deliveryAddress: message,
            ...(cepMatch ? { deliveryCep: cepMatch[0] } : {}),
          },
        });
      }

      const confirmMsg = `Endereço atualizado para:\n\n📍 *${message}*\n\nEstá correto? Responda *sim* para confirmar e enviar para produção.`;
      return {
        response: confirmMsg,
        newState: COMMERCIAL_STATES.CONFIRMING_DELIVERY_ADDRESS,
        shouldTransfer: false,
      };
    }

    return {
      response: 'Por favor, confirme com *sim* se o endereço está correto, ou envie o endereço completo atualizado.',
      newState: COMMERCIAL_STATES.CONFIRMING_DELIVERY_ADDRESS,
      shouldTransfer: false,
    };
  }

  private syncToFCAsync(tenantId: string, quoteId: string | undefined, config: any): void {
    if (!config?.fcApiEnabled || !quoteId) return;
    fcertaApiService.syncOrderToFC(tenantId, quoteId)
      .then(r => flowLogger.info({ quoteId, fcOrderId: r.fcOrderId, success: r.success }, 'FC auto-sync result'))
      .catch(e => flowLogger.error({ quoteId, error: e.message }, 'FC auto-sync failed'));
  }

  private buildOrderSummary(context: CommercialContext): string {
    const parts: string[] = [];

    if (context.compounds && context.compounds.length > 0) {
      const formulaItems = context.compounds.map(c => `• ${c.name} ${c.concentration} — ${c.quantity} ${c.unit}`).join('\n');
      parts.push(`📋 Fórmula:\n${formulaItems}`);
    }

    if (context.upsellItems && context.upsellItems.length > 0) {
      const upsellItemsStr = context.upsellItems.map(i => `• ${i.name} — R$ ${i.price.toFixed(2)}`).join('\n');
      parts.push(`🛒 Itens adicionais:\n${upsellItemsStr}`);
    }

    if (context.deliveryMethod === 'shipping' && context.deliveryAddress) {
      parts.push(`📦 Entrega: ${context.deliveryAddress}`);
      if (context.deliveryFee && context.deliveryFee > 0) {
        parts.push(`🚚 Frete: R$ ${context.deliveryFee.toFixed(2)}`);
      } else if (context.isFreeShipping) {
        parts.push('🎉 Frete Grátis!');
      }
    } else if (context.deliveryMethod === 'pickup') {
      parts.push('🏪 Retirada na loja');
    }

    return parts.join('\n');
  }

  private parseSelectedUpsellItems(
    message: string,
    availableItems: { name: string; price: number; description: string }[],
  ): { name: string; price: number; description: string }[] {
    if (availableItems.length === 0) return [];

    const msgLower = message.toLowerCase();

    if (msgLower.includes('todos') || msgLower.includes('tudo') || msgLower.includes('all')) {
      return availableItems;
    }

    const numbers = message.match(/\d+/g);
    if (numbers) {
      const selected: { name: string; price: number; description: string }[] = [];
      for (const num of numbers) {
        const idx = parseInt(num, 10) - 1;
        if (idx >= 0 && idx < availableItems.length) {
          selected.push(availableItems[idx]);
        }
      }
      if (selected.length > 0) return selected;
    }

    for (const item of availableItems) {
      if (msgLower.includes(item.name.toLowerCase())) {
        return [item];
      }
    }

    return availableItems;
  }

  private parsePaymentMethod(message: string, methods: string[]): string | null {
    const msgLower = message.toLowerCase().trim();

    if (msgLower === '1' || msgLower.includes('pix')) {
      return methods.includes('pix') ? 'pix' : null;
    }
    if (msgLower === '2' || msgLower.includes('cartão') || msgLower.includes('cartao') || msgLower.includes('crédito') || msgLower.includes('credito') || msgLower.includes('débito') || msgLower.includes('debito')) {
      return methods.includes('cartao') ? 'cartao' : null;
    }
    if (msgLower === '3' || msgLower.includes('boleto')) {
      return methods.includes('boleto') ? 'boleto' : null;
    }

    return null;
  }

  private buildPaymentOptionsMessage(config: any, customerName: string, orderTotal: number): string {
    const methods = (config.paymentMethods || 'pix,cartao,boleto').split(',').map((m: string) => m.trim());
    const methodIcons: Record<string, string> = {
      pix: '💲',
      cartao: '💳',
      boleto: '📄',
    };

    const opcoesPagamento = methods.map((m: string, i: number) => {
      const icon = methodIcons[m] || '💰';
      const label = m === 'pix' ? 'PIX' : m === 'cartao' ? 'Cartão' : m === 'boleto' ? 'Boleto' : m;
      return `${icon} ${i + 1} - ${label}`;
    }).join('\n');

    return this.resolveTemplate(config.paymentMessage, {
      nome_cliente: customerName,
      valor_total: orderTotal.toFixed(2),
      opcoes_pagamento: opcoesPagamento,
    });
  }

  private parseCepRanges(rangeStr: string): [number, number][] {
    const ranges: [number, number][] = [];
    const parts = rangeStr.split(',').map(s => s.trim());
    for (const part of parts) {
      const match = part.match(/(\d+)\s*-\s*(\d+)/);
      if (match) {
        ranges.push([parseInt(match[1], 10), parseInt(match[2], 10)]);
      }
    }
    return ranges;
  }

  private async detectFormulaInMessage(
    message: string,
    tenant: any,
  ): Promise<{ hasFormula: boolean; formulaName?: string }> {
    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Você é um assistente farmacêutico. Analise a mensagem do cliente e determine se ele mencionou alguma fórmula ou medicamento específico.
Responda em JSON: {"hasFormula": true/false, "formulaName": "nome da fórmula ou null"}`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.1,
        maxTokens: 200,
        jsonMode: true,
      });

      let parsed: any;
      try {
        const cleaned = result.content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
        parsed = JSON.parse(cleaned);
      } catch {
        const jsonMatch = result.content.match(/\{[\s\S]*?\}/);
        parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : {};
      }
      return {
        hasFormula: parsed.hasFormula === true,
        formulaName: parsed.formulaName || undefined,
      };
    } catch {
      return { hasFormula: false };
    }
  }

  private safeParseLLMJson(content: string, field: string = 'intent'): string {
    try {
      const cleaned = content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
      const parsed = JSON.parse(cleaned);
      return parsed[field] || 'unclear';
    } catch {
      const jsonMatch = content.match(/\{[\s\S]*?\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          return parsed[field] || 'unclear';
        } catch { /* fall through */ }
      }
      return 'unclear';
    }
  }

  private async classifyFormulaResponse(
    message: string,
    tenant: any,
  ): Promise<string> {
    const lower = message.toLowerCase().trim();

    if (/\b(sim|tenho|vou mandar|vou enviar|já mando|ja mando|mando agora)\b/i.test(lower)) return 'has_photo';
    if (/\b(não tenho|nao tenho|sem receita|não tenho receita|perdi|esqueci)\b/i.test(lower)) return 'no_formula';

    if (this.looksLikeFormula(message)) return 'has_formula_text';

    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Classifique a resposta do cliente sobre ter ou não uma fórmula/receita farmacêutica.
Responda APENAS em JSON: {"intent": "has_formula_text" | "has_photo" | "no_formula" | "wants_human" | "unclear"}
- has_formula_text: o cliente digitou compostos/ingredientes farmacêuticos na mensagem (nomes de substâncias com concentrações)
- has_photo: o cliente diz que tem ou vai enviar foto/imagem da receita
- no_formula: o cliente não tem a fórmula ou receita
- wants_human: o cliente quer falar com um atendente humano
- unclear: não ficou claro a intenção`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.1,
        maxTokens: 100,
        jsonMode: true,
      });

      return this.safeParseLLMJson(result.content);
    } catch {
      return 'unclear';
    }
  }

  private async classifyQuoteResponse(
    message: string,
    tenant: any,
  ): Promise<string> {
    const lower = message.toLowerCase().trim().replace(/[!.,?]/g, '');

    const acceptKeywords = ['sim', 'quero', 'pode fazer', 'fechado', 'confirmo', 'ta bom', 'tá bom', 'gostei', 'vamos', 'bora', 'aceito', 'pode ser', 'manda', 'quero sim', 'isso', 'claro', 'com certeza', 'ok', 'tudo bem', 'beleza', 'perfeito'];
    if (acceptKeywords.some(k => lower === k || lower.startsWith(k + ' '))) return 'accept';

    const rejectKeywords = ['não', 'nao', 'não quero', 'nao quero', 'desisto', 'cancela', 'cancelar', 'deixa pra la', 'deixa quieto', 'obrigado mas não', 'não preciso', 'dispenso'];
    if (rejectKeywords.some(k => lower === k || lower.startsWith(k + ' ') || lower === k.replace(/ /g, ''))) return 'reject';

    const negotiateKeywords = ['caro', 'tá caro', 'ta caro', 'desconto', 'muito alto', 'abaixar', 'reduzir', 'mais barato'];
    if (negotiateKeywords.some(k => lower.includes(k))) return 'negotiate';

    const paymentKeywords = ['pix', 'boleto', 'cartão', 'cartao', 'como pago', 'pagamento', 'transferência', 'transferencia', 'pagar'];
    if (paymentKeywords.some(k => lower.includes(k))) return 'ask_payment';

    const deliveryKeywords = ['entrega', 'frete', 'prazo', 'quanto tempo', 'retirada', 'buscar', 'envio', 'enviar', 'correio'];
    if (deliveryKeywords.some(k => lower.includes(k))) return 'ask_delivery';

    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Classifique a resposta do cliente ao orçamento apresentado.
Responda APENAS em JSON: {"intent": "accept" | "ask_payment" | "ask_delivery" | "reject" | "negotiate" | "question" | "new_order" | "unclear"}

- accept: cliente aceita/confirma o pedido
- ask_payment: pergunta sobre forma de pagamento
- ask_delivery: pergunta sobre entrega/prazo/retirada
- reject: recusa explicitamente o pedido
- negotiate: quer negociar preço ou desconto
- question: tem dúvida sobre a fórmula ou produto
- new_order: quer fazer outro orçamento ou enviar outra receita
- unclear: não deu pra entender a intenção`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.1,
        maxTokens: 100,
        jsonMode: true,
      });

      const cleaned = result.content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
      const parsed = JSON.parse(cleaned);
      return parsed.intent || 'unclear';
    } catch {
      return 'unclear';
    }
  }

  private async classifyRefusalReason(
    message: string,
    tenant: any,
  ): Promise<string> {
    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Classifique o motivo da recusa do cliente ao orçamento.
Responda em JSON: {"reason": "competitor" | "too_expensive" | "not_now" | "other"}
- competitor: mencionou concorrente, outra farmácia, achou mais barato em outro lugar
- too_expensive: achou caro, preço alto, fora do orçamento
- not_now: não quer agora, vai pensar, depois
- other: outro motivo ou não ficou claro`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.1,
        maxTokens: 100,
        jsonMode: true,
      });

      return this.safeParseLLMJson(result.content, 'reason') || 'other';
    } catch {
      return 'other';
    }
  }

  private async classifyDiscountResponse(
    message: string,
    tenant: any,
  ): Promise<string> {
    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Classifique a resposta do cliente à oferta de desconto.
Responda em JSON: {"intent": "accept" | "reject" | "negotiate_more" | "unclear"}
- accept: cliente aceita o desconto (sim, quero, fechado, vamos lá, etc)
- reject: cliente recusa (não, obrigado, não quero, etc)
- negotiate_more: cliente quer mais desconto (quero mais, ainda caro, mais barato, etc)
- unclear: não ficou claro`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.1,
        maxTokens: 100,
        jsonMode: true,
      });

      return this.safeParseLLMJson(result.content);
    } catch {
      return 'unclear';
    }
  }

  private async classifyUpsellResponse(
    message: string,
    tenant: any,
  ): Promise<string> {
    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Classifique a resposta do cliente à sugestão de produtos adicionais (upsell).
Responda em JSON: {"intent": "accept" | "reject" | "unclear"}
- accept: cliente quer adicionar itens (sim, quero, adiciona, pode colocar, etc)
- reject: cliente recusa (não, só isso, não preciso, etc)
- unclear: não ficou claro`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.1,
        maxTokens: 100,
        jsonMode: true,
      });

      return this.safeParseLLMJson(result.content) || 'reject';
    } catch {
      return 'reject';
    }
  }

  private async classifyDeliveryMethod(
    message: string,
    tenant: any,
  ): Promise<string> {
    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Classifique a escolha do cliente sobre o método de entrega.
Responda em JSON: {"method": "shipping" | "pickup" | "unclear"}
- shipping: cliente quer receber em casa/envio/entrega/correio/motoboy (ou escolheu opção 1)
- pickup: cliente quer retirar na loja/buscar/pegar (ou escolheu opção 2)
- unclear: não ficou claro`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.1,
        maxTokens: 100,
        jsonMode: true,
      });

      return this.safeParseLLMJson(result.content, 'method') || 'unclear';
    } catch {
      return 'unclear';
    }
  }

  private async classifyAcceptReject(
    message: string,
    tenant: any,
  ): Promise<string> {
    const lower = message.toLowerCase().trim();
    const acceptKeywords = /^(sim|s|ok|isso|confirmo|confirmar|aceito|aceitar|quero|pode ser|beleza|blz|bora|vamos|tá|ta|perfeito|certo|correto|fechado|fechar|manda|pode|tá bom|ta bom|sim confirmo|tudo bem|tudo certo|combinado)$/i;
    if (acceptKeywords.test(lower)) return 'accept';
    if (/\b(sim|confirmo|aceito|quero|pode ser|beleza|ok|fechado)\b/i.test(lower) && lower.length < 30) return 'accept';

    const rejectKeywords = /^(não|nao|n|cancelar|cancela|desisto|não quero|nao quero)$/i;
    if (rejectKeywords.test(lower)) return 'reject';

    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Classifique se o cliente aceita ou rejeita.
Responda em JSON: {"intent": "accept" | "reject" | "unclear"}
- accept: sim, quero, confirmo, pode ser, ok, beleza
- reject: não, cancelar, não quero
- unclear: não ficou claro`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.1,
        maxTokens: 100,
        jsonMode: true,
      });

      return this.safeParseLLMJson(result.content);
    } catch {
      return 'unclear';
    }
  }

  private async classifyFollowupResponse(
    message: string,
    tenant: any,
  ): Promise<string> {
    try {
      const provider = this.getTenantLLMProvider(tenant);
      const result = await provider.complete({
        messages: [
          {
            role: 'system',
            content: `Classifique a resposta do cliente ao follow-up de pagamento pendente.
Responda em JSON: {"intent": "still_interested" | "change_order" | "cancel" | "unclear"}
- still_interested: cliente ainda quer pagar, vai pagar, esqueceu, já pagou, vou pagar agora
- change_order: cliente quer alterar o pedido, mudar algo, trocar item, mudar entrega
- cancel: cliente quer cancelar, desistir, não quer mais
- unclear: não ficou claro`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.1,
        maxTokens: 100,
        jsonMode: true,
      });

      return this.safeParseLLMJson(result.content);
    } catch {
      return 'unclear';
    }
  }

  private extractTotalWeight(compounds: CompoundInfo[]): number {
    const qspCompound = compounds.find(c =>
      /q\.?s\.?p\.?/i.test(c.concentration || '') || /q\.?s\.?p\.?/i.test(c.notes || '')
    );
    if (qspCompound) {
      const qty = parseFloat(String(qspCompound.quantity));
      if (qty > 0) return qty;
    }

    const validUnits = ['g', 'ml', 'gramas', 'mililitros', 'mg', 'kg'];
    let maxQty = 0;
    for (const c of compounds) {
      const qty = parseFloat(String(c.quantity));
      const unit = (c.unit || '').toLowerCase();
      if (qty > 0 && validUnits.includes(unit)) {
        let normalizedQty = qty;
        if (unit === 'mg') normalizedQty = qty / 1000;
        if (unit === 'kg') normalizedQty = qty * 1000;
        if (normalizedQty > maxQty) maxQty = normalizedQty;
      }
    }
    if (maxQty > 0) return maxQty;

    return 30;
  }

  private resolveCompoundQuantity(compound: CompoundInfo, totalWeight: number): { quantity: string; unit: string } {
    const conc = String(compound.concentration || '');
    const qty = parseFloat(String(compound.quantity));
    const unit = (compound.unit || '').toLowerCase();

    if (/q\.?s\.?p\.?/i.test(conc)) {
      return { quantity: String(totalWeight), unit: compound.unit || 'g' };
    }

    const percMatch = conc.match(/([\d.,]+)\s*%/);
    if (percMatch) {
      const percent = parseFloat(percMatch[1].replace(',', '.'));
      if (percent > 0 && percent <= 100) {
        const gramsNeeded = (percent / 100) * totalWeight;
        const decimals = gramsNeeded < 0.1 ? 4 : gramsNeeded < 1 ? 3 : 2;
        return { quantity: String(parseFloat(gramsNeeded.toFixed(decimals))), unit: 'g' };
      }
    }

    if (qty > 0) {
      return { quantity: String(qty), unit: compound.unit || 'g' };
    }

    return { quantity: '1', unit: compound.unit || 'g' };
  }

  private extractNumberOfUnits(compounds: CompoundInfo[]): number {
    for (const c of compounds) {
      const conc = (c.concentration || '').toLowerCase();
      const unit = (c.unit || '').toLowerCase();
      const qty = parseFloat(String(c.quantity));

      if (/q\.?s\.?p\.?/i.test(conc) || /q\.?s\.?p\.?/i.test(c.notes || '')) {
        if (qty > 0 && (unit === 'cap' || unit === 'caps' || unit === 'cáps' || unit === 'capsulas' || unit === 'cápsulas' || unit === 'comp' || unit === 'un')) {
          return Math.round(qty);
        }
      }
    }

    for (const c of compounds) {
      const unit = (c.unit || '').toLowerCase();
      const qty = parseFloat(String(c.quantity));
      if (unit === 'caps' || unit === 'cap' || unit === 'cáps' || unit === 'capsulas' || unit === 'cápsulas' || unit === 'comp' || unit === 'comprimidos') {
        if (qty > 0 && qty === Math.round(qty)) return Math.round(qty);
      }
    }

    const allQtys = compounds.map(c => parseFloat(String(c.quantity))).filter(q => q > 0);
    const maxQty = Math.max(...allQtys, 0);
    if (maxQty >= 10 && maxQty <= 500 && maxQty === Math.round(maxQty)) return maxQty;

    return 30;
  }

  private detectFormType(compounds: CompoundInfo[]): string {
    const allText = compounds.map(c =>
      `${c.name} ${c.concentration} ${c.unit} ${c.notes || ''}`
    ).join(' ').toLowerCase();

    if (/c[aá]psula|caps|cap\b/i.test(allText)) return 'capsule';
    if (/creme|pomada|gel\b/i.test(allText)) return 'cream';
    if (/solu[cç][aã]o|gotas|ml\b/i.test(allText)) return 'solution';
    if (/comprimido|comp\b/i.test(allText)) return 'tablet';
    if (/supositorio|sup\b/i.test(allText)) return 'suppository';

    return 'capsule';
  }

  private extractDose(compound: any): number {
    const conc = compound.concentration || compound.dose || '';
    const match = String(conc).match(/([\d.,]+)/);
    if (match) return parseFloat(match[1].replace(',', '.'));
    return 100;
  }

  private extractUnit(compound: any): string {
    const conc = compound.concentration || compound.unit || '';
    const match = String(conc).match(/[\d.,]+\s*(mg|mcg|g|ui|ml|%|blh|cap)/i);
    if (match) return match[1].toLowerCase();
    return 'mg';
  }

  private simplifyCompoundName(name: string): string {
    let simplified = name
      .replace(/\(.*?\)/g, '')
      .replace(/\b(baixo|alto|peso|molecular|estabilizad[ao]|nanosferas?|trans-?|micro|nano|puro|pa|usp)\b/gi, '')
      .replace(/q\.?s\.?p\.?/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    simplified = simplified
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return simplified || name;
  }

  private isNegativeResponse(message: string): boolean {
    const negatives = ['não', 'nao', 'n', 'nope', 'negativo', 'não tenho', 'nao tenho'];
    return negatives.some(n => message.toLowerCase().trim() === n || message.toLowerCase().startsWith(n + ' '));
  }

  private looksLikeFormula(message: string): boolean {
    const formulaPatterns = [
      /\d+\s*(mg|ml|g|%|mcg|ui|caps|cáps)/i,
      /\d+\s*(miligramas|mililitros|gramas|cápsulas|comprimidos)/i,
      /(minoxidil|finasterida|biotina|vitamina|ácido|colágeno|melatonina)/i,
    ];
    return formulaPatterns.some(p => p.test(message));
  }

  private getDefaultConfig() {
    return {
      enabled: false,
      pricingApiUrl: '',
      pricingApiKey: '',
      pricingApiMethod: 'http',
      marginPercent: 0,
      discountRules: '',
      formulaGreeting: 'Entendi que você precisa de uma fórmula! Vamos te ajudar. 😊',
      askFormulaMessage: 'Você já tem a receita ou fórmula em mãos? Pode ser uma foto ou o texto da fórmula.',
      askRecipeMessage: 'Por favor, envie a foto da receita ou digite a fórmula que precisa.',
      invalidRecipeMessage: 'Não conseguimos identificar uma receita válida. Poderia enviar outra foto mais clara ou digitar a fórmula?',
      quoteIntroMessage: 'Aqui está o orçamento para sua fórmula:',
      quoteFooterMessage: 'Este orçamento é válido por 24 horas. Deseja prosseguir com o pedido?',
      noFormulaMessage: 'Sem problemas! Você pode nos enviar a foto da receita ou descrever a fórmula por texto.',
      maxRetries: 2,
      defaultDiscountPercent: 10,
      loyaltyDiscountPercent: 10,
      loyaltyOrderThreshold: 1,
      competitorPhrases: 'outra farmácia,farmácia x,mais barato em,concorrente,achei menor preço,preço menor',
      discountOfferMessage: '{{nome_cliente}}, entendo sua preocupação! 😊 Consigo te oferecer um desconto especial de {{percentual_desconto}}%, ficando por *R$ {{valor_com_desconto}}*. Você economiza *R$ {{valor_economizado}}*! O que acha?',
      loyaltyDiscountMessage: '{{nome_cliente}}, que bom te ver de volta! 🤩 Como cliente especial, preparei um desconto de {{percentual_desconto}}% exclusivo pra você. Seu orçamento fica por apenas *R$ {{valor_com_desconto}}*!',
      competitorHandoffMessage: 'Entendo, {{nome_cliente}}! Vou te transferir para nosso time comercial que pode te ajudar com uma condição especial. Um momento! 🤝',
      quoteRefusalMessage: 'Sem problemas, {{nome_cliente}}! Posso saber o motivo? Talvez consiga te ajudar com uma condição melhor. 😊',
      upsellEnabled: true,
      upsellTemplates: '[]',
      upsellMessage: '{{nome_cliente}}, clientes que compraram {{formula_nome}} também gostaram de:\n\n{{sugestoes}}\n\nDeseja adicionar algo ao pedido? 😊',
      upsellRefusalMessage: 'Sem problemas! Vamos seguir com o seu pedido principal. 👍',
      deliveryEnabled: true,
      deliveryAskMessage: 'Como deseja receber seu pedido?\n\n📦 *1 - Envio* (Correio ou Motoboy)\n🏪 *2 - Retirada* na loja',
      deliveryAddressMessage: 'Ótimo! Por favor, envie o endereço completo para entrega (rua, número, bairro, cidade, CEP).',
      deliveryFeeCuritiba: 15,
      deliveryFeeMetro: 20,
      freeShippingThreshold: 400,
      freeShippingMessage: '🎉 Boa notícia, {{nome_cliente}}! Seu pedido de *R$ {{valor_pedido}}* tem *FRETE GRÁTIS*! Você economizou R$ {{valor_frete}} na entrega!',
      deliveryFeeMessage: 'A taxa de entrega para {{regiao}} é de *R$ {{valor_frete}}*.\n\n📋 Resumo:\nProdutos: R$ {{valor_produtos}}\nEntrega: R$ {{valor_frete}}\n*Total: R$ {{valor_total}}*\n\nDeseja confirmar?',
      pickupAddress: '',
      pickupHours: '',
      pickupMessage: 'Perfeito! Você pode retirar seu pedido em:\n\n📍 *{{endereco_retirada}}*\n🕐 *Horário:* {{horario_funcionamento}}\n\nVamos finalizar o pagamento?',
      curitibaCepRanges: '80000-83999',
      metroCepRanges: '84000-84999',
      paymentMethods: 'pix,cartao,boleto',
      pixKey: '',
      pixKeyType: 'cpf',
      paymentMessage: 'Vamos ao pagamento! 💳\n\nValor total: *R$ {{valor_total}}*\n\nFormas de pagamento disponíveis:\n{{opcoes_pagamento}}\n\nQual prefere?',
      pixConfirmMessage: 'Aqui está a chave PIX para pagamento:\n\n🔑 *Chave ({{tipo_chave}}):* {{chave_pix}}\n💰 *Valor:* R$ {{valor_total}}\n\nApós o pagamento, envie o comprovante aqui! ✅',
      orderConfirmMessage: '✅ Pedido confirmado, {{nome_cliente}}! 🎉\n\nResumo:\n{{resumo_pedido}}\n\nTotal: *R$ {{valor_total}}*\nPagamento: {{forma_pagamento}}\nEntrega: {{forma_entrega}}\n\nSeu pedido está sendo preparado! Qualquer dúvida, estamos aqui. 💊',
    };
  }

  async resetCommercialFlow(contactId: string): Promise<void> {
    await prisma.contact.update({
      where: { id: contactId },
      data: {
        commercialData: null,
      },
    });
  }
}

export const commercialFlowService = new CommercialFlowService();
