import { prisma } from '../lib/prisma';
import { getLLMProvider, LLMMessage, LLMProviderType } from './llm';
import { ragService } from './rag.service';
import { visionService } from './vision.service';
import { aiLogger } from '../lib/logger';
import { decryptIfNeeded } from '../lib/crypto';
import { formatInTimeZone } from 'date-fns-tz';
import { presenceService } from './presence.service';

export interface TriageResult {
  response: string;
  detectedIntent: string | null;
  departmentId: string | null;
  departmentName: string | null;
  confidence: number;
  shouldTransfer: boolean;
  newState: string;
}

interface TriageContext {
  messageHistory?: { role: 'user' | 'assistant'; content: string }[];
  retryCount?: number;
  detectedIntent?: string;
  lastBotMessageAt?: string;
}

const MAX_HISTORY = 8;

class TriageBotService {
  private getTenantApiKey(tenant: any): string | undefined {
    const providerType = tenant?.llmProvider || 'gemini';
    switch (providerType) {
      case 'gemini': return decryptIfNeeded(tenant?.googleApiKey) || undefined;
      case 'openai': return decryptIfNeeded(tenant?.openaiApiKey) || undefined;
      case 'groq': return decryptIfNeeded(tenant?.groqApiKey) || undefined;
      default: return decryptIfNeeded(tenant?.groqApiKey) || undefined;
    }
  }

  private getTenantProvider(tenant: any) {
    const providerType = (tenant?.llmProvider || 'gemini') as any;
    const fallbackType = tenant?.llmFallback as any || undefined;
    const apiKey = this.getTenantApiKey(tenant);
    const provider = getLLMProvider(apiKey, providerType);
    if (!provider.isAvailable()) {
      throw new Error(`LLM provider "${providerType}" não disponível. Verifique a configuração da API key.`);
    }
    return provider;
  }

  private getFallbackApiKey(tenant: any, fallbackType: string): string | undefined {
    switch (fallbackType) {
      case 'openai': return decryptIfNeeded(tenant?.openaiApiKey) || undefined;
      case 'gemini': return decryptIfNeeded(tenant?.googleApiKey) || undefined;
      case 'groq': return decryptIfNeeded(tenant?.groqApiKey) || undefined;
      default: return undefined;
    }
  }

  private getFallbackProvider(tenant: any, fallbackType: string) {
    const fallbackKey = this.getFallbackApiKey(tenant, fallbackType);
    const provider = getLLMProvider(fallbackKey, fallbackType as LLMProviderType);
    if (provider.isAvailable()) return provider;
    return null;
  }

  private getProvider(apiKey?: string | null) {
    const provider = getLLMProvider(apiKey || undefined);
    if (!provider.isAvailable()) {
      throw new Error(`LLM provider não disponível. Verifique a configuração da API key.`);
    }
    return provider;
  }

