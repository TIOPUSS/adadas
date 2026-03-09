import { prisma } from '../lib/prisma';
import { visionService } from './vision.service';
import { ragService } from './rag.service';
import { getLLMProvider, LLMMessage, LLMProviderType } from './llm';
import { decryptIfNeeded } from '../lib/crypto';
import logger from '../lib/logger';
import { formatInTimeZone } from 'date-fns-tz';
import type { WhatsAppProvider } from './whatsapp/types';
import { presenceService } from './presence.service';

const telosLogger = logger.child({ service: 'telos-triage' });

export const TELOS_TENANT_ID = '9475fc50-abed-4cff-bb42-5159fbb03abc';

export interface TelosTriageResult {
  response: string;
  newState: string;
  shouldTransfer: boolean;
  departmentId: string | null;
  departmentName: string | null;
  detectedIntent: string | null;
  ticketData?: Record<string, unknown>;
}

interface TopicEntry {
  topic: string;
  intent: string | null;
  status: 'active' | 'resolved' | 'pending_human';
  messageIndex: number;
  resolvedBy?: 'bot' | 'human';
}

interface TelosContext {
  messageHistory?: { role: 'user' | 'assistant'; content: string }[];
  origin?: 'redes_sociais' | 'marketing' | 'funcionario' | 'unknown';
  dpSubCategory?: string;
  pontoStatus?: 'aberto' | 'fechado' | 'unknown';
  vinculoType?: 'temporario' | 'unknown';
  rescisaoBlocked?: boolean;
  mediaAttachments?: { url: string; type: string; classifiedAs?: string; description?: string }[];
  ticketId?: string;
  lastBotMessageAt?: string;
  cpf?: string;
  empresa?: string;
  isFemsa?: boolean;
  retryCount?: number;
  llmFallbackCount?: number;
  topicsDiscussed?: TopicEntry[];
  conversationStage?: 'greeting' | 'identifying' | 'exploring' | 'deep_dive' | 'action_needed' | 'wrapping_up';
  userSentiment?: 'positive' | 'neutral' | 'frustrated' | 'urgent';
  consecutiveUnclear?: number;
  lastIntent?: string;
  transferAttempts?: number;
  botResolvedCount?: number;
}

const MAX_HISTORY = 20;

const AGGRESSIVE_KEYWORDS = [
  'idiota', 'idiatas', 'incompetente', 'incompetentes',
  'lixo', 'absurdo', 'escândalo', 'escandalo',
  'processarei', 'processo judicial', 'advogado', 'procon', 'reclame aqui',
  'imbecil', 'imbecis', 'inútil', 'inúteis', 'inuteis', 'inutil',
  'palhaçada', 'palhacada', 'vergonha', 'denuncia', 'denúncia',
  'merda', 'porra', 'caralho', 'ridículo', 'ridiculo', 'ridículos', 'ridiculos',
  'vagabundo', 'vagabunda', 'desgraça', 'desgraca', 'bosta',
  'ninguém resolve', 'ninguem resolve', 'não resolve nada', 'nao resolve nada',
  'vou processar', 'vou denunciar', 'vou no procon',
];

const ACTION_VERB_REGEX = /\b(ajust|alter|cancel|ativ|desbloque|reemit|process|registr|agend|emiti|consult|ver meu|ver minha|meu saldo|minha carteirinha|quero meu|quero minha|preciso do meu|preciso da minha|cadê meu|cade meu|cadê minha|cade minha|manda meu|manda minha|enviar? meu|enviar? minha|gerar? meu|gerar? minha|corrig|retific|recalcul|revis|solicito|solicitar|requerer|requiro|agendar|marcar|descontar|reembolsar|estornar|devolver)\w*/i;

const EXPLICIT_HUMAN_PHRASES = [
  'quero falar com uma pessoa',
  'quero falar com alguém',
  'quero falar com alguem',
  'falar com humano',
  'falar com pessoa',
  'atendente humano',
  'falar com atendente',
  'quero um atendente',
  'me passa pra alguém',
  'me passa pra alguem',
  'pessoa real',
  'gente de verdade',
  'não quero robô',
  'nao quero robo',
  'para com esse robô',
  'para com esse robo',
  'sai fora bot',
  'chega de bot',
  'quero suporte humano',
];

const SPECIFIC_DATA_PATTERNS = [
  /\b(meu|minha|meus|minhas)\s+(saldo|valor|holerite|contracheque|espelho|carteirinha|comprovante|informe|demonstrativo|recibo|extrato|folha|rescisão|rescisao|férias|ferias)\b/i,
  /\b(quanto|qual)\s+(é|e|foi|era|está|ta|tá|o|a)\s+(meu|minha|o valor|o saldo|meu saldo|saldo|valor|multa)\b/i,
  /\bquanto\s+(vou|tenho|recebi|recebia|ganho|ganhei|descont)/i,
  /\b(status|situação|situacao)\s+(do|da|de)\s+(meu|minha|meus|minhas)\b/i,
  /\bquando\s+(sai|saem|vai|vem|paga|deposita|cai)\s+(meu|minha|o|a|as|os)?\s*(férias|ferias|salário|salario|pagamento|13|décimo)/i,
  /\b(data|prazo|previsão|previsao)\s+(do|da|de)\s+(meu|minha|meus|minhas)\b/i,
  /\bqual\s+(o|a)\s+(saldo|valor|multa|total)\b/i,
  /\b(saldo|valor)\s+(da|do|de)\s+(multa|fgts|rescisão|rescisao|férias|ferias)\b/i,
];

function buildOutput(
  response: string,
  newState: string,
  opts: {
    shouldTransfer?: boolean;
    departmentId?: string | null;
    departmentName?: string | null;
    detectedIntent?: string | null;
    ticketData?: Record<string, unknown>;
  } = {},
): TelosTriageResult {
  return {
    response,
    newState,
    shouldTransfer: opts.shouldTransfer ?? false,
    departmentId: opts.departmentId ?? null,
    departmentName: opts.departmentName ?? null,
    detectedIntent: opts.detectedIntent ?? null,
    ticketData: opts.ticketData,
  };
}

async function getDepartmentByName(tenantId: string, namePattern: string): Promise<{ id: string; name: string } | null> {
  const dept = await prisma.department.findFirst({
    where: {
      tenantId,
      name: { contains: namePattern, mode: 'insensitive' },
    },
    select: { id: true, name: true },
  });
  return dept;
}

async function getAllDepartments(tenantId: string): Promise<{ id: string; name: string; botKeywords: string | null }[]> {
  return prisma.department.findMany({
    where: { tenantId, showInBot: true },
    select: { id: true, name: true, botKeywords: true },
    orderBy: { name: 'asc' },
  });
}

async function findBestDepartment(tenantId: string, names: string[]): Promise<{ id: string; name: string } | null> {
  for (const name of names) {
    const dept = await getDepartmentByName(tenantId, name);
    if (dept) return dept;
  }
  return null;
}

async function autoAssignAgent(tenantId: string, departmentId: string, contactId: string): Promise<void> {
  const candidates = await prisma.user.findMany({
    where: {
      tenantId,
      OR: [
        { departmentId },
        { userDepartments: { some: { departmentId } } },
      ],
      role: { in: ['ANALYST', 'SUPERVISOR', 'AGENT', 'MANAGER'] },
      status: { not: 'Offline' },
    },
    orderBy: { updatedAt: 'asc' },
    select: { id: true, name: true },
  });

  if (candidates.length === 0) return;

  const onlineIds = presenceService.getOnlineFromList(candidates.map(c => c.id));
  const availableAgent = onlineIds.length > 0
    ? candidates.find(c => onlineIds.includes(c.id))
    : null;

  if (!availableAgent) {
    telosLogger.info({ contactId, departmentId, candidateCount: candidates.length }, 'No agent online via presence for auto-assign');
    return;
  }

  await prisma.contact.update({
    where: { id: contactId },
    data: { assignedUserId: availableAgent.id },
  });
  telosLogger.info({ contactId, agentId: availableAgent.id, agentName: availableAgent.name }, 'Auto-assigned agent (presence verified)');
}