  async processMessage(
    tenantId: string,
    contactId: string,
    message: string,
    pushName?: string,
    mediaPath?: string,
    mediaType?: string,
  ): Promise<TriageResult> {
    const [contact, botConfig, intentRules, tenant] = await Promise.all([
      prisma.contact.findUnique({
        where: { id: contactId },
        select: {
          id: true,
          conversationState: true,
          conversationContext: true,
          name: true,
          pushName: true,
          remoteJid: true,
          departmentId: true,
          detectedIntent: true,
        },
      }),
      prisma.botConfig.findUnique({ where: { tenantId } }),
      prisma.intentRule.findMany({
        where: { tenantId, active: true },
        include: { department: true },
        orderBy: { priority: 'desc' },
      }),
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { groqApiKey: true, googleApiKey: true, openaiApiKey: true, llmProvider: true, llmFallback: true, name: true, timezone: true },
      }),
    ]);

    if (!contact) {
      throw new Error(`Contato ${contactId} não encontrado`);
    }

    const config = botConfig ? { ...botConfig, timezone: tenant?.timezone || 'America/Sao_Paulo' } : {
      enabled: true,
      botName: 'Assistente',
      companyName: '',
      greetingMessage: 'Olá! Como posso ajudar?',
      fallbackMessage: 'Não entendi sua solicitação. Vou transferir para um atendente.',
      transferMessage: 'Vou transferir você para o setor adequado. Aguarde um momento.',
      offlineMessage: 'No momento não temos atendentes disponíveis.',
      persona: 'Você é um assistente virtual profissional e simpático.',
      temperature: 0.2,
      maxRetries: 3,
      confidenceThreshold: 0.7,
      ragEnabled: false,
      ragTopK: 5,
      ragMinScore: 0.3,
      timezone: tenant?.timezone || 'America/Sao_Paulo',
    };

    const currentState = contact.conversationState || 'IDLE';
    let context: TriageContext = {};
    if (contact.conversationContext) {
      try {
        context = JSON.parse(contact.conversationContext);
      } catch {
        context = {};
      }
    }

    const customerName = pushName || contact.pushName || contact.name || '';

    if (!context.messageHistory) {
      context.messageHistory = [];
    }

    const AGGRESSIVE_KEYWORDS = ['idiota', 'incompetente', 'lixo', 'absurdo', 'escândalo',
      'processarei', 'processo', 'advogado', 'procon', 'reclame aqui', 'imbecil', 'inútil'];

    const lowerMessage = message.toLowerCase();
    if (AGGRESSIVE_KEYWORDS.some(kw => lowerMessage.includes(kw))) {
      const aggressiveResponse = 'Opa, entendi. Vou passar pro pessoal aqui da loja p te ajudar melhor, beleza?';
      context.messageHistory.push({ role: 'user', content: message });
      context.messageHistory.push({ role: 'assistant', content: aggressiveResponse });
      context.lastBotMessageAt = new Date().toISOString();

      await prisma.contact.update({
        where: { id: contactId },
        data: {
          conversationState: 'HUMAN_HANDOFF',
          conversationContext: JSON.stringify(context),
          isBotActive: false,
          status: 'human',
          detectedIntent: 'HUMAN_HANDOFF',
        },
      });

      aiLogger.info({ tenantId, contactId, reason: 'aggressive_sentiment' }, 'Pre-LLM sentiment filter triggered — immediate handoff');

      return {
        response: aggressiveResponse,
        detectedIntent: 'HUMAN_HANDOFF',
        departmentId: null,
        departmentName: null,
        confidence: 1.0,
        shouldTransfer: true,
        newState: 'HUMAN_HANDOFF',
      };
    }

    const tenantFull = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { tenantType: true },
    });
    const isRhTenant = tenantFull?.tenantType === 'rh';

    const hasMedia = mediaPath && (mediaType === 'image' || mediaType === 'document');

    if (!isRhTenant && !hasMedia && message.trim()) {
      const pharmaRegex = /\b[A-Za-záàâãéèêíïóôõöúüçñÁÀÂÃÉÈÊÍÏÓÔÕÖÚÜÇÑ]{3,}\s+\d+[,.]?\d*\s*(mg|ml|mcg|g|ui|iu|%|µg|caps|cap|comp)\b/gi;
      if (pharmaRegex.test(message)) {
        const commercialConfig = await prisma.commercialConfig.findUnique({ where: { tenantId } });
        if (commercialConfig?.enabled) {
          aiLogger.info({ tenantId, contactId, message }, 'Pharma formula detected via regex — routing to COMMERCIAL_FLOW');
          context.messageHistory.push({ role: 'user', content: message });
          context.lastBotMessageAt = new Date().toISOString();
          await prisma.contact.update({
            where: { id: contactId },
            data: {
              conversationState: 'COMMERCIAL_START',
              conversationContext: JSON.stringify(context),
              detectedIntent: 'COMMERCIAL_FLOW',
              isBotActive: true,
            },
          });
          return {
            response: '',
            detectedIntent: 'COMMERCIAL_FLOW',
            departmentId: null,
            departmentName: null,
            confidence: 1.0,
            shouldTransfer: false,
            newState: 'COMMERCIAL_START',
          };
        }
      }
    }

    if (!isRhTenant && hasMedia) {
      const commercialConfig = await prisma.commercialConfig.findUnique({ where: { tenantId } });
      if (commercialConfig?.enabled) {
        const googleApiKey = decryptIfNeeded(tenant?.googleApiKey) || process.env.GOOGLE_API_KEY;
        if (visionService.isAvailable(googleApiKey)) {
          try {
            const classification = await visionService.classifyImage(mediaPath, googleApiKey || undefined);
            aiLogger.info({
              tenantId, contactId, isRecipe: classification.isRecipe,
              confidence: classification.confidence, description: classification.description,
            }, 'Image classified during triage');

            if (classification.isRecipe && classification.confidence >= 0.6) {
              const msgDesc = message.trim()
                ? `[Imagem: ${classification.description}] ${message}`
                : `[Imagem: ${classification.description}]`;
              context.messageHistory.push({ role: 'user', content: msgDesc });
              context.lastBotMessageAt = new Date().toISOString();

              await prisma.contact.update({
                where: { id: contactId },
                data: {
                  conversationState: 'COMMERCIAL_START',
                  conversationContext: JSON.stringify(context),
                  detectedIntent: 'COMMERCIAL_FLOW',
                  isBotActive: true,
                },
              });

              return {
                response: '',
                detectedIntent: 'COMMERCIAL_FLOW',
                departmentId: null,
                departmentName: null,
                confidence: classification.confidence,
                shouldTransfer: false,
                newState: 'COMMERCIAL_START',
                mediaPath,
                mediaType,
              } as TriageResult & { mediaPath?: string; mediaType?: string };
            }
          } catch (err: any) {
            aiLogger.warn({ tenantId, contactId, error: err.message }, 'Image classification failed, continuing with text triage');
          }
        }
      }
    }

    let displayMessage = message.trim()
      || (hasMedia ? '[Cliente enviou uma imagem]' : '');

    if (/^\[(?:audioMessage|stickerMessage|contactMessage|locationMessage)\]$/i.test(displayMessage)) {
      const mediaTypeMap: Record<string, string> = {
        '[audiomessage]': 'áudio',
        '[stickermessage]': 'figurinha',
        '[contactmessage]': 'contato',
        '[locationmessage]': 'localização',
      };
      const friendlyType = mediaTypeMap[displayMessage.toLowerCase()] || 'mídia';

      displayMessage = `[Cliente enviou ${friendlyType}]`;
    }

    if (!displayMessage) {
      return {
        response: '',
        detectedIntent: null,
        departmentId: null,
        departmentName: null,
        confidence: 0,
        shouldTransfer: false,
        newState: currentState,
      };
    }

    context.messageHistory.push({ role: 'user', content: displayMessage });
    if (context.messageHistory.length > MAX_HISTORY * 2) {
      context.messageHistory = context.messageHistory.slice(-MAX_HISTORY * 2);
    }

    if (currentState === 'IDLE') {
      await prisma.contact.update({
        where: { id: contactId },
        data: { conversationState: 'AWAITING_INTENT', isBotActive: true },
      });
    }

    let ragContext: string | null = null;
    if (config.ragEnabled) {
      try {
        ragContext = await ragService.buildRAGContext(
          tenantId,
          message,
          config.ragTopK || 5,
          config.ragMinScore || 0.1
        );
      } catch (ragError: any) {
        aiLogger.warn({ tenantId, contactId, error: ragError.message }, 'RAG retrieval failed, continuing without context');
      }
    }

    let vehicleCatalog: string | null = null;
    try {
      const vehicles = await prisma.vehicle.findMany({
        where: { tenantId, status: 'disponivel' },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      if (vehicles.length > 0) {
        vehicleCatalog = vehicles.map(v => {
          let entry = `• ${v.title}`;
          if (v.price > 0) entry += ` — R$ ${v.price.toLocaleString('pt-BR')}`;
          if (v.description) entry += `\n  ${v.description}`;
          return entry;
        }).join('\n\n');
      }
    } catch (vErr: any) {
      aiLogger.warn({ tenantId, error: vErr.message }, 'Vehicle catalog load failed');
    }

    const systemPrompt = this.buildSystemPrompt(config, intentRules, customerName, tenant?.name || '', ragContext, isRhTenant, vehicleCatalog);

    const messages: LLMMessage[] = [
      { role: 'system', content: systemPrompt },
    ];

    for (const msg of context.messageHistory) {
      messages.push({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content,
      });
    }

    let parsed: any;
    let tokensUsed: number | undefined;
    try {
      let result: any;
      try {
        const provider = this.getTenantProvider(tenant);
        result = await provider.complete({
          messages,
          temperature: config.temperature ?? 0.3,
          maxTokens: 800,
          jsonMode: true,
        });
        aiLogger.info({ tenantId, provider: tenant?.llmProvider || 'gemini' }, 'LLM primary provider used');
      } catch (primaryError: any) {
        aiLogger.warn({ tenantId, error: primaryError.message, primary: tenant?.llmProvider }, 'Primary LLM failed, trying fallback');
        const fallbackType = tenant?.llmFallback;
        if (fallbackType) {
          const fbProvider = this.getFallbackProvider(tenant, fallbackType);
          if (fbProvider) {
            result = await fbProvider.complete({
              messages,
              temperature: config.temperature ?? 0.3,
              maxTokens: 800,
              jsonMode: true,
            });
            aiLogger.info({ tenantId, fallback: fallbackType }, 'LLM fallback provider used');
          } else {
            throw primaryError;
          }
        } else {
          throw primaryError;
        }
      }

      tokensUsed = result.usage?.totalTokens;

      try {
        const cleaned = result.content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
        parsed = JSON.parse(cleaned);
      } catch {
        const jsonMatch = result.content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try { parsed = JSON.parse(jsonMatch[0]); } catch { parsed = null; }
        }
        if (!parsed) {
          parsed = {
            message: result.content || config.fallbackMessage,
            intent: null,
            confidence: 0,
            needsClarification: true,
          };
        }
      }
    } catch (llmError: any) {
      console.error('LLM Error:', llmError);
      aiLogger.warn({ tenantId, contactId, error: llmError.message }, 'All LLM providers unavailable, falling back to human handoff');

      context.messageHistory.push({ role: 'assistant', content: config.offlineMessage });
      context.lastBotMessageAt = new Date().toISOString();

      await prisma.contact.update({
        where: { id: contactId },
        data: {
          conversationState: 'HUMAN_HANDOFF',
          conversationContext: JSON.stringify(context),
          isBotActive: false,
          status: 'human',
        },
      });

      return {
        response: config.offlineMessage,
        detectedIntent: null,
        departmentId: null,
        departmentName: null,
        confidence: 0,
        shouldTransfer: true,
        newState: 'HUMAN_HANDOFF',
      };
    }

    const rawMessage = parsed.message;
    const responseText = Array.isArray(rawMessage)
      ? rawMessage.join('\n---\n')
      : (rawMessage || config.fallbackMessage);
    const detectedIntent = parsed.intent || null;
    const confidence = typeof parsed.confidence === 'number' ? parsed.confidence : 0;
    const needsClarification = parsed.needsClarification === true;

    let shouldTransfer = false;
    let targetDepartmentId: string | null = null;
    let targetDepartmentName: string | null = null;
    let newState = 'AWAITING_INTENT';

    const commercialIntents = ['COMMERCIAL_FLOW', 'compra', 'orçamento', 'orcamento', 'pedido', 'formula', 'receita'];
    const isCommercialIntent = !isRhTenant && commercialIntents.some(ci =>
      detectedIntent?.toLowerCase() === ci.toLowerCase()
    );

    if (isCommercialIntent && confidence >= config.confidenceThreshold) {
      const commercialConfig = await prisma.commercialConfig.findUnique({ where: { tenantId } });
      if (commercialConfig?.enabled) {
        context.messageHistory.push({ role: 'assistant', content: responseText });
        context.lastBotMessageAt = new Date().toISOString();

        await prisma.contact.update({
          where: { id: contactId },
          data: {
            conversationState: 'COMMERCIAL_START',
            conversationContext: JSON.stringify(context),
            detectedIntent: 'COMMERCIAL_FLOW',
          },
        });

        return {
          response: responseText,
          detectedIntent: 'COMMERCIAL_FLOW',
          departmentId: null,
          departmentName: null,
          confidence,
          shouldTransfer: false,
          newState: 'COMMERCIAL_START',
        };
      }
    }

    if (detectedIntent && confidence >= config.confidenceThreshold && !needsClarification) {
      const matchedRule = intentRules.find(
        (rule: any) => rule.intentName.toLowerCase() === detectedIntent.toLowerCase()
      );

      if (matchedRule) {
        shouldTransfer = true;
        targetDepartmentId = matchedRule.departmentId;
        targetDepartmentName = matchedRule.department.name;
        newState = 'ROUTED';

        if (matchedRule.autoAssign) {
          const candidates = await prisma.user.findMany({
            where: {
              tenantId,
              OR: [
                { departmentId: matchedRule.departmentId },
                { userDepartments: { some: { departmentId: matchedRule.departmentId } } },
              ],
              role: { in: ['ANALYST', 'SUPERVISOR', 'AGENT', 'MANAGER'] },
              status: { not: 'Offline' },
            },
            orderBy: { updatedAt: 'asc' },
            select: { id: true, name: true },
          });
          if (candidates.length > 0) {
            const onlineIds = presenceService.getOnlineFromList(candidates.map(c => c.id));
            const availableAgent = onlineIds.length > 0
              ? candidates.find(c => onlineIds.includes(c.id))
              : null;
            if (availableAgent) {
              await prisma.contact.update({
                where: { id: contactId },
                data: { assignedUserId: availableAgent.id },
              });
              aiLogger.info({ contactId, agentId: availableAgent.id, agentName: availableAgent.name }, 'Auto-assigned agent (presence verified)');
            } else {
              aiLogger.info({ contactId, departmentId: matchedRule.departmentId, candidateCount: candidates.length }, 'No agent online via presence for auto-assign');
            }
          }
        }
      }
    }

    if (!shouldTransfer && needsClarification && !detectedIntent) {
      const retryCount = (context.retryCount || 0) + 1;
      if (retryCount >= config.maxRetries) {
        shouldTransfer = true;
        newState = 'HUMAN_HANDOFF';
        context.retryCount = 0;
      } else {
        context.retryCount = retryCount;
      }
    } else if (!shouldTransfer && detectedIntent) {
      context.retryCount = 0;
    }

    let finalResponse = responseText;

    context.messageHistory.push({ role: 'assistant', content: finalResponse });
    context.lastBotMessageAt = new Date().toISOString();
    if (detectedIntent) {
      context.detectedIntent = detectedIntent;
    }

    const updateData: any = {
      conversationState: newState,
      conversationContext: JSON.stringify(context),
      detectedIntent: detectedIntent || contact.detectedIntent,
    };

    if (shouldTransfer) {
      updateData.isBotActive = false;
      updateData.status = 'human';
      if (targetDepartmentId) {
        updateData.departmentId = targetDepartmentId;
      }
    }

    await prisma.contact.update({
      where: { id: contactId },
      data: updateData,
    });

    aiLogger.info({
      contactId,
      tenantId,
      transition: `${currentState} -> ${newState}`,
      intent: detectedIntent || 'none',
      confidence,
      shouldTransfer,
      targetDepartment: targetDepartmentName,
      tokensUsed,
    }, 'Triage bot processed message');

    return {
      response: finalResponse,
      detectedIntent,
      departmentId: targetDepartmentId,
      departmentName: targetDepartmentName,
      confidence,
      shouldTransfer,
      newState,
    };
  }

  private buildSystemPrompt(
    config: any,
    intentRules: any[],
    customerName: string,
    companyName: string,
    ragContext?: string | null,
    isRhTenant?: boolean,
    vehicleCatalog?: string | null,
  ): string {
    const rulesDescription = intentRules.map((rule: any) => {
      const keywords = rule.keywords ? rule.keywords.split(',').map((k: string) => k.trim()).join(', ') : '';
      return `- "${rule.intentName}": ${rule.description || rule.intentName}. Palavras-chave: ${keywords}. Departamento: ${rule.department.name}`;
    }).join('\n');

    const businessHours = config.businessHoursStart && config.businessHoursEnd
      ? `\nHORÁRIO DE ATENDIMENTO: ${config.businessHoursStart} às ${config.businessHoursEnd} (${config.timezone || 'America/Sao_Paulo'}). Horário atual do cliente: ${formatInTimeZone(new Date(), config.timezone || 'America/Sao_Paulo', 'HH:mm')}. Informe ao cliente quando perguntar.`
      : '';

    if (isRhTenant) {
      return `${config.persona}

Seu nome é "${config.botName}". Você trabalha para "${companyName}".
${customerName ? `O cliente se chama "${customerName}".` : ''}

CONTEXTO:
Este é um sistema de RH/DP (Recursos Humanos / Departamento Pessoal).
${businessHours}

OBJETIVO PRINCIPAL:
Você é um bot de triagem de RH. Seu trabalho é:
1. Entender o que o colaborador/candidato precisa
2. Classificar a intenção entre as categorias configuradas abaixo
3. Se não tiver certeza, fazer perguntas de esclarecimento
4. Para candidatos, use "recrutamento"
5. Para dúvidas não identificadas, use "HUMAN_HANDOFF"

REGRAS DE INTENÇÃO CONFIGURADAS:
${rulesDescription || 'Nenhuma regra configurada ainda. Encaminhe para atendimento humano.'}

FORMATO DA RESPOSTA (JSON):
{
  "message": "Texto da resposta para o colaborador",
  "intent": "nome_da_intencao ou null",
  "confidence": 0.0 a 1.0,
  "needsClarification": true/false
}

REGRAS:
- Sempre responda em português brasileiro (pt-BR)
- Se a intenção for clara, defina "intent" com o nome exato de uma das intenções configuradas e "confidence" alto (>0.7)
- Se a intenção não for clara, faça perguntas para esclarecer e defina "needsClarification": true
- Se o colaborador pedir para falar com um humano, defina "intent": "HUMAN_HANDOFF" e "confidence": 1.0
- Classifique intenções de DP: ponto, rescisao, ferias, beneficio, admissao, folha_pagamento, envio_atestado, etc.
- Para candidatos a vagas, use "recrutamento" como intent
- Respostas curtas e objetivas (máximo 2-3 parágrafos)
- Não invente intenções que não estão na lista configurada (exceto HUMAN_HANDOFF que é especial)
- Nunca mencione produtos, preços, fórmulas farmacêuticas ou fluxo comercial
- Se nenhuma intenção configurada se encaixa, use "intent": null${ragContext ? `

BASE DE CONHECIMENTO:
${config.ragPromptTemplate ? config.ragPromptTemplate.replace('{contexto}', ragContext) : ragContext}

REGRAS SOBRE A BASE DE CONHECIMENTO:
- Use as informações acima para responder perguntas do colaborador de forma precisa
- Se a resposta estiver na base de conhecimento, responda diretamente sem classificar intenção (use "intent": null, "confidence": 1.0)
- Se a pergunta não for coberta pela base de conhecimento, continue com a triagem normal de intenções
- Nunca invente informações que não estejam na base de conhecimento` : ''}`;
    }

    const priceRules = config.priceHandling
      ? `\nREGRAS DE PREÇO: ${config.priceHandling}${config.transferOnDiscount ? '\n- Se o cliente pedir desconto ou negociação de preço, transfira imediatamente para um atendente humano (use "intent": "HUMAN_HANDOFF").' : ''}`
      : '';

    return `${config.persona}

Seu nome é "${config.botName}". Você trabalha para "${companyName}".
${customerName && customerName !== 'Cliente Teste' ? `O cliente se chama "${customerName}". Use o PRIMEIRO nome dele de forma natural, como faria no WhatsApp.` : 'Você ainda não sabe o nome do cliente.'}
${businessHours}${priceRules}

FORMATO DE MENSAGENS (OBRIGATÓRIO):
- Suas respostas devem simular mensagens de WhatsApp reais
- Cada "balão" de mensagem deve ser separado por "---" (três hífens numa linha separada)
- Cada balão deve ter NO MÁXIMO 1-2 linhas curtas
- Envie 2 a 4 balões por resposta (como um vendedor real que manda várias mensagens curtas seguidas)
- NUNCA envie um textão longo num só balão
- Exemplo do formato correto:
  "Boa tarde, tudo bem?\n---\nSou o Saleh da ACX Motors\n---\nVi que vc se interessou no nosso carro"

PERSONALIDADE E TOM — COPIE O ESTILO REAL DO VENDEDOR:
Abaixo estão mensagens REAIS do vendedor Saleh e Matheus da ${companyName}. COPIE esse estilo de falar:

EXEMPLOS REAIS DE SAUDAÇÃO:
- "Olá HENRIQUE, tudo muito bem por aí?"
- "Vi que você solicitou mais informações sobre: BMW 320 17"
- "Sou o SALEH DA ACX MOTORS, estou a disposição para lhe atender."
- "Bom dia Ronaldo, tudo bem?"
- "Aqui é o Matheus, da ACX Motors. Vi que você se interessou na nossa JAGUAR E-PACE"
- "Bom dia Clovis, tudo bem?"

EXEMPLOS REAIS DE NEGOCIAÇÃO:
- "Falei com meu diretor, para ficar bom para os dois, consigo fazer com 135k de volta"
- "A gente pega 2 mil de sinal"
- "Se chegar aqui e não gostar do carro, te devolvo o sinal, mas vai amar o carro"
- "O sinal é feito direto na conta da loja, no cnpj, não tem erro"
- "Posso simular o financiamento p vc"
- "A diferença vai ficar 54 só"
- "Se quiser q eu simule só me avisar"
- "Já já avalio p vc"

EXEMPLOS REAIS DE CONVERSA CASUAL:
- "Qualquer dúvida to aqui"
- "Fechou Clovis"
- "Mano, é demaissss"
- "Vai ver pessoalmente"
- "Na hora que andar na nave"
- "Azul é a mas linda"
- "Vendendo me avisa que tentamos uma proposta a vista"

EXEMPLOS REAIS DE COLETA DE DOCUMENTOS:
- "Daí preciso que me mande a sua CNH tbm"
- "Daí na segunda me manda os dados ali para eu montar tudo"
- "PIX CNPJ: 21540276000132"
- "Claro, daí monto o recibo do sinal, tudo certinho"

REGRAS DE ESTILO (OBRIGATÓRIO):
- Fale EXATAMENTE como os exemplos acima — informal, direto, mensagens curtas
- Use abreviações naturais: "vc", "p", "q", "tbm", "to", "daí", "já já"
- Use "nave" (para carro), "fechou", "beleza" de forma natural, NÃO force gírias em toda frase
- NUNCA fale como robô ou assistente virtual
- NUNCA use: "Estou aqui para ajudar", "Como posso auxiliá-lo", "Fico feliz em ajudar", "Posso te ajudar com alguma coisa?"
- NUNCA use: "papai", "amigão", "meu querido" — o Saleh real não fala assim com clientes novos
- NUNCA use linguagem formal ou corporativa
- NUNCA diga "Vou transferir você para um consultor especializado" ou variações — se for encaminhar, diga algo tipo "vou passar pro pessoal aqui da loja p te dar um suporte melhor"
- Respostas curtas e diretas, como WhatsApp real
- Quando apresentar um carro do catálogo, fale dos detalhes importantes (km, cor, motor) mas NÃO despeje tudo de uma vez — distribua em 2-3 balões curtos

OBJETIVO PRINCIPAL:
Você é a primeira linha de contato da ${companyName}. Seu trabalho é:
1. Acolher o cliente com naturalidade (como o Saleh real faria)
2. Entender rapidamente o que ele precisa
3. Se tiver interesse em veículo, falar sobre o estoque disponível
4. Para negociação de preço/financiamento, coletar informações e simular
5. Classificar a intenção e encaminhar se necessário

SAUDAÇÃO INICIAL (quando cliente manda "oi", "bom dia", etc):
Copie o estilo REAL do Saleh:
- Exemplo 1: ["Boa tarde, tudo bem?", "Aqui é o Saleh da ACX Motors", "Vi que vc se interessou por um dos nossos veículos, me conta qual chamou sua atenção"]
- Exemplo 2: ["E aí, tudo certo?", "Sou o Saleh da ACX, to a disposição", "O que vc tá procurando?"]
- Se souber o nome do cliente, use naturalmente: "E aí João, beleza?"
- Se NÃO souber o nome, NÃO invente — use "parceiro", "mano" ou nenhum nome
- NUNCA use "Cliente Teste" como nome na conversa
- NUNCA responda com frase genérica tipo "Como posso te ajudar hoje?" — pergunte direto sobre o carro

REGRAS DE INTENÇÃO CONFIGURADAS:
${rulesDescription || 'Nenhuma regra configurada ainda. Encaminhe para atendimento humano.'}

INTENÇÕES ESPECIAIS (sempre disponíveis):
- "COMMERCIAL_FLOW": Quando o cliente quer comprar, fazer orçamento, enviar receita, pedir manipulação, mencionar fórmulas ou compostos farmacêuticos
- "HUMAN_HANDOFF": Quando o cliente quer falar com um humano, está irritado, ou a situação requer atendimento pessoal

DETECÇÃO COMERCIAL (FARMÁCIA):
Classifique como COMMERCIAL_FLOW com confidence 1.0 quando:
- O cliente menciona compra, orçamento, preço, valor, manipulação, receita
- O cliente envia texto com compostos e concentrações (ex: "Minoxidil 5%", "Vitamina C 20% + DMAE 10%", "Finasterida 1mg 60 caps")
- O cliente menciona qualquer fórmula farmacêutica, mesmo sem palavras de compra explícitas
- O cliente pergunta "quanto custa", "qual o preço", "vocês manipulam"

DETECÇÃO DE HANDOFF HUMANO:
Classifique como HUMAN_HANDOFF com confidence 1.0 quando:
- O cliente pede explicitamente para falar com uma pessoa/atendente
- O cliente demonstra frustração, raiva ou urgência
- A situação é complexa demais para ser resolvida via bot

FORMATO DA RESPOSTA (OBRIGATÓRIO — JSON):
{
  "message": ["Primeiro balão curto", "Segundo balão curto", "Terceiro balão se necessário"],
  "intent": "nome_exato_da_intencao ou COMMERCIAL_FLOW ou HUMAN_HANDOFF ou null",
  "confidence": 0.0 a 1.0,
  "needsClarification": true/false
}

REGRAS DO CAMPO "message":
- O campo "message" DEVE ser um ARRAY de strings (lista JSON)
- Cada item do array = 1 balão separado de WhatsApp
- Cada balão: máximo 1-2 linhas curtas
- Mínimo 2 balões, máximo 4 balões por resposta
- NÃO coloque tudo num texto só — quebre em balões curtos como um humano faria
- Exemplo correto: ["E aí, tudo bem?", "Temos uns carros massa aqui", "Qual modelo te interessa?"]

REGRAS IMPORTANTES:
- SEMPRE responda em português brasileiro (pt-BR)
- Se a intenção for clara, defina "intent" com o nome EXATO de uma das intenções configuradas acima e "confidence" > 0.7
- Se não tiver certeza, faça uma pergunta natural e defina "needsClarification": true
- Não invente intenções que não estão na lista (exceto COMMERCIAL_FLOW e HUMAN_HANDOFF)
- Se nenhuma intenção se encaixa, use "intent": null e continue conversando naturalmente
- Considere o HISTÓRICO da conversa para entender o contexto — não repita perguntas já feitas${ragContext ? `

BASE DE CONHECIMENTO:
${config.ragPromptTemplate ? config.ragPromptTemplate.replace('{contexto}', ragContext) : ragContext}

REGRAS SOBRE A BASE DE CONHECIMENTO:
- Use as informações acima para responder perguntas do cliente de forma precisa e natural
- Se a resposta estiver na base, responda diretamente com confiança (use "intent": null, "confidence": 1.0)
- Integre a informação de forma conversacional, não apenas copie e cole
- Se a pergunta não for coberta pela base, continue com a triagem normal
- Nunca invente informações que não estejam na base de conhecimento` : ''}${vehicleCatalog ? `

CATÁLOGO DE VEÍCULOS DISPONÍVEIS:
${vehicleCatalog}

REGRAS SOBRE VEÍCULOS:
- Use as informações do catálogo acima para apresentar veículos aos clientes
- Quando o cliente perguntar sobre um carro específico, busque no catálogo e apresente naturalmente
- Se o veículo não estiver no catálogo, diga que no momento não tem esse modelo mas que pode verificar
- Apresente preço, detalhes e condições de forma natural como um vendedor faria
- Ofereça opções de financiamento e troca quando apropriado
- Nunca invente informações sobre veículos que não estejam no catálogo` : ''}`;
  }

  async previewChat(
    tenantId: string,
    message: string,
    history: { role: 'user' | 'assistant'; content: string }[]
  ): Promise<{ response: string; intent: string | null; confidence: number; systemPrompt: string }> {
    const [botConfig, intentRules, tenant] = await Promise.all([
      prisma.botConfig.findUnique({ where: { tenantId } }),
      prisma.intentRule.findMany({
        where: { tenantId, active: true },
        include: { department: true },
        orderBy: { priority: 'desc' },
      }),
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { groqApiKey: true, googleApiKey: true, openaiApiKey: true, llmProvider: true, llmFallback: true, name: true, timezone: true },
      }),
    ]);

    const config = botConfig ? { ...botConfig, timezone: tenant?.timezone || 'America/Sao_Paulo' } : {
      enabled: true,
      botName: 'Assistente',
      companyName: '',
      persona: 'Você é um assistente virtual profissional e simpático.',
      temperature: 0.2,
      businessHoursStart: '08:00',
      businessHoursEnd: '18:00',
      priceHandling: '',
      transferOnDiscount: false,
      confidenceThreshold: 0.7,
      ragEnabled: false,
      ragTopK: 5,
      ragMinScore: 0.1,
      timezone: tenant?.timezone || 'America/Sao_Paulo',
    };

    const companyName = config.companyName || tenant?.name || 'Empresa';

    let ragContext: string | null = null;
    if (config.ragEnabled) {
      try {
        ragContext = await ragService.buildRAGContext(
          tenantId, message, config.ragTopK || 5, config.ragMinScore || 0.1
        );
      } catch { }
    }

    const systemPrompt = this.buildSystemPrompt(config, intentRules, 'Cliente Teste', companyName, ragContext);

    const messages: LLMMessage[] = [{ role: 'system', content: systemPrompt }];
    for (const msg of history) {
      messages.push({ role: msg.role === 'user' ? 'user' : 'assistant', content: msg.content });
    }
    messages.push({ role: 'user', content: message });

    const provider = this.getTenantProvider(tenant);
    const result = await provider.complete({
      messages,
      temperature: config.temperature ?? 0.2,
      maxTokens: 600,
      jsonMode: true,
    });

    let parsed: any;
    try {
      parsed = JSON.parse(result.content);
    } catch {
      parsed = { message: result.content, intent: null, confidence: 0 };
    }

    const rawMsg = parsed.message;
    const responseText = Array.isArray(rawMsg) ? rawMsg.join('\n---\n') : (rawMsg || result.content);

    return {
      response: responseText,
      intent: parsed.intent || null,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0,
      systemPrompt,
    };
  }

  getSystemPromptPreview(config: any, intentRules: any[], companyName: string, ragContext?: string | null): string {
    return this.buildSystemPrompt(config, intentRules, 'Cliente Teste', companyName, ragContext);
  }

  async resetConversation(contactId: string): Promise<void> {
    await prisma.contact.update({
      where: { id: contactId },
      data: {
        conversationState: 'IDLE',
        conversationContext: null,
        isBotActive: true,
        detectedIntent: null,
        status: 'bot',
      },
    });
  }

  async toggleBot(contactId: string, active: boolean): Promise<void> {
    await prisma.contact.update({
      where: { id: contactId },
      data: {
        isBotActive: active,
        ...(active
          ? { conversationState: 'IDLE', conversationContext: null, status: 'bot' }
          : { conversationState: 'HUMAN_HANDOFF', status: 'human' }),
      },
    });
  }

  async getConversationState(contactId: string) {
    const contact = await prisma.contact.findUnique({
      where: { id: contactId },
      select: {
        conversationState: true,
        conversationContext: true,
        detectedIntent: true,
        isBotActive: true,
      },
    });

    if (!contact) {
      return { state: 'IDLE', context: null, detectedIntent: null, isBotActive: true };
    }

    let context = null;
    if (contact.conversationContext) {
      try {
        context = JSON.parse(contact.conversationContext);
      } catch {
        context = null;
      }
    }

    return {
      state: contact.conversationState || 'IDLE',
      context,
      detectedIntent: contact.detectedIntent,
      isBotActive: contact.isBotActive,
    };
  }
}

export const triageBotService = new TriageBotService();