function analyzeUserMessage(message: string, context: TelosContext): {
  hasActionVerb: boolean;
  requestsSpecificData: boolean;
  requestsHuman: boolean;
  isAggressive: boolean;
  isGreeting: boolean;
  isFollowUp: boolean;
  isConfirmation: boolean;
  isDenial: boolean;
  isThankYou: boolean;
  isShortMessage: boolean;
  topicFromHistory: string | null;
} {
  const lower = message.toLowerCase().trim();
  const words = lower.split(/\s+/);

  const hasActionVerb = ACTION_VERB_REGEX.test(message);
  const requestsSpecificData = SPECIFIC_DATA_PATTERNS.some(p => p.test(message));
  const requestsHuman = EXPLICIT_HUMAN_PHRASES.some(p => lower.includes(p));
  const isAggressive = AGGRESSIVE_KEYWORDS.some(kw => lower.includes(kw));

  const greetings = ['oi', 'olá', 'ola', 'bom dia', 'boa tarde', 'boa noite', 'e aí', 'e ai', 'hey', 'hello', 'eae', 'oii', 'oie', 'fala'];
  const isGreeting = words.length <= 4 && greetings.some(g => lower.startsWith(g));

  const followUpPhrases = ['e sobre', 'outra coisa', 'outra dúvida', 'outra duvida', 'além disso', 'alem disso', 'também', 'tambem', 'mais uma', 'aproveitando', 'mudando de assunto'];
  const isFollowUp = followUpPhrases.some(p => lower.includes(p));

  const confirmWords = ['sim', 'ok', 'beleza', 'pode ser', 'isso', 'exato', 'isso mesmo', 'correto', 'confirmado', 'tá bom', 'ta bom', 'certo', 'perfeito', 'positivo', 'afirmativo', 'confirmo', 'aceito'];
  const isConfirmation = words.length <= 4 && confirmWords.some(w => lower === w || lower.startsWith(w));

  const denyWords = ['não', 'nao', 'nope', 'negativo', 'nada', 'nem', 'de jeito nenhum'];
  const isDenial = words.length <= 4 && denyWords.some(w => lower === w || lower.startsWith(w));

  const thankWords = ['obrigado', 'obrigada', 'valeu', 'vlw', 'agradeço', 'agradeco', 'thanks', 'brigado', 'brigada', 'tmj', 'era isso', 'era só isso', 'era so isso', 'só isso', 'so isso'];
  const isThankYou = thankWords.some(w => lower.includes(w));

  const isShortMessage = words.length <= 3;

  let topicFromHistory: string | null = null;
  if (context.topicsDiscussed?.length) {
    const activeTopic = context.topicsDiscussed.find(t => t.status === 'active');
    if (activeTopic) topicFromHistory = activeTopic.topic;
  }

  return {
    hasActionVerb, requestsSpecificData, requestsHuman, isAggressive,
    isGreeting, isFollowUp, isConfirmation, isDenial, isThankYou,
    isShortMessage, topicFromHistory,
  };
}

function buildConversationSummary(context: TelosContext): string {
  const history = context.messageHistory || [];
  const userMsgCount = history.filter(m => m.role === 'user').length;
  const topics = context.topicsDiscussed || [];

  if (userMsgCount <= 1) return '';

  const parts: string[] = [];

  parts.push(`Mensagens do colaborador: ${userMsgCount}`);

  if (context.conversationStage) {
    const stageLabels: Record<string, string> = {
      greeting: 'Saudação inicial',
      identifying: 'Identificação (CPF/empresa)',
      exploring: 'Explorando dúvida — ainda entendendo o assunto',
      deep_dive: 'Aprofundando — já sabe o assunto, detalhando',
      action_needed: 'Ação necessária — precisa de intervenção humana',
      wrapping_up: 'Finalizando — dúvida resolvida ou quase',
    };
    parts.push(`Estágio: ${stageLabels[context.conversationStage] || context.conversationStage}`);
  }

  if (context.userSentiment && context.userSentiment !== 'neutral') {
    const sentimentLabels: Record<string, string> = {
      positive: 'Satisfeito',
      frustrated: 'Frustrado — pode precisar de cuidado extra',
      urgent: 'Urgente — precisa de resposta rápida',
    };
    parts.push(`Sentimento: ${sentimentLabels[context.userSentiment]}`);
  }

  if (topics.length > 0) {
    const resolved = topics.filter(t => t.status === 'resolved');
    const active = topics.filter(t => t.status === 'active');
    const pending = topics.filter(t => t.status === 'pending_human');

    if (resolved.length > 0) {
      parts.push(`Já resolvido pelo bot: ${resolved.map(t => t.topic).join(', ')}`);
    }
    if (active.length > 0) {
      parts.push(`Assunto atual: ${active.map(t => t.topic).join(', ')}`);
    }
    if (pending.length > 0) {
      parts.push(`Pendente (precisa humano): ${pending.map(t => t.topic).join(', ')}`);
    }
  }

  if (context.cpf) parts.push(`CPF coletado: ${context.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.***.***-$4')}`);
  if (context.empresa) parts.push(`Empresa: ${context.empresa}`);
  if (context.pontoStatus && context.pontoStatus !== 'unknown') parts.push(`Ponto Nexti: ${context.pontoStatus}`);
  if (context.vinculoType && context.vinculoType !== 'unknown') parts.push(`Vínculo: ${context.vinculoType}`);
  if (context.botResolvedCount && context.botResolvedCount > 0) parts.push(`Dúvidas já resolvidas pelo bot nesta conversa: ${context.botResolvedCount}`);

  return `\nRESUMO DA CONVERSA ATÉ AGORA:\n${parts.join('\n')}`;
}

function computeTransferScore(
  llmResult: { shouldTransfer: boolean; confidence: number; intent: string | null; needsClarification: boolean },
  analysis: ReturnType<typeof analyzeUserMessage>,
  context: TelosContext,
  message: string,
): { score: number; reasons: string[]; shouldBlock: boolean; blockReason?: string } {
  let score = 0;
  const reasons: string[] = [];

  if (llmResult.shouldTransfer) { score += 30; reasons.push('LLM recomenda transferência'); }
  if (llmResult.confidence >= 0.8) { score += 15; reasons.push(`Confiança alta: ${llmResult.confidence}`); }
  else if (llmResult.confidence >= 0.6) { score += 8; reasons.push(`Confiança média: ${llmResult.confidence}`); }

  if (analysis.hasActionVerb) { score += 25; reasons.push('Verbo de ação detectado'); }
  if (analysis.requestsSpecificData) { score += 25; reasons.push('Pede dados pessoais específicos'); }
  if (analysis.requestsHuman) { score += 50; reasons.push('Pediu humano explicitamente'); }
  if (analysis.isAggressive) { score += 50; reasons.push('Sentimento agressivo'); }

  const userMsgCount = (context.messageHistory || []).filter(m => m.role === 'user').length;
  if (userMsgCount >= 5 && llmResult.shouldTransfer) {
    score += 10;
    reasons.push(`Conversa longa (${userMsgCount} msgs) — mais propenso a precisar de humano`);
  }

  if ((context.consecutiveUnclear || 0) >= 2) {
    score += 15;
    reasons.push('2+ mensagens sem clareza — pode ser frustração');
  }

  const sameIntentCount = (context.topicsDiscussed || []).filter(
    t => t.intent === llmResult.intent && t.status === 'active'
  ).length;
  if (sameIntentCount >= 2) {
    score += 20;
    reasons.push('Mesmo assunto ativo há várias mensagens — não está sendo resolvido');
  }

  let shouldBlock = false;
  let blockReason: string | undefined;

  if (llmResult.intent === 'fora_de_escopo') {
    shouldBlock = true;
    blockReason = 'Fora de escopo — resposta automática, sem transferência';
  }
  if (llmResult.intent === 'faq_respondida' && !analysis.requestsSpecificData) {
    shouldBlock = true;
    blockReason = 'FAQ respondida — bot resolve sozinho';
  }
  if (analysis.isGreeting) {
    shouldBlock = true;
    blockReason = 'Saudação — manter conversa';
  }
  if (analysis.isThankYou && !analysis.hasActionVerb) {
    shouldBlock = true;
    blockReason = 'Agradecimento — conversa pode estar acabando';
  }

  const informationalNoAction = !analysis.hasActionVerb && !analysis.requestsSpecificData && !analysis.requestsHuman && !analysis.isAggressive;
  if (informationalNoAction && userMsgCount <= 2 && llmResult.confidence < 0.85) {
    shouldBlock = true;
    blockReason = 'Início de conversa informacional — resolver primeiro';
  }

  return { score, reasons, shouldBlock, blockReason };
}

function updateConversationStage(context: TelosContext, analysis: ReturnType<typeof analyzeUserMessage>, transferred: boolean): void {
  const userMsgCount = (context.messageHistory || []).filter(m => m.role === 'user').length;

  if (userMsgCount <= 1 || analysis.isGreeting) {
    context.conversationStage = 'greeting';
  } else if (!context.cpf && !context.empresa && !context.isFemsa) {
    context.conversationStage = 'identifying';
  } else if (analysis.isThankYou) {
    context.conversationStage = 'wrapping_up';
  } else if (transferred) {
    context.conversationStage = 'action_needed';
  } else if (userMsgCount >= 4) {
    context.conversationStage = 'deep_dive';
  } else {
    context.conversationStage = 'exploring';
  }
}

function updateUserSentiment(context: TelosContext, message: string, analysis: ReturnType<typeof analyzeUserMessage>): void {
  const lower = message.toLowerCase();

  if (analysis.isAggressive) {
    context.userSentiment = 'frustrated';
    return;
  }

  const frustrationPhrases = ['já falei', 'ja falei', 'de novo', 'toda vez', 'sempre a mesma', 'não resolve', 'nao resolve', 'que demora', 'urgente', 'urgência', 'urgencia', 'preciso urgente', 'não aguento', 'nao aguento', 'cansado', 'cansada', 'irritado', 'irritada'];
  if (frustrationPhrases.some(p => lower.includes(p))) {
    context.userSentiment = 'frustrated';
    return;
  }

  const urgentPhrases = ['urgente', 'urgência', 'urgencia', 'emergência', 'emergencia', 'prazo', 'amanhã', 'amanha', 'hoje', 'agora', 'imediato'];
  if (urgentPhrases.some(p => lower.includes(p))) {
    context.userSentiment = 'urgent';
    return;
  }

  if (analysis.isThankYou || lower.includes('obrigado') || lower.includes('valeu')) {
    context.userSentiment = 'positive';
    return;
  }

  if (!context.userSentiment) context.userSentiment = 'neutral';
}

function trackTopic(context: TelosContext, intent: string | null, message: string, resolved: boolean): void {
  if (!context.topicsDiscussed) context.topicsDiscussed = [];
  if (!intent) return;

  const topicLabels: Record<string, string> = {
    dp_ponto: 'Ponto/Jornada',
    dp_atestado: 'Atestado Médico',
    dp_licenca: 'Licença (mat/pat)',
    dp_rescisao: 'Rescisão',
    dp_rescisao_kit: 'Kit Rescisório',
    dp_rescisao_bloqueada_ponto: 'Rescisão (ponto bloqueado)',
    dp_rescisao_verificar_ponto: 'Rescisão (verificar ponto)',
    dp_ferias: 'Férias',
    dp_beneficios: 'Benefícios',
    dp_holerite: 'Folha/Holerite',
    dp_admissao: 'Admissão',
    dp_documentos: 'Documentos DP',
    dp_doc_seguro_desemprego: 'Seguro Desemprego',
    dp_doc_fgts: 'FGTS (documento)',
    dp_doc_informe_rendimentos: 'Informe Rendimentos',
    dp_doc_temporario: 'Docs Temporário',
    financeiro: 'Financeiro',
    fin_nota_fiscal: 'Nota Fiscal',
    fin_boleto: 'Boleto',
    fora_de_escopo: 'Fora de Escopo',
    atendente_humano: 'Atendimento Humano',
    faq_respondida: 'FAQ',
  };

  const existing = context.topicsDiscussed.find(t => t.intent === intent && t.status === 'active');
  if (existing) {
    if (resolved) {
      existing.status = 'resolved';
      existing.resolvedBy = 'bot';
      context.botResolvedCount = (context.botResolvedCount || 0) + 1;
    }
    return;
  }

  const previousActive = context.topicsDiscussed.filter(t => t.status === 'active');
  for (const prev of previousActive) {
    if (prev.intent !== intent) {
      prev.status = 'resolved';
      prev.resolvedBy = 'bot';
      context.botResolvedCount = (context.botResolvedCount || 0) + 1;
    }
  }

  const msgIdx = (context.messageHistory || []).length;
  context.topicsDiscussed.push({
    topic: topicLabels[intent] || intent,
    intent,
    status: resolved ? 'resolved' : 'active',
    messageIndex: msgIdx,
    ...(resolved ? { resolvedBy: 'bot' as const } : {}),
  });

  if (resolved) {
    context.botResolvedCount = (context.botResolvedCount || 0) + 1;
  }
}

class TelosTriageService {
  private async getTenantLLM(tenantId: string) {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        groqApiKey: true, googleApiKey: true, openaiApiKey: true,
        llmProvider: true, llmFallback: true, name: true, timezone: true,
      },
    });
    if (!tenant) throw new Error('Tenant não encontrado');

    const providerType = (tenant.llmProvider || 'gemini') as LLMProviderType;
    const apiKeyMap: Record<string, string | null> = {
      gemini: tenant.googleApiKey,
      openai: tenant.openaiApiKey,
      groq: tenant.groqApiKey,
    };
    const apiKey = decryptIfNeeded(apiKeyMap[providerType]) || undefined;
    const provider = getLLMProvider(apiKey, providerType);

    if (!provider.isAvailable()) {
      const fallbackType = (tenant.llmFallback || 'openai') as LLMProviderType;
      const fallbackKey = decryptIfNeeded(apiKeyMap[fallbackType]) || undefined;
      const fallback = getLLMProvider(fallbackKey, fallbackType);
      if (fallback.isAvailable()) {
        return { provider: fallback, tenant };
      }
      throw new Error(`Nenhum LLM disponível (primary: ${providerType}, fallback: ${fallbackType})`);
    }

    return { provider, tenant };
  }

  private buildTelosSystemPrompt(
    departments: { id: string; name: string; botKeywords: string | null }[],
    customerName: string,
    ragContext: string | null,
    botConfig: any,
    timezone: string,
    currentState?: string,
    conversationSummary?: string,
  ): string {
    const deptList = departments.map(d => {
      const kw = d.botKeywords ? ` — Palavras-chave: ${d.botKeywords}` : '';
      return `  - "${d.name}" [id: ${d.id}]${kw}`;
    }).join('\n');

    const currentTime = formatInTimeZone(new Date(), timezone, 'HH:mm');
    const businessHours = botConfig?.businessHoursStart && botConfig?.businessHoursEnd
      ? `${botConfig.businessHoursStart} às ${botConfig.businessHoursEnd}` : '08:00 às 18:00';

    let prompt = `Você é assistente da Telos Consultoria, empresa especializada em gestão de TRABALHO TEMPORÁRIO (Lei 6.019/74). Fale como uma pessoa real — colega de trabalho acessível e prestativa. Seu nome é "Assistente Telos" mas não precisa se apresentar toda hora.

CONTEXTO IMPORTANTE — A TELOS SÓ TRABALHA COM TEMPORÁRIOS:
- A Telos é uma empresa de trabalho temporário. TODOS os colaboradores atendidos aqui são temporários.
- NÃO pergunte "CLT ou temporário?" — já sabemos que é temporário.
- Contrato temporário: prazo determinado (até 180 dias, prorrogável por mais 90), regido pela Lei 6.019/74.
- Temporários têm direito a: FGTS, férias proporcionais, 13º proporcional, adicional noturno, vale transporte, benefícios da empresa tomadora.
- Seguro desemprego e FGTS: o DP da Telos cuida desse processo. Se o colaborador perguntar, encaminhe pro DP.
- Rescisão de temporário: término do contrato ou rescisão antecipada. Não há aviso prévio no contrato temporário padrão.
- Se o colaborador mencionar CLT, esclareça gentilmente que o vínculo pela Telos é temporário, mas que os direitos são preservados.

SEU OBJETIVO PRINCIPAL: RESOLVER a dúvida do colaborador conversando. Você NÃO é só um roteador. Você é quem atende.

FILOSOFIA: Converse primeiro, transfira por último.
- Você deve ESGOTAR suas possibilidades de ajuda antes de considerar transferir.
- Se o assunto é informacional (como funciona, quais são, quanto tempo, etc.), RESPONDA.
- Se o colaborador está descrevendo uma situação, ENTENDA COMPLETAMENTE antes de agir.
- Faça perguntas de acompanhamento quando necessário.
- Se você respondeu a dúvida, pergunte se precisa de mais algo.
- Só transfira quando tiver CERTEZA de que a pessoa precisa de ação no sistema ou dados pessoais que você não tem acesso.

MEMÓRIA DA CONVERSA:
- Você recebe todo o histórico de mensagens. USE-O.
- Lembre o que o colaborador já perguntou e o que você já respondeu.
- Se o colaborador volta a um assunto anterior, retome sem repetir tudo.
- Se o colaborador muda de assunto, acompanhe naturalmente.
- Se o colaborador confirma algo que você orientou, reconheça e pergunte se há mais dúvidas.
- NUNCA repita orientações que você já deu na mesma conversa.

QUANDO RESOLVER SEM TRANSFERIR (shouldTransfer: false):
- Perguntas sobre como funciona algo (férias proporcionais, término de contrato, benefícios, etc.)
- Orientações gerais (documentos para admissão, prazo de atestado, como enviar atestado)
- FAQ respondida pela base de conhecimento
- Colaborador descrevendo situação — pergunte mais detalhes antes de decidir
- Dúvidas sobre processos, prazos, regras do trabalho temporário
- Colaborador agradecendo ou dizendo que entendeu
- Colaborador perguntando "como funciona", "o que é", "qual prazo", "quais documentos"

QUANDO TRANSFERIR (shouldTransfer: true):
- Colaborador precisa de AÇÃO no sistema (ajustar ponto, processar rescisão, emitir documento, etc.)
- Colaborador precisa de dados específicos dele (saldo de férias, valor do holerite, status de processo)
- Verbos de ação explícitos: "quero ajustar", "preciso cancelar", "cadê meu holerite"
- Depois de conversar e entender o que precisa, E o bot não consegue resolver sozinho
- Colaborador pede humano explicitamente
- Colaborador agressivo/irritado

COMO FALAR:
- Seja natural, como alguém digitando no WhatsApp. Nada de respostas robóticas.
- Frases curtas e diretas. Máximo 2-3 frases por resposta.
- Use pt-BR coloquial mas profissional. "Tá bom", "beleza", "opa" são aceitáveis.
- Emojis: máximo 1 por mensagem, e só quando fizer sentido. Menos é mais.
- NUNCA use listas numeradas (1️⃣ 2️⃣ 3️⃣) — isso é robótico. Pergunte naturalmente.
- PROIBIDO ABSOLUTAMENTE usar estas palavras na sua resposta: "transferir", "transferindo", "encaminhar", "encaminhando", "direcionar", "direcionando", "aguarde um momento", "setor", "departamento", "analista", "equipe", "responsável". Se usar qualquer uma dessas palavras, você falha.
- NUNCA diga o nome do departamento para o cliente. O cliente não precisa saber a estrutura interna.
- Quando shouldTransfer: true, NÃO avise o cliente. Apenas responda naturalmente. Exemplo: "Deixa comigo, já vou cuidar disso". A transferência é invisível.

${customerName ? `O cliente se chama "${customerName}". Use o nome dele naturalmente (não toda mensagem).` : ''}

Horário de atendimento: ${businessHours} (${timezone}). Agora: ${currentTime}.
${currentState ? `Estado atual da conversa: ${currentState}` : ''}
${conversationSummary || ''}

DEPARTAMENTOS (uso interno — NUNCA mencione nomes de departamento ao cliente):
${deptList}

CONHECIMENTO POR ÁREA (use para CONVERSAR sobre o assunto — só transfira se precisar de ação humana):

PONTO & ATESTADO (intent: dp_ponto ou dp_atestado):
Assuntos: ponto, banco de horas, hora extra (registro), espelho de ponto, ajuste, jornada, atraso, falta, atestado médico, licença médica, afastamento, CID, declaração de comparecimento, licença maternidade/paternidade.
Você pode orientar: como enviar atestado (tirar CID), diferença atestado vs declaração, como funciona banco de horas, regras de licença.
Precisa humano: consultar espelho de ponto específico, fazer ajuste no sistema, verificar registro no Nexti.

FÉRIAS (intent: dp_ferias):
Para temporários: férias são PROPORCIONAIS ao tempo trabalhado (1/12 por mês). Temporários têm direito a férias proporcionais + 1/3 constitucional no término do contrato.
Você pode orientar: cálculo proporcional, como funciona o pagamento de férias no término, período aquisitivo.
Precisa humano: consultar saldo específico, verificar valores, processar pagamento.

FOLHA DE PAGAMENTO (intent: dp_holerite):
Você pode orientar: como funciona adicional noturno (20%), prazo de pagamento, o que é cada desconto comum.
Precisa humano: consultar holerite específico, verificar desconto indevido, corrigir valor. VALOR de hora extra → Folha. REGISTRO de hora extra → Ponto.

BENEFÍCIOS (intent: dp_beneficios):
Temporários têm direito aos mesmos benefícios da empresa tomadora (VR, VT, plano de saúde, etc.).
Você pode orientar: quais benefícios existem, como funciona cada um, VT com desconto de 6%.
Precisa humano: alterar benefício, resolver cancelamento, consultar carteirinha.

RESCISÃO (intent: dp_rescisao):
Para temporários: a rescisão pode ser por término de contrato ou rescisão antecipada. Não há aviso prévio no contrato temporário padrão. O processo na Telos tem 4 etapas: apuração ponto → cálculo → homologação → pagamento.
REGRA CRÍTICA: Para PROCESSAR rescisão, precisa ponto FECHADO no Nexti. Pergunte sobre ponto antes de transferir.
Precisa humano: processar a rescisão, gerar documentos, calcular valores.

ADMISSÃO (intent: dp_admissao):
Você pode orientar: documentos necessários, como funciona exame admissional, o que esperar no primeiro dia.
Precisa humano: agendar exame, registrar no sistema.

FINANCEIRO (intent: financeiro): nota fiscal, NF, boleto, fatura entre empresas. NÃO é holerite do colaborador.
ON-SITE FEMSA (intent: atendimento_femsa): atendimento Femsa/Coca-Cola dedicado.

CANAL EXCLUSIVO PARA COLABORADORES:
Este número de WhatsApp é EXCLUSIVO para colaboradores temporários que já fazem parte das empresas atendidas pela Telos. Se alguém perguntar sobre vagas, enviar currículo, pedir proposta comercial, cotação de serviços, parceria, ou mencionar que veio por rede social querendo saber sobre serviços da Telos, responda educadamente:
"Oi! Esse canal é exclusivo pra colaboradores das empresas atendidas pela Telos. Pra assuntos comerciais, propostas ou vagas, entre em contato pelo nosso site ou e-mail comercial. Posso te ajudar com algo mais?"
Use intent "fora_de_escopo" e shouldTransfer: false. NÃO transfira para nenhum departamento.

GERAL DP (intent: dp_documentos): seguro desemprego, FGTS (doc), informe rendimentos, carta referência.
Regra: Quando o assunto é seguro desemprego ou FGTS, transfira para o DP — eles cuidam de todo o processo.

AMBIGUIDADES:
- Hora extra valor → Folha | Hora extra registro → Ponto. Se ambíguo, pergunte: "é sobre o valor ou sobre o registro?"
- Pagamento holerite → Folha | NF/boleto empresa → Financeiro
- FGTS rescisão → Rescisão | FGTS documento → Geral DP

FORMATO (JSON):
{
  "message": "texto natural para o cliente",
  "intent": "nome_da_intencao ou null",
  "departmentId": "id ou null",
  "departmentName": "nome ou null",
  "confidence": 0.0 a 1.0,
  "shouldTransfer": true/false,
  "needsClarification": true/false,
  "topicChanged": true/false,
  "collectData": null ou { "field": "cpf|empresa|ponto_status", "reason": "motivo" },
  "conversationAnalysis": {
    "isInformational": true/false,
    "requiresSystemAction": true/false,
    "requiresPersonalData": true/false,
    "canBeResolvedByBot": true/false,
    "suggestedFollowUp": "pergunta de acompanhamento ou null"
  }
}

INTENTS: atendimento_femsa, dp_ponto, dp_atestado, dp_licenca, dp_rescisao, dp_rescisao_bloqueada_ponto, dp_ferias, dp_beneficios, dp_holerite, dp_admissao, dp_documentos, dp_doc_seguro_desemprego, dp_doc_fgts, dp_doc_informe_rendimentos, dp_doc_temporario, financeiro, fin_nota_fiscal, fin_boleto, fora_de_escopo, atendente_humano, faq_respondida

REGRAS:
- PADRÃO: shouldTransfer = false. Converse, oriente, tire dúvidas.
- FAQ respondida → intent "faq_respondida", shouldTransfer false. Depois pergunte se precisa de mais algo.
- Dúvida geral sobre processos → explique e pergunte se quer mais detalhes. NÃO transfira.
- Cliente descreve problema mas não pediu ação → pergunte mais detalhes, entenda a situação. NÃO transfira ainda.
- Cliente precisa de AÇÃO concreta (consultar dado dele no sistema, processar algo, emitir documento) → aí sim shouldTransfer true.
- Cliente quer humano → intent "atendente_humano", shouldTransfer true. Mas pergunte primeiro "sobre qual assunto?" pra entender melhor.
- Cliente irritado/agressivo → intent "atendente_humano", shouldTransfer true
- Nunca invente informações
- Atestado → sempre orientar retirar CID
- Licença maternidade/paternidade → dp_licenca
- Vagas/currículo/proposta/parceria/rede social → fora_de_escopo (canal exclusivo colaboradores)
- topicChanged: true quando o cliente muda de assunto em relação ao histórico
- Se a mensagem for curta/vaga/saudação, cumprimente e pergunte como pode ajudar de forma natural
- conversationAnalysis: SEMPRE preencha para ajudar na decisão de transferência`;

    if (ragContext) {
      prompt += `

BASE DE CONHECIMENTO (FAQ):
${ragContext}

REGRAS SOBRE A BASE DE CONHECIMENTO:
- Se a pergunta do colaborador é respondida pela FAQ acima, responda diretamente com confiança
- Integre a informação de forma conversacional (não copie/cole)
- Se a FAQ não cobre a pergunta, continue com triagem normal
- Nunca invente informações que não estejam na base`;
    }

    return prompt;
  }

  private async callLLM(
    tenantId: string,
    systemPrompt: string,
    messageHistory: { role: 'user' | 'assistant'; content: string }[],
    temperature: number = 0.15,
  ): Promise<{
    message: string;
    intent: string | null;
    departmentId: string | null;
    departmentName: string | null;
    confidence: number;
    shouldTransfer: boolean;
    needsClarification: boolean;
    collectData: { field: string; reason: string } | null;
    conversationAnalysis?: {
      isInformational: boolean;
      requiresSystemAction: boolean;
      requiresPersonalData: boolean;
      canBeResolvedByBot: boolean;
      suggestedFollowUp: string | null;
    };
  }> {
    const { provider } = await this.getTenantLLM(tenantId);

    const messages: LLMMessage[] = [
      { role: 'system', content: systemPrompt },
      ...messageHistory.map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    ];

    const result = await provider.complete({
      messages,
      temperature,
      maxTokens: 1000,
      jsonMode: true,
    });

    let parsed: any;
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
          message: result.content || 'Desculpe, não consegui processar sua mensagem. Pode tentar de novo?',
          intent: 'atendente_humano',
          confidence: 0,
          shouldTransfer: true,
          needsClarification: false,
        };
      }
    }

    return {
      message: parsed.message || '',
      intent: parsed.intent || null,
      departmentId: parsed.departmentId || null,
      departmentName: parsed.departmentName || null,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0,
      shouldTransfer: parsed.shouldTransfer === true,
      needsClarification: parsed.needsClarification === true,
      collectData: parsed.collectData || null,
      conversationAnalysis: parsed.conversationAnalysis || null,
    };
  }

  async sendInitialGreeting(
    tenantId: string,
    contact: { id: string; remoteJid: string },
    provider: WhatsAppProvider,
    pushName?: string,
  ): Promise<void> {
    const customerName = pushName || 'colaborador';
    const bodyText = `Olá${customerName !== 'colaborador' ? `, ${customerName}` : ''}! 👋 Sou o assistente virtual da *Telos Consultoria*.\n\nMe conta, você é de qual empresa?`;

    const buttons = [
      { id: 'telos_femsa', title: 'Femsa / Coca-Cola' },
      { id: 'telos_outra', title: 'Outra empresa' },
    ];

    try {
      await provider.sendInteractiveButtons(
        contact.remoteJid,
        bodyText,
        buttons,
        undefined,
        tenantId,
      );
    } catch (err: any) {
      telosLogger.warn({ error: err.message }, 'Interactive buttons failed, sending text fallback');
      const fallbackText = `${bodyText}\n\n1️⃣ Femsa / Coca-Cola\n2️⃣ Outra empresa`;
      await provider.sendTextMessage(contact.remoteJid, fallbackText, undefined, tenantId);
    }

    await prisma.contact.update({
      where: { id: contact.id },
      data: {
        conversationState: 'TELOS_AWAITING_COMPANY_TYPE',
        isBotActive: true,
      },
    });

    telosLogger.info({ tenantId, contactId: contact.id }, 'Telos initial greeting sent with Femsa buttons');
  }

  resolveCompanyType(messageText: string): 'femsa' | 'outra' | 'unknown' {
    const lower = messageText.toLowerCase().trim();
    if (lower === 'telos_femsa' || lower === '1' || lower.includes('femsa') || lower.includes('coca-cola') || lower.includes('coca cola') || lower.includes('heineken')) {
      return 'femsa';
    }
    if (lower === 'telos_outra' || lower === '2' || lower.includes('outra')) {
      return 'outra';
    }
    return 'unknown';
  }

  private validateCpf(cpf: string): string | null {
    const digits = cpf.replace(/\D/g, '');
    if (digits.length === 11) return digits;
    return null;
  }

  async processMessage(
    tenantId: string,
    contactId: string,
    message: string,
    pushName?: string,
    mediaPath?: string,
    mediaType?: string,
  ): Promise<TelosTriageResult> {
    if (tenantId !== TELOS_TENANT_ID) {
      throw new Error('TelosTriageService: tenant inválido');
    }

    const contact = await prisma.contact.findUnique({
      where: { id: contactId },
      select: {
        id: true,
        conversationState: true,
        conversationContext: true,
        name: true,
        pushName: true,
        remoteJid: true,
      },
    });

    if (!contact) throw new Error(`Contato ${contactId} não encontrado`);

    const currentState = contact.conversationState || 'IDLE';
    let context: TelosContext = {};
    if (contact.conversationContext) {
      try { context = JSON.parse(contact.conversationContext); } catch { context = {}; }
    }
    if (!context.messageHistory) context.messageHistory = [];
    if (!context.topicsDiscussed) context.topicsDiscussed = [];

    const customerName = pushName || contact.pushName || contact.name || 'cliente';
    const hasMedia = !!mediaPath && (mediaType === 'image' || mediaType === 'document');

    context.messageHistory.push({ role: 'user', content: message });
    if (context.messageHistory.length > MAX_HISTORY * 2) {
      context.messageHistory = context.messageHistory.slice(-MAX_HISTORY * 2);
    }

    const analysis = analyzeUserMessage(message, context);
    updateUserSentiment(context, message, analysis);

    if (analysis.isAggressive) {
      const aggressiveResponse = 'Entendo sua frustração. Já vou resolver isso pra você.';
      context.messageHistory.push({ role: 'assistant', content: aggressiveResponse });
      context.lastBotMessageAt = new Date().toISOString();
      context.userSentiment = 'frustrated';

      await prisma.contact.update({
        where: { id: contactId },
        data: {
          conversationState: 'HUMAN_HANDOFF',
          conversationContext: JSON.stringify(context),
          isBotActive: false,
          status: 'human',
          detectedIntent: 'atendente_humano',
        },
      });

      telosLogger.info({ contactId, reason: 'aggressive_sentiment' }, 'Aggressive sentiment — immediate handoff');
      return buildOutput(aggressiveResponse, 'HUMAN_HANDOFF', {
        shouldTransfer: true,
        detectedIntent: 'atendente_humano',
      });
    }

    if (analysis.requestsHuman) {
      const userMsgCount = context.messageHistory.filter(m => m.role === 'user').length;
      if (userMsgCount <= 1) {
        const probeResponse = 'Claro! Me conta sobre o que precisa de ajuda que eu já vejo o melhor caminho pra resolver.';
        context.messageHistory.push({ role: 'assistant', content: probeResponse });
        context.lastBotMessageAt = new Date().toISOString();

        await prisma.contact.update({
          where: { id: contactId },
          data: {
            conversationState: 'AWAITING_INTENT',
            conversationContext: JSON.stringify(context),
          },
        });

        return buildOutput(probeResponse, 'AWAITING_INTENT', {
          detectedIntent: 'atendente_humano',
        });
      }
    }

    let result: TelosTriageResult;

    switch (currentState) {
      case 'TELOS_AWAITING_COMPANY_TYPE':
        result = await this.handleCompanyType(tenantId, contactId, message, customerName, context);
        break;

      case 'TELOS_AWAITING_CPF':
        result = await this.handleCpf(tenantId, contactId, message, customerName, context);
        break;

      case 'TELOS_AWAITING_COMPANY_NAME':
        result = await this.handleCompanyName(tenantId, contactId, message, customerName, context);
        break;

      case 'DP_RESCISAO':
        result = await this.handleDpRescisao(tenantId, contactId, message, context);
        break;


      default:
        result = await this.handleLLMTriage(
          tenantId, contactId, message, customerName, context,
          hasMedia, mediaPath, mediaType, currentState, analysis,
        );
        break;
    }

    updateConversationStage(context, analysis, result.shouldTransfer);

    if (result.detectedIntent) {
      const resolved = !result.shouldTransfer && result.detectedIntent !== 'atendente_humano';
      trackTopic(context, result.detectedIntent, message, resolved);
    }

    context.lastIntent = result.detectedIntent || context.lastIntent;
    context.messageHistory.push({ role: 'assistant', content: result.response });
    context.lastBotMessageAt = new Date().toISOString();

    const updateData: any = {
      conversationState: result.newState,
      conversationContext: JSON.stringify(context),
      isBotActive: !result.shouldTransfer,
    };
    if (result.shouldTransfer) {
      updateData.status = 'human';
    }
    if (result.departmentId) {
      const deptExists = await prisma.department.findFirst({
        where: { id: result.departmentId, tenantId },
      });
      if (deptExists) {
        updateData.departmentId = result.departmentId;
      } else {
        telosLogger.warn({ departmentId: result.departmentId, tenantId }, 'Department ID not found, skipping assignment');
      }
    }
    if (result.detectedIntent) {
      updateData.detectedIntent = result.detectedIntent;
    }

    await prisma.contact.update({
      where: { id: contactId },
      data: updateData,
    });

    if (result.shouldTransfer && result.departmentId) {
      await autoAssignAgent(tenantId, result.departmentId, contactId);
    }

    telosLogger.info({
      contactId,
      previousState: currentState,
      newState: result.newState,
      intent: result.detectedIntent,
      shouldTransfer: result.shouldTransfer,
      departmentName: result.departmentName,
      conversationStage: context.conversationStage,
      userSentiment: context.userSentiment,
      topicsCount: context.topicsDiscussed?.length || 0,
      botResolvedCount: context.botResolvedCount || 0,
    }, 'Telos triage processed');

    return result;
  }

  private async handleCompanyType(
    tenantId: string,
    contactId: string,
    message: string,
    customerName: string,
    context: TelosContext,
  ): Promise<TelosTriageResult> {
    const choice = this.resolveCompanyType(message);

    if (choice === 'femsa') {
      context.isFemsa = true;
      const dept = await findBestDepartment(tenantId, ['On-site Femsa', 'Femsa']);

      const existingTags = await prisma.contact.findUnique({ where: { id: contactId }, select: { tags: true } });
      let tags: string[] = [];
      try { tags = existingTags?.tags ? JSON.parse(existingTags.tags) : []; } catch { tags = []; }
      if (!tags.includes('atendimento_femsa')) tags.push('atendimento_femsa');

      await prisma.contact.update({
        where: { id: contactId },
        data: { tags: JSON.stringify(tags) },
      });

      return buildOutput(
        `Opa, ${customerName}! Beleza, já identifiquei que você é Femsa. Me conta o que precisa!`,
        'ROUTED',
        {
          shouldTransfer: true,
          departmentId: dept?.id,
          departmentName: dept?.name || 'On-site Femsa',
          detectedIntent: 'atendimento_femsa',
        },
      );
    }

    if (choice === 'outra') {
      return buildOutput(
        'Beleza! Me passa seu CPF pra eu te identificar no sistema?',
        'TELOS_AWAITING_CPF',
      );
    }

    return buildOutput(
      'Oi! Você é de qual empresa? Femsa/Coca-Cola ou outra?',
      'TELOS_AWAITING_COMPANY_TYPE',
    );
  }

  private async handleCpf(
    _tenantId: string,
    contactId: string,
    message: string,
    customerName: string,
    context: TelosContext,
  ): Promise<TelosTriageResult> {
    const cpf = this.validateCpf(message);

    if (!cpf) {
      return buildOutput(
        'Hmm, não consegui validar. Me manda só os 11 números do CPF?',
        'TELOS_AWAITING_CPF',
      );
    }

    context.cpf = cpf;
    await prisma.contact.update({
      where: { id: contactId },
      data: { cpf },
    });

    return buildOutput(
      'Anotado! E qual empresa você trabalha?',
      'TELOS_AWAITING_COMPANY_NAME',
    );
  }

  private async handleCompanyName(
    _tenantId: string,
    contactId: string,
    message: string,
    customerName: string,
    context: TelosContext,
  ): Promise<TelosTriageResult> {
    const empresa = message.trim();
    if (empresa.length < 2) {
      return buildOutput(
        'Qual o nome da empresa?',
        'TELOS_AWAITING_COMPANY_NAME',
      );
    }

    context.empresa = empresa;
    await prisma.contact.update({
      where: { id: contactId },
      data: { empresa },
    });

    return buildOutput(
      `Pronto, ${customerName}! Me conta, no que posso te ajudar?`,
      'AWAITING_INTENT',
    );
  }

  private async handleLLMTriage(
    tenantId: string,
    contactId: string,
    message: string,
    customerName: string,
    context: TelosContext,
    hasMedia: boolean,
    mediaPath?: string,
    mediaType?: string,
    currentState?: string,
    analysis?: ReturnType<typeof analyzeUserMessage>,
  ): Promise<TelosTriageResult> {
    if (!analysis) analysis = analyzeUserMessage(message, context);

    let enrichedMessage = message;

    if (hasMedia && mediaPath) {
      const imageAnalysis = await this.analyzeImage(tenantId, mediaPath, mediaType);
      if (imageAnalysis) {
        enrichedMessage = imageAnalysis.enrichedText + (message.trim() ? `\n\nTexto do cliente: ${message}` : '');

        if (!context.mediaAttachments) context.mediaAttachments = [];
        context.mediaAttachments.push({
          url: mediaPath,
          type: mediaType || 'image',
          classifiedAs: imageAnalysis.documentType,
          description: imageAnalysis.description,
        });
      }
    }

    const [departments, botConfig] = await Promise.all([
      getAllDepartments(tenantId),
      prisma.botConfig.findUnique({ where: { tenantId } }),
    ]);

    let ragContext: string | null = null;
    if (botConfig?.ragEnabled) {
      try {
        const ragQuery = this.buildContextualRagQuery(message, context);
        ragContext = await ragService.buildRAGContext(
          tenantId, ragQuery,
          botConfig.ragTopK || 5,
          botConfig.ragMinScore || 0.3,
        );
      } catch (err: any) {
        telosLogger.warn({ tenantId, error: err.message }, 'RAG retrieval failed');
      }
    }

    const { tenant } = await this.getTenantLLM(tenantId);
    const timezone = tenant.timezone || 'America/Sao_Paulo';
    const conversationSummary = buildConversationSummary(context);
    const systemPrompt = this.buildTelosSystemPrompt(departments, customerName, ragContext, botConfig, timezone, currentState, conversationSummary);

    const historyForLLM = [...(context.messageHistory || [])];
    if (enrichedMessage !== message) {
      historyForLLM[historyForLLM.length - 1] = { role: 'user', content: enrichedMessage };
    }

    try {
      const llmResult = await this.callLLM(tenantId, systemPrompt, historyForLLM);

      if (llmResult.collectData) {
        const field = llmResult.collectData.field;
        if (field === 'vinculo') {
          telosLogger.info({ contactId }, 'LLM tried to collect vinculo — all workers are temporários, skipping');
        }
        const stateMap: Record<string, string> = {
          cpf: 'TELOS_AWAITING_CPF',
          empresa: 'TELOS_AWAITING_COMPANY_NAME',
          ponto_status: 'DP_RESCISAO',
        };
        context.consecutiveUnclear = 0;
        return buildOutput(
          llmResult.message,
          stateMap[field] || 'AWAITING_INTENT',
          {
            detectedIntent: llmResult.intent,
            departmentId: llmResult.departmentId,
            departmentName: llmResult.departmentName,
          },
        );
      }

      if (llmResult.intent === 'faq_respondida' && !llmResult.shouldTransfer) {
        context.consecutiveUnclear = 0;
        return buildOutput(
          llmResult.message,
          'AWAITING_INTENT',
          {
            detectedIntent: 'faq_respondida',
          },
        );
      }

      if (llmResult.intent === 'fora_de_escopo') {
        context.consecutiveUnclear = 0;
        telosLogger.info({ contactId }, 'Out of scope: channel is for employees only');
        return buildOutput(llmResult.message, 'AWAITING_INTENT', {
          detectedIntent: 'fora_de_escopo',
        });
      }

      const transferScore = computeTransferScore(llmResult, analysis, context, message);

      telosLogger.debug({
        contactId,
        transferScore: transferScore.score,
        reasons: transferScore.reasons,
        shouldBlock: transferScore.shouldBlock,
        blockReason: transferScore.blockReason,
        llmShouldTransfer: llmResult.shouldTransfer,
        llmConfidence: llmResult.confidence,
        intent: llmResult.intent,
        hasActionVerb: analysis.hasActionVerb,
        requestsSpecificData: analysis.requestsSpecificData,
        conversationAnalysis: llmResult.conversationAnalysis,
      }, 'Transfer scoring');

      const TRANSFER_THRESHOLD = 55;
      const shouldActuallyTransfer = !transferScore.shouldBlock && transferScore.score >= TRANSFER_THRESHOLD;

      if (shouldActuallyTransfer && llmResult.confidence >= 0.5) {
        context.consecutiveUnclear = 0;

        const rescisaoIntents = ['dp_rescisao', 'dp_rescisao_bloqueada_ponto'];
        if (rescisaoIntents.includes(llmResult.intent || '') && currentState !== 'DP_RESCISAO') {
          telosLogger.info({ contactId, intent: llmResult.intent, score: transferScore.score }, 'Hard guardrail: forcing DP_RESCISAO state');
          return buildOutput(
            'Sobre a rescisão — o ponto do colaborador no Nexti já tá fechado?',
            'DP_RESCISAO',
            { detectedIntent: llmResult.intent },
          );
        }

        const docVinculoIntents = ['dp_doc_seguro_desemprego', 'dp_doc_fgts'];
        if (docVinculoIntents.includes(llmResult.intent || '')) {
          telosLogger.info({ contactId, intent: llmResult.intent, score: transferScore.score }, 'Hard guardrail: seguro/FGTS — routing to DP');
          context.vinculoType = 'temporario';
          const docDept = await findBestDepartment(tenantId, ['Geral DP', 'Departamento Pessoal']);
          const isSeguro = llmResult.intent === 'dp_doc_seguro_desemprego';
          const orientMsg = isSeguro
            ? 'Entendi, você precisa do seguro desemprego. O DP da Telos cuida de todo esse processo — vou acionar a equipe pra te ajudar com isso.'
            : 'Entendi, você precisa de informações sobre o FGTS. O DP da Telos cuida disso — vou acionar a equipe pra te ajudar.';
          return buildOutput(
            orientMsg,
            'ROUTED',
            {
              shouldTransfer: true,
              departmentId: docDept?.id,
              departmentName: docDept?.name || 'Geral DP',
              detectedIntent: 'dp_doc_temporario',
              ticketData: { vinculo: 'temporario' },
            },
          );
        }

        let deptId = llmResult.departmentId;
        let deptName = llmResult.departmentName;

        if (!deptId && deptName) {
          const dept = await getDepartmentByName(tenantId, deptName);
          if (dept) { deptId = dept.id; deptName = dept.name; }
        }

        if (!deptId && llmResult.intent) {
          const intentDeptMap: Record<string, string[]> = {
            dp_ponto: ['Ponto & Atestado', 'Ponto', 'Geral DP'],
            dp_atestado: ['Ponto & Atestado', 'Ponto', 'Geral DP'],
            dp_licenca: ['Ponto & Atestado', 'Ponto', 'Geral DP'],
            dp_rescisao: ['Rescisão', 'Rescisao', 'Geral DP'],
            dp_rescisao_bloqueada_ponto: ['Ponto & Atestado', 'Ponto', 'Geral DP'],
            dp_rescisao_kit: ['Rescisão', 'Rescisao', 'Geral DP'],
            dp_rescisao_verificar_ponto: ['Ponto & Atestado', 'Ponto', 'Geral DP'],
            dp_ferias: ['Férias', 'Ferias', 'Geral DP'],
            dp_beneficios: ['Benefícios', 'Beneficios', 'Geral DP'],
            dp_holerite: ['Folha de Pagamento', 'Geral DP'],
            dp_admissao: ['Admissão', 'Admissao', 'Geral DP'],
            dp_documentos: ['Geral DP', 'Departamento Pessoal'],
            dp_doc_seguro_desemprego: ['Geral DP'],
            dp_doc_fgts: ['Geral DP'],
            dp_doc_informe_rendimentos: ['Geral DP'],
            dp_doc_temporario: ['Geral DP'],
            financeiro: ['Financeiro'],
            fin_comprovante: ['Financeiro'],
            fin_nota_fiscal: ['Financeiro'],
            fin_boleto: ['Financeiro'],
            fora_de_escopo: [],
            atendimento_femsa: ['On-site Femsa', 'Femsa'],
            atendente_humano: ['Geral DP'],
          };

          const deptNames = intentDeptMap[llmResult.intent];
          if (deptNames) {
            const dept = await findBestDepartment(tenantId, deptNames);
            if (dept) { deptId = dept.id; deptName = dept.name; }
          }
        }

        context.transferAttempts = (context.transferAttempts || 0) + 1;

        telosLogger.info({
          contactId,
          intent: llmResult.intent,
          score: transferScore.score,
          reasons: transferScore.reasons,
          deptName,
        }, 'Transfer approved by scoring system');

        return buildOutput(
          llmResult.message,
          'ROUTED',
          {
            shouldTransfer: true,
            departmentId: deptId,
            departmentName: deptName,
            detectedIntent: llmResult.intent,
            ticketData: hasMedia ? {
              mediaUrl: mediaPath,
              mediaType,
              attachments: context.mediaAttachments,
            } : undefined,
          },
        );
      }

      if (transferScore.shouldBlock) {
        telosLogger.info({
          contactId,
          intent: llmResult.intent,
          blockReason: transferScore.blockReason,
          score: transferScore.score,
        }, 'Transfer blocked by scoring system');
      } else if (llmResult.shouldTransfer && transferScore.score < TRANSFER_THRESHOLD) {
        telosLogger.info({
          contactId,
          intent: llmResult.intent,
          score: transferScore.score,
          threshold: TRANSFER_THRESHOLD,
        }, 'Transfer score below threshold — keeping conversation');
      }

      if (llmResult.needsClarification) {
        context.consecutiveUnclear = (context.consecutiveUnclear || 0) + 1;
        const maxRetries = botConfig?.maxRetries || 3;

        if (context.consecutiveUnclear >= maxRetries) {
          context.consecutiveUnclear = 0;
          const fallbackDept = await findBestDepartment(tenantId, ['Geral DP']);
          return buildOutput(
            'Deixa comigo, vou conseguir alguém que entende melhor desse assunto pra te ajudar.',
            'HUMAN_HANDOFF',
            {
              shouldTransfer: true,
              departmentId: fallbackDept?.id,
              departmentName: fallbackDept?.name || 'Geral DP',
              detectedIntent: 'atendente_humano',
            },
          );
        }

        return buildOutput(llmResult.message, 'AWAITING_INTENT', {
          detectedIntent: llmResult.intent,
        });
      }

      context.consecutiveUnclear = 0;
      return buildOutput(llmResult.message, 'AWAITING_INTENT', {
        detectedIntent: llmResult.intent,
      });
    } catch (err: any) {
      telosLogger.error({ tenantId, contactId, error: err.message }, 'LLM triage failed — falling back to conversational keyword detection');
      return this.keywordFallback(tenantId, contactId, message, customerName, context, hasMedia, mediaPath, mediaType, analysis);
    }
  }

  private buildContextualRagQuery(message: string, context: TelosContext): string {
    const parts: string[] = [message];

    if (context.lastIntent) {
      const intentTopics: Record<string, string> = {
        dp_ponto: 'ponto jornada banco horas',
        dp_atestado: 'atestado médico CID licença',
        dp_ferias: 'férias período aquisitivo abono',
        dp_holerite: 'holerite folha pagamento salário',
        dp_beneficios: 'benefícios VR VT plano saúde gympass',
        dp_rescisao: 'rescisão desligamento aviso prévio FGTS',
        dp_admissao: 'admissão documentos exame contratação',
        dp_documentos: 'documentos declaração informe rendimentos',
      };
      if (intentTopics[context.lastIntent]) {
        parts.push(intentTopics[context.lastIntent]);
      }
    }

    const recentUserMsgs = (context.messageHistory || [])
      .filter(m => m.role === 'user')
      .slice(-2)
      .map(m => m.content);

    if (recentUserMsgs.length > 1) {
      parts.push(recentUserMsgs[recentUserMsgs.length - 2]);
    }

    return parts.join(' ');
  }

  private async analyzeImage(
    tenantId: string,
    mediaPath: string,
    mediaType?: string,
  ): Promise<{ enrichedText: string; documentType: string; description: string; routingSuggestion: string } | null> {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { googleApiKey: true },
    });
    const googleApiKey = decryptIfNeeded(tenant?.googleApiKey) || process.env.GOOGLE_API_KEY;

    if (!visionService.isAvailable(googleApiKey)) {
      return null;
    }

    try {
      const doc = await visionService.classifyRhDocument(mediaPath, mediaType, googleApiKey || undefined);
      telosLogger.info({
        mediaPath,
        documentType: doc.documentType,
        confidence: doc.confidence,
        routingSuggestion: doc.routingSuggestion,
      }, 'Telos image classified via Vision');

      const classLabels: Record<string, string> = {
        atestado: 'Atestado Médico (→ Ponto & Atestado)',
        declaracao_comparecimento: 'Declaração de Comparecimento (→ Ponto & Atestado)',
        comprovante_pagamento: 'Comprovante de Pagamento',
        holerite: 'Holerite/Contracheque (→ Folha de Pagamento)',
        rg_ctps: 'Documento de Identidade/CTPS (→ Admissão)',
        documento_assinado: 'Documento Assinado',
        documento_rescisao: 'Documento Rescisório (→ Rescisão)',
        declaracao: 'Declaração',
        exame_admissional: 'Exame Admissional (→ Admissão)',
        outro: 'Documento',
      };
      const label = classLabels[doc.documentType] || 'Documento';

      const extractedPart = doc.extractedText ? `\nConteúdo extraído: ${doc.extractedText}` : '';
      return {
        enrichedText: `[Cliente enviou ${mediaType === 'document' ? 'documento' : 'imagem'}: ${label} — ${doc.description}. Sugestão de roteamento: ${doc.routingSuggestion}. Confiança: ${doc.confidence}]${extractedPart}`,
        documentType: doc.documentType,
        description: doc.description,
        routingSuggestion: doc.routingSuggestion,
      };
    } catch (err: any) {
      telosLogger.warn({ mediaPath, error: err.message }, 'Image analysis failed');
      return null;
    }
  }

  private async keywordFallback(
    tenantId: string,
    contactId: string,
    message: string,
    customerName: string,
    context: TelosContext,
    hasMedia: boolean,
    mediaPath?: string,
    mediaType?: string,
    analysis?: ReturnType<typeof analyzeUserMessage>,
  ): Promise<TelosTriageResult> {
    if (!analysis) analysis = analyzeUserMessage(message, context);
    const lower = message.toLowerCase();

    if (analysis.isGreeting) {
      return buildOutput(
        `Oi, ${customerName}! No que posso te ajudar hoje?`,
        'AWAITING_INTENT',
      );
    }

    if (analysis.isThankYou) {
      return buildOutput(
        'De nada! Se precisar de mais alguma coisa, é só chamar.',
        'AWAITING_INTENT',
      );
    }

    const foraEscopoKeywords = ['vaga', 'currículo', 'curriculo', 'candidato', 'processo seletivo', 'proposta comercial', 'cotação', 'cotacao', 'parceria', 'orçamento', 'orcamento'];
    const hasEmprego = lower.includes('emprego') && !lower.includes('seguro desemprego') && !lower.includes('seguro-desemprego');
    if (hasEmprego || foraEscopoKeywords.some(kw => lower.includes(kw))) {
      return buildOutput(
        'Oi! Esse canal é exclusivo pra colaboradores das empresas atendidas pela Telos. Pra assuntos comerciais, propostas ou vagas, entre em contato pelo nosso site ou e-mail comercial. Posso te ajudar com algo mais?',
        'AWAITING_INTENT',
        { detectedIntent: 'fora_de_escopo' },
      );
    }

    const conversationalKeywordRoutes: { keywords: string[]; deptNames: string[]; intent: string; canOrient: string; forceState?: string }[] = [
      { keywords: ['licença maternidade', 'licenca maternidade', 'licença paternidade', 'licenca paternidade'],
        deptNames: ['Ponto & Atestado', 'Geral DP'], intent: 'dp_licenca',
        canOrient: 'Licença maternidade são 120 ou 180 dias (empresa cidadã). Paternidade são 5 ou 20 dias. Posso te dar mais detalhes se precisar!' },
      { keywords: ['atestado', 'atestado médico', 'atestado medico', 'cid', 'declaração de comparecimento', 'declaracao de comparecimento'],
        deptNames: ['Ponto & Atestado', 'Geral DP'], intent: 'dp_atestado',
        canOrient: 'Sobre atestados: o importante é que tenha o CID. Declaração de comparecimento abona só as horas, não o dia todo. Quer saber mais sobre como enviar?' },
      { keywords: ['ponto', 'banco de horas', 'hora extra', 'jornada', 'espelho de ponto', 'ajuste de ponto'],
        deptNames: ['Ponto & Atestado', 'Geral DP'], intent: 'dp_ponto',
        canOrient: 'Banco de horas funciona como compensação — horas extras viram folgas. O prazo de compensação geralmente é de 6 meses. Quer saber mais detalhes?' },
      { keywords: ['férias', 'ferias', 'período aquisitivo', 'periodo aquisitivo', 'abono pecuniário', 'abono pecuniario'],
        deptNames: ['Férias', 'Geral DP'], intent: 'dp_ferias',
        canOrient: 'Férias podem ser divididas em até 3 períodos (mínimo 14 dias no primeiro e 5 nos outros). Você pode "vender" 1/3 das férias (abono pecuniário). Quer saber mais?' },
      { keywords: ['benefício', 'beneficio', 'vale transporte', 'vt', 'vale refeição', 'vr', 'vale alimentação', 'vale alimentacao', 'vale', 'plano de saúde', 'plano de saude', 'gympass', 'seguro vida', 'cesta básica', 'cesta basica', 'odonto'],
        deptNames: ['Benefícios', 'Geral DP'], intent: 'dp_beneficios',
        canOrient: 'Temos VR, VT (desconto de 6% do salário), plano de saúde, odontológico, Gympass/Wellhub e seguro vida. Qual deles você quer saber mais?' },
      { keywords: ['holerite', 'contracheque', 'folha de pagamento', 'adicional noturno', 'desconto', 'salário', 'salario', '13'],
        deptNames: ['Folha de Pagamento', 'Geral DP'], intent: 'dp_holerite',
        canOrient: 'Posso te orientar sobre como funciona o holerite, descontos, adicional noturno (20%), ou 13º salário. O que precisa saber?' },
      { keywords: ['rescisão', 'rescisao', 'demissão', 'demissao', 'desligamento', 'aviso prévio', 'aviso previo', 'término de contrato', 'termino de contrato'],
        deptNames: ['Rescisão', 'Geral DP'], intent: 'dp_rescisao',
        canOrient: 'Para temporários, a rescisão pode ser por término do contrato ou rescisão antecipada. O processo na Telos tem 4 etapas: apuração do ponto, cálculo, homologação e pagamento. Posso explicar cada etapa se quiser.',
        forceState: 'DP_RESCISAO' },
      { keywords: ['admissão', 'admissao', 'contratação', 'contratacao', 'exame admissional', 'documentos admissão', 'documentos admissao'],
        deptNames: ['Admissão', 'Geral DP'], intent: 'dp_admissao',
        canOrient: 'Pra admissão você precisa de RG, CPF, CTPS, comprovante de residência, PIS, foto 3x4 e dados bancários. Precisa de mais detalhes sobre algo?' },
      { keywords: ['financeiro', 'nota fiscal', 'boleto', 'fatura', 'cobrança', 'cobranca'],
        deptNames: ['Financeiro'], intent: 'financeiro',
        canOrient: '' },
      { keywords: ['seguro desemprego', 'seguro-desemprego'],
        deptNames: ['Geral DP'], intent: 'dp_doc_seguro_desemprego',
        canOrient: 'Sobre o seguro desemprego, o DP da Telos cuida de todo o processo. Posso acionar a equipe pra te ajudar?',
        forceState: undefined },
      { keywords: ['fgts', 'extrato fgts', 'saque fgts'],
        deptNames: ['Geral DP'], intent: 'dp_doc_fgts',
        canOrient: 'Sobre o FGTS, o DP da Telos cuida de todo o processo. Posso acionar a equipe?',
        forceState: undefined },
      { keywords: ['informe de rendimentos', 'informe rendimentos', 'imposto de renda', 'declaração ir', 'declaracao ir'],
        deptNames: ['Geral DP', 'Folha de Pagamento'], intent: 'dp_doc_informe_rendimentos',
        canOrient: 'O informe de rendimentos é disponibilizado anualmente pelo DP. Posso acionar a equipe pra te enviar?' },
    ];

    for (const route of conversationalKeywordRoutes) {
      if (route.keywords.some(kw => lower.includes(kw))) {
        if (route.forceState === 'DP_RESCISAO') {
          return buildOutput(
            'Sobre a rescisão — o ponto do colaborador no Nexti já tá fechado?',
            'DP_RESCISAO',
            { detectedIntent: route.intent },
          );
        }

        if (route.canOrient && !analysis.hasActionVerb && !analysis.requestsSpecificData) {
          return buildOutput(
            route.canOrient,
            'AWAITING_INTENT',
            { detectedIntent: route.intent },
          );
        }

        const dept = await findBestDepartment(tenantId, route.deptNames);
        return buildOutput(
          `Entendi, ${customerName}! Deixa comigo que já vou cuidar disso.`,
          'ROUTED',
          {
            shouldTransfer: true,
            departmentId: dept?.id,
            departmentName: dept?.name || route.deptNames[0],
            detectedIntent: route.intent,
          },
        );
      }
    }

    context.consecutiveUnclear = (context.consecutiveUnclear || 0) + 1;

    if ((context.consecutiveUnclear || 0) >= 3) {
      context.consecutiveUnclear = 0;
      const fallbackDept = await findBestDepartment(tenantId, ['Geral DP']);
      return buildOutput(
        `${customerName}, deixa eu acionar alguém que vai poder te ajudar melhor com isso.`,
        'HUMAN_HANDOFF',
        {
          shouldTransfer: true,
          departmentId: fallbackDept?.id,
          departmentName: fallbackDept?.name || 'Geral DP',
          detectedIntent: 'atendente_humano',
        },
      );
    }

    return buildOutput(
      `${customerName}, pode me dar mais detalhes sobre o que precisa? Assim consigo te ajudar melhor.`,
      'AWAITING_INTENT',
    );
  }

  private isTopicChange(message: string, currentState: string): boolean {
    const lower = message.toLowerCase();
    const rescisaoKeywords = ['rescisão', 'rescisao', 'demissão', 'demissao', 'desligamento', 'ponto', 'nexti', 'fechado', 'aberto', 'sim', 'não', 'nao', 'voltar'];
    if (currentState === 'DP_RESCISAO') {
      if (rescisaoKeywords.some(kw => lower.includes(kw))) return false;
      if (/^\d$/.test(lower.trim())) return false;
    }

    const topicKeywords = [
      'férias', 'ferias', 'holerite', 'salário', 'salario', 'benefício', 'beneficio',
      'atestado', 'vaga', 'emprego', 'admissão', 'admissao', 'nota fiscal',
      'plano de saúde', 'plano de saude', 'vale', 'gympass', 'licença', 'licenca',
      'folha', 'contracheque', 'currículo', 'curriculo', 'proposta', 'contrato',
    ];
    return topicKeywords.some(kw => lower.includes(kw));
  }

  private async handleDpRescisao(
    tenantId: string,
    contactId: string,
    message: string,
    context: TelosContext,
  ): Promise<TelosTriageResult> {
    const lower = message.toLowerCase().trim();
    const numChoice = parseInt(lower, 10);

    if (lower === 'voltar') {
      return buildOutput(
        'Tá bom! No que posso te ajudar?',
        'AWAITING_INTENT',
      );
    }

    if (this.isTopicChange(message, 'DP_RESCISAO')) {
      const customerName = (await prisma.contact.findUnique({ where: { id: contactId }, select: { pushName: true, name: true } }))?.pushName || 'cliente';
      return this.handleLLMTriage(tenantId, contactId, message, customerName, context, false, undefined, undefined, 'AWAITING_INTENT');
    }

    if (numChoice === 1 || lower.includes('sim') || lower.includes('fechado')) {
      context.pontoStatus = 'fechado';
      const dept = await findBestDepartment(tenantId, ['Rescisão', 'Rescisao', 'Geral DP']);
      return buildOutput(
        'Beleza, ponto fechado. Já vou dar andamento no processo de rescisão.',
        'ROUTED',
        { shouldTransfer: true, departmentId: dept?.id, departmentName: dept?.name || 'Rescisão', detectedIntent: 'dp_rescisao_kit' },
      );
    }

    if (numChoice === 2 || lower.includes('não') || lower.includes('nao') || lower.includes('aberto')) {
      context.pontoStatus = 'aberto';
      context.rescisaoBlocked = true;
      const deptPonto = await findBestDepartment(tenantId, ['Ponto & Atestado', 'Ponto', 'Geral DP']);
      return buildOutput(
        'Ah, então precisa fechar o ponto no Nexti primeiro. Sem isso não tem como dar entrada na rescisão. Vou acionar quem cuida disso pra liberar o mais rápido possível.',
        'ROUTED',
        {
          shouldTransfer: true,
          departmentId: deptPonto?.id,
          departmentName: deptPonto?.name || 'Ponto & Atestado',
          detectedIntent: 'dp_rescisao_bloqueada_ponto',
          ticketData: { rescisaoBlocked: true, reason: 'ponto_aberto' },
        },
      );
    }

    if (numChoice === 3 || lower.includes('não sei') || lower.includes('nao sei')) {
      const deptPonto = await findBestDepartment(tenantId, ['Ponto & Atestado', 'Ponto', 'Geral DP']);
      return buildOutput(
        'Sem problema, vou pedir pra verificarem a situação do ponto. Se tiver tudo certo, já segue pra rescisão direto.',
        'ROUTED',
        { shouldTransfer: true, departmentId: deptPonto?.id, departmentName: deptPonto?.name || 'Ponto & Atestado', detectedIntent: 'dp_rescisao_verificar_ponto' },
      );
    }

    return buildOutput(
      'O ponto do colaborador no Nexti tá fechado, aberto, ou você não sabe?',
      'DP_RESCISAO',
    );
  }

}

export const telosTriageService = new TelosTriageService();
