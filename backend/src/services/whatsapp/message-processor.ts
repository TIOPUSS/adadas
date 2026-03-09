import { prisma } from '../../lib/prisma';
import { triageBotService } from '../triage-bot.service';
import { rhGreetingService } from '../rh-greeting.service';
import { telosTriageService, TELOS_TENANT_ID as IMPORTED_TELOS_TENANT_ID } from '../telos-triage.service';
import { visionService } from '../vision.service';
import { transcribeAudio } from '../audio-transcription.service';
import { getLLMProvider } from '../llm';
import { decryptIfNeeded } from '../../lib/crypto';
import { recordConversationBilling } from '../conversation-billing.service';
import logger from '../../lib/logger';
import type { NormalizedMessage, WhatsAppProvider } from './types';

const processorLogger = logger.child({ service: 'message-processor' });

// Per-contact rate limiting to prevent "denial of wallet" LLM attacks
const MAX_MESSAGES_PER_MINUTE = parseInt(process.env.MAX_INBOUND_PER_CONTACT_PER_MIN || '15', 10);
const contactMessageCounts = new Map<string, { count: number; windowStart: number }>();

function isContactRateLimited(tenantId: string, remoteJid: string): boolean {
  const key = `${tenantId}:${remoteJid}`;
  const now = Date.now();
  const windowMs = 60_000;
  const entry = contactMessageCounts.get(key);
  if (!entry || now - entry.windowStart > windowMs) {
    contactMessageCounts.set(key, { count: 1, windowStart: now });
    return false;
  }
  entry.count++;
  if (entry.count > MAX_MESSAGES_PER_MINUTE) {
    processorLogger.warn({ tenantId, remoteJid, count: entry.count }, 'Contact rate limited — skipping bot processing');
    return true;
  }
  return false;
}

// Periodically clean up stale entries (every 5 minutes)
setInterval(() => {
  const cutoff = Date.now() - 120_000;
  for (const [key, entry] of contactMessageCounts.entries()) {
    if (entry.windowStart < cutoff) contactMessageCounts.delete(key);
  }
}, 300_000).unref();

const COMMERCIAL_STATES = [
  'COMMERCIAL_START', 'ASKING_FORMULA', 'AWAITING_RECIPE',
  'SUGGESTING_WITHOUT_RECIPE', 'VALIDATING_RECIPE', 'EXTRACTING_COMPOUNDS', 'FETCHING_PRICES',
  'PRESENTING_QUOTE', 'QUOTE_FOLLOWUP', 'COMMERCIAL_HANDOFF',
  'QUOTE_REVIEW', 'COMPETITOR_HANDOFF', 'DISCOUNT_OFFERED',
  'UPSELL_OFFERED', 'DELIVERY_METHOD', 'DELIVERY_ADDRESS',
  'DELIVERY_FEE_CONFIRM', 'PAYMENT_OPTIONS', 'PAYMENT_PENDING',
  'PAYMENT_LINK_SENT', 'PAYMENT_FOLLOWUP', 'CONFIRMING_DELIVERY_ADDRESS',
  'ORDER_CONFIRMED', 'POST_SALE',
];

function isCommercialState(state: string): boolean {
  return COMMERCIAL_STATES.includes(state);
}

const TELOS_TENANT_ID = IMPORTED_TELOS_TENANT_ID;
const TELOS_STATES = [
  'INICIO', 'DEPARTAMENTO_PESSOAL', 'DP_PONTO', 'DP_RESCISAO',
  'DP_DOCUMENTOS', 'DP_DOCUMENTOS_VINCULO', 'FINANCEIRO_PAGAMENTOS',
  'IMAGEM', 'VALIDAR_SOLUCAO',
  'TELOS_AWAITING_COMPANY_TYPE', 'TELOS_AWAITING_CPF', 'TELOS_AWAITING_COMPANY_NAME',
  'AWAITING_INTENT',
];

function isTelosState(state: string): boolean {
  return TELOS_STATES.includes(state);
}

export async function persistInboundMessage(
  normalized: NormalizedMessage,
  pushName: string | undefined,
  tenantId: string,
  senderUserId?: string,
): Promise<{ contactId: string; isFirstMessage: boolean }> {
  const jid = normalized.key.remoteJid;
  if (!jid || jid.includes('status@broadcast')) {
    return { contactId: '', isFirstMessage: false };
  }

  const phoneNumber = jid.split('@')[0];
  const existingContact = await prisma.contact.findUnique({
    where: { tenantId_remoteJid: { tenantId, remoteJid: jid } },
  });
  const isFirstMessage = !existingContact;

  const contact = await prisma.contact.upsert({
    where: { tenantId_remoteJid: { tenantId, remoteJid: jid } },
    update: {
      ...(pushName ? { pushName, name: existingContact?.name || pushName } : {}),
      lastMessageAt: new Date(normalized.messageTimestamp * 1000),
    },
    create: {
      tenantId,
      remoteJid: jid,
      name: pushName || phoneNumber,
      pushName: pushName || phoneNumber,
      lastMessageAt: new Date(normalized.messageTimestamp * 1000),
    },
  });

  if (isFirstMessage) {
    await prisma.message.upsert({
      where: { id: `system_history_${contact.id}` },
      update: {},
      create: {
        id: `system_history_${contact.id}`,
        tenantId,
        content: 'Inicio do historico. Mensagens anteriores nao estao disponiveis.',
        type: 'system',
        timestamp: new Date(normalized.messageTimestamp * 1000 - 1000),
        senderId: null,
        contactId: contact.id,
        status: 'read',
      },
    }).catch(() => {});
  }

  if (!normalized.key.fromMe) {
    const prevLastMessage = existingContact?.lastMessageAt || null;
    recordConversationBilling(tenantId, contact.id, prevLastMessage)
        .catch(e => processorLogger.error({ error: e.message }, 'Conversation billing error'));
  }

  let content = '';
  const msg = normalized.message;
  if (msg.conversation) content = msg.conversation;
  else if (msg.extendedTextMessage?.text) content = msg.extendedTextMessage.text;
  else if (msg.imageMessage?.caption) content = msg.imageMessage.caption;
  else if (msg.videoMessage?.caption) content = msg.videoMessage.caption;
  else if (msg.documentMessage?.title) content = msg.documentMessage.title;
  else if (normalized.virtualMedia?.url) content = normalized.virtualMedia.url;
  else content = '[Midia/Outro]';

  const type = normalized.virtualMedia ? normalized.virtualMedia.type : 'text';

  await prisma.message.upsert({
    where: { id: normalized.key.id },
    update: {
      status: normalized.status === 4 ? 'read' : normalized.status === 3 ? 'delivered' : 'sent',
      mediaUrl: normalized.virtualMedia?.url || null,
      mediaType: normalized.virtualMedia?.mimetype || null,
      content: String(content),
    },
    create: {
      id: normalized.key.id,
      tenantId,
      content: String(content),
      type,
      timestamp: new Date(normalized.messageTimestamp * 1000),
      senderId: normalized.key.fromMe && senderUserId ? senderUserId : null,
      contactId: contact.id,
      mediaType: normalized.virtualMedia?.mimetype || null,
      mediaUrl: normalized.virtualMedia?.url || null,
      status: 'sent',
      isFromMe: normalized.key.fromMe ?? false,
    },
  });

  await prisma.contact.update({
    where: { id: contact.id },
    data: {
      lastMessageAt: new Date(normalized.messageTimestamp * 1000),
      unreadCount: normalized.key.fromMe ? undefined : { increment: 1 },
    },
  });

  return { contactId: contact.id, isFirstMessage };
}

function readingDelayMs(text: string): number {
  const words = text.split(/\s+/).length;
  return Math.min(2000, Math.max(800, words * 100));
}

function typingDelayMs(text: string): number {
  const chars = text.length;
  return Math.min(4000, Math.max(1200, chars * 30));
}

function splitBotResponse(text: string): string[] {
  const parts = text.split(/\n---\n|\n-{3,}\n/).map(p => p.trim()).filter(p => p.length > 0);
  if (parts.length > 1) return parts;
  return [text];
}

async function sendMultiPartWithRetry(
  provider: WhatsAppProvider,
  remoteJid: string,
  fullText: string,
  tenantId: string,
): Promise<void> {
  const parts = splitBotResponse(fullText);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i === 0) {
      await new Promise(resolve => setTimeout(resolve, readingDelayMs(part)));
    } else {
      await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 500));
    }
    if (provider.sendTypingIndicator) {
      await provider.sendTypingIndicator(remoteJid);
    }
    await new Promise(resolve => setTimeout(resolve, typingDelayMs(part)));
    await provider.sendTextMessage(remoteJid, part, undefined, tenantId);
  }
}

async function sendWithRetry(
  provider: WhatsAppProvider,
  remoteJid: string,
  text: string,
  tenantId: string,
  maxRetries = 2,
): Promise<void> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await new Promise(resolve => setTimeout(resolve, readingDelayMs(text)));
      if (provider.sendTypingIndicator) {
        await provider.sendTypingIndicator(remoteJid);
      }
      await new Promise(resolve => setTimeout(resolve, typingDelayMs(text)));
      await provider.sendTextMessage(remoteJid, text, undefined, tenantId);
      return;
    } catch (error: any) {
      processorLogger.warn({
        remoteJid,
        attempt: attempt + 1,
        maxRetries: maxRetries + 1,
        error: error.message,
      }, 'Send message failed, retrying');

      if (attempt === maxRetries) {
        const { messageQueue } = await import('../message-queue.service');
        if (messageQueue.isReady) {
          await messageQueue.enqueueOutboundRetry({
            tenantId,
            remoteJid,
            content: text,
            providerName: provider.providerName as 'meta' | 'baileys',
            retryCount: 0,
            maxRetries: 3,
          });
          processorLogger.info({ remoteJid }, 'Message queued for background retry');
        } else {
          processorLogger.error({ remoteJid, error: error.message }, 'Message delivery failed permanently (queue unavailable)');
        }
        return;
      }

      await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
}

async function handleBotProcessingError(
  tenantId: string,
  contactId: string,
  remoteJid: string,
  error: any,
  previousState: string,
  provider: WhatsAppProvider,
  io: any | null,
): Promise<void> {
  processorLogger.error({
    tenantId,
    contactId,
    remoteJid,
    previousState,
    error: error.message,
    stack: error.stack?.split('\n').slice(0, 3).join(' | '),
  }, 'Bot processing error - initiating recovery');

  try {
    await prisma.contact.update({
      where: { id: contactId },
      data: {
        conversationState: 'HUMAN_HANDOFF',
        isBotActive: false,
      },
    });

    await prisma.message.create({
      data: {
        id: `error_recovery_${contactId}_${Date.now()}`,
        tenantId,
        contactId,
        content: `[Sistema] Erro no processamento automático (estado: ${previousState}). Contato encaminhado para atendimento humano. Erro: ${error.message}`,
        type: 'system',
        timestamp: new Date(),
        status: 'read',
        senderId: null,
      },
    });

    if (io) {
      io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
        contactId,
        remoteJid,
        conversationState: 'HUMAN_HANDOFF',
        isBotActive: false,
        reason: 'error_recovery',
      });
    }

    try {
      await sendWithRetry(
        provider,
        remoteJid,
        'Desculpe, tive uma dificuldade técnica. Já estou transferindo você para um de nossos atendentes que poderá ajudá-lo. Aguarde um momento, por favor.',
        tenantId,
        1,
      );
    } catch {}

    processorLogger.info({ contactId, remoteJid, previousState }, 'Error recovery completed - contact moved to HUMAN_HANDOFF');
  } catch (recoveryError: any) {
    processorLogger.fatal({
      contactId,
      remoteJid,
      originalError: error.message,
      recoveryError: recoveryError.message,
    }, 'CRITICAL: Error recovery itself failed');
  }
}

export async function processInboundTriage(
  tenantId: string,
  remoteJid: string,
  messageText: string,
  normalized: NormalizedMessage,
  provider: WhatsAppProvider,
  io: any | null,
): Promise<void> {
  // Per-contact rate limiting — protects against "denial of wallet" flooding
  if (isContactRateLimited(tenantId, remoteJid)) return;

  const contact = await prisma.contact.findUnique({
    where: { tenantId_remoteJid: { tenantId, remoteJid } },
    select: {
      id: true,
      isBotActive: true,
      conversationState: true,
      assignedUserId: true,
      departmentId: true,
    },
  });

  if (!contact) return;

  if (contact.assignedUserId && !contact.isBotActive) {
    processorLogger.debug({ remoteJid }, 'Contact assigned to human, skipping bot');
    return;
  }

  if (contact.conversationState === 'HUMAN_HANDOFF' && !contact.isBotActive) return;
  if (contact.conversationState === 'COMMERCIAL_HANDOFF' && !contact.isBotActive) return;
  if (contact.conversationState === 'ROUTED' && contact.departmentId && !contact.isBotActive) return;

  const botConfig = await prisma.botConfig.findUnique({ where: { tenantId } });
  if (botConfig && !botConfig.enabled) {
    processorLogger.debug({ tenantId }, 'Bot disabled for tenant');
    return;
  }

  const mediaPath = normalized.virtualMedia?.url;
  const mediaType = normalized.virtualMedia?.type;
  const currentState = contact.conversationState || 'IDLE';

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { tenantType: true, name: true, groqApiKey: true, googleApiKey: true, openaiApiKey: true, llmProvider: true, llmFallback: true, isTrial: true, planExpiresAt: true },
  });

  if (tenant?.isTrial && tenant.planExpiresAt && new Date(tenant.planExpiresAt) <= new Date()) {
    processorLogger.info({ tenantId }, 'Trial expired, sending expiration message');
    await provider.sendTextMessage(
      remoteJid,
      '⏳ O período de teste gratuito desta empresa expirou. Para continuar usando o atendimento inteligente, entre em contato com a equipe Acelera CRM para ativar seu plano.'
    );
    return;
  }

  if (mediaType === 'audio' && mediaPath) {
    const originalText = messageText;
    try {
      const transcription = await transcribeAudio(mediaPath, {
        googleApiKey: tenant?.googleApiKey,
        groqApiKey: tenant?.groqApiKey,
        openaiApiKey: tenant?.openaiApiKey,
      });

      if (transcription && transcription.text.trim()) {
        processorLogger.info({
          remoteJid,
          provider: transcription.provider,
          textLength: transcription.text.length,
          duration: transcription.duration,
        }, 'Audio transcribed successfully');

        messageText = transcription.text.trim();

        await prisma.message.updateMany({
          where: {
            contactId: contact.id,
            mediaUrl: mediaPath,
          },
          data: {
            content: `🎙️ ${messageText}`,
          },
        });

        if (io) {
          io.to(`tenant:${tenantId}`).emit('audio_transcribed', {
            contactId: contact.id,
            remoteJid,
            mediaUrl: mediaPath,
            transcription: messageText,
            provider: transcription.provider,
            duration: transcription.duration,
          });
        }
      } else {
        processorLogger.warn({ remoteJid }, 'Audio transcription returned empty');
        messageText = '[audioMessage]';
      }
    } catch (err: any) {
      processorLogger.warn({ remoteJid, error: err.message }, 'Audio transcription failed');
      messageText = '[audioMessage]';
    }
  }

  const isRhTenant = tenant?.tenantType === 'rh';
  const isTelosTenant = tenantId === TELOS_TENANT_ID;

  if (isRhTenant && !isTelosTenant) {
    const RH_STATES = ['RH_AWAITING_CATEGORY', 'RH_AWAITING_COMPANY'];
    const hasMedia = mediaPath && (mediaType === 'image' || mediaType === 'document');

    try {
      if (currentState === 'IDLE') {
        if (hasMedia && mediaType === 'image') {
          const googleApiKey = decryptIfNeeded(tenant?.googleApiKey) || process.env.GOOGLE_API_KEY;
          if (visionService.isAvailable(googleApiKey)) {
            try {
              const doc = await visionService.classifyRhDocument(mediaPath!, mediaType, googleApiKey || undefined);
              const enrichedText = `[Documento: ${doc.documentType} — ${doc.description}] ${messageText}`;
              const pushName = normalized.pushName;
              const result = await triageBotService.processMessage(
                tenantId, contact.id, enrichedText, pushName, mediaPath, mediaType,
              );
              if (result.response) {
                await sendMultiPartWithRetry(provider, remoteJid, result.response, tenantId);
              }
              if (result.shouldTransfer) {
                const handoffMsg = 'Vou te direcionar para o departamento responsável, tá? Logo logo alguém da equipe vai te atender. 😊';
                await sendWithRetry(provider, remoteJid, handoffMsg, tenantId);
                if (io) {
                  io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
                    contactId: contact.id,
                    remoteJid,
                    conversationState: result.newState || 'ROUTED',
                    isBotActive: false,
                    departmentId: result.departmentId,
                  });
                }
              }
              processorLogger.info({ remoteJid, documentType: doc.documentType }, 'RH document classified and routed');
              return;
            } catch (err: any) {
              processorLogger.warn({ error: err.message }, 'RH document classification failed, sending greeting');
            }
          }
        }

        await rhGreetingService.sendInitialGreeting(
          tenantId,
          { id: contact.id, remoteJid },
          provider,
          { name: tenant?.name || 'Empresa' },
        );
        return;
      }

      if (currentState === 'RH_AWAITING_CATEGORY') {
        const choice = rhGreetingService.resolveRhCategory(messageText);

        if (choice === 'employee') {
          await rhGreetingService.askCompany(
            { id: contact.id, remoteJid },
            provider,
            tenantId,
          );
          return;
        }

        if (choice === 'candidate') {
          const recruitDept = await prisma.department.findFirst({
            where: {
              tenantId,
              OR: [
                { name: { contains: 'R&S', mode: 'insensitive' } },
                { name: { contains: 'Recrutamento', mode: 'insensitive' } },
              ],
            },
          });

          await prisma.contact.update({
            where: { id: contact.id },
            data: {
              conversationState: 'ROUTED',
              isBotActive: false,
              status: 'human',
              departmentId: recruitDept?.id || null,
              detectedIntent: 'recrutamento',
            },
          });

          const transferMsg = recruitDept
            ? `Vou transferir você para nosso setor de ${recruitDept.name}. Aguarde um momento!`
            : 'Vou transferir você para nossa equipe de recrutamento. Aguarde um momento!';
          await sendWithRetry(provider, remoteJid, transferMsg, tenantId);

          if (io) {
            io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
              contactId: contact.id,
              remoteJid,
              conversationState: 'ROUTED',
              isBotActive: false,
              departmentId: recruitDept?.id || null,
            });
          }
          processorLogger.info({ remoteJid, department: recruitDept?.name || 'recrutamento' }, 'RH candidate routed');
          return;
        }

        await prisma.contact.update({
          where: { id: contact.id },
          data: { conversationState: 'IDLE' },
        });

        const pushName = normalized.pushName;
        const result = await triageBotService.processMessage(
          tenantId, contact.id, messageText, pushName, mediaPath, mediaType,
        );
        if (result.response) {
          await sendMultiPartWithRetry(provider, remoteJid, result.response, tenantId);
        }
        if (result.shouldTransfer) {
          const handoffMsg = 'Vou te direcionar para o departamento responsável, tá? Logo logo alguém da equipe vai te atender. 😊';
          await sendWithRetry(provider, remoteJid, handoffMsg, tenantId);
          if (io) {
            io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
              contactId: contact.id,
              remoteJid,
              conversationState: result.newState || 'ROUTED',
              isBotActive: false,
              departmentId: result.departmentId,
            });
          }
        }
        processorLogger.info({ remoteJid, intent: result.detectedIntent }, 'RH "other" routed via triage');
        return;
      }

      if (currentState === 'RH_AWAITING_COMPANY') {
        try {
          const apiKey = decryptIfNeeded(tenant?.groqApiKey);
          const llmProvider = getLLMProvider(apiKey || undefined);
          const match = await rhGreetingService.matchCompanyToDept(tenantId, messageText, llmProvider);

          if (match.departmentId) {
            const dept = await prisma.department.findUnique({
              where: { id: match.departmentId },
              select: { id: true, name: true },
            });

            await prisma.contact.update({
              where: { id: contact.id },
              data: {
                conversationState: 'ROUTED',
                isBotActive: false,
                status: 'human',
                departmentId: match.departmentId,
                detectedIntent: 'empresa_identificada',
              },
            });

            const transferMsg = `Entendi! Vou transferir você para o atendimento da ${dept?.name || 'empresa'}. Aguarde um momento.`;
            await sendWithRetry(provider, remoteJid, transferMsg, tenantId);

            if (io) {
              io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
                contactId: contact.id,
                remoteJid,
                conversationState: 'ROUTED',
                isBotActive: false,
                departmentId: match.departmentId,
              });
            }
            processorLogger.info({ remoteJid, department: dept?.name, confidence: match.confidence }, 'RH company matched');
          } else {
            await prisma.contact.update({
              where: { id: contact.id },
              data: { conversationState: 'IDLE' },
            });

            const pushName = normalized.pushName;
            const enrichedMsg = `[Empresa não identificada: "${messageText}"] ${messageText}`;
            const result = await triageBotService.processMessage(
              tenantId, contact.id, enrichedMsg, pushName,
            );
            if (result.response) {
              await sendMultiPartWithRetry(provider, remoteJid, result.response, tenantId);
            }
            if (result.shouldTransfer) {
              const handoffMsg = 'Vou te direcionar para o departamento responsável, tá? Logo logo alguém da equipe vai te atender. 😊';
              await sendWithRetry(provider, remoteJid, handoffMsg, tenantId);
              if (io) {
                io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
                  contactId: contact.id,
                  remoteJid,
                  conversationState: result.newState || 'ROUTED',
                  isBotActive: false,
                  departmentId: result.departmentId,
                });
              }
            }
            processorLogger.info({ remoteJid, userInput: messageText }, 'RH company not matched — fallback triage');
          }
        } catch (error: any) {
          await handleBotProcessingError(tenantId, contact.id, remoteJid, error, currentState, provider, io);
        }
        return;
      }

      if (hasMedia && mediaType === 'image') {
        const googleApiKey = decryptIfNeeded(tenant?.googleApiKey) || process.env.GOOGLE_API_KEY;
        if (visionService.isAvailable(googleApiKey)) {
          try {
            const doc = await visionService.classifyRhDocument(mediaPath!, mediaType, googleApiKey || undefined);
            messageText = `[Documento: ${doc.documentType} — ${doc.description}] ${messageText}`;
          } catch (err: any) {
            processorLogger.warn({ error: err.message }, 'RH document classification failed during active conversation');
          }
        }
      }

    } catch (error: any) {
      await handleBotProcessingError(tenantId, contact.id, remoteJid, error, currentState, provider, io);
      return;
    }
  }

  if (tenantId === TELOS_TENANT_ID && (isTelosState(currentState) || currentState === 'IDLE' || currentState === 'AWAITING_INTENT')) {
    try {
      if (currentState === 'IDLE') {
        await telosTriageService.sendInitialGreeting(
          tenantId,
          { id: contact.id, remoteJid },
          provider,
          normalized.pushName,
        );
        processorLogger.info({ remoteJid }, 'Telos initial greeting sent');
        return;
      }

      const telosResult = await telosTriageService.processMessage(
        tenantId,
        contact.id,
        messageText,
        normalized.pushName,
        mediaPath,
        mediaType,
      );

      if (telosResult.response) {
        await sendWithRetry(provider, remoteJid, telosResult.response, tenantId);
      }

      if (telosResult.shouldTransfer) {
        const handoffMsg = 'Vou te direcionar para o departamento responsável, tá? Logo logo alguém da equipe vai te atender. 😊';
        await sendWithRetry(provider, remoteJid, handoffMsg, tenantId);

        if (io) {
          io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
            contactId: contact.id,
            remoteJid,
            conversationState: telosResult.newState,
            isBotActive: false,
            departmentId: telosResult.departmentId,
          });
        }
      }

      processorLogger.info({
        remoteJid,
        state: telosResult.newState,
        intent: telosResult.detectedIntent,
        transferred: telosResult.shouldTransfer,
      }, 'Telos triage processed');
      return;
    } catch (error: any) {
      await handleBotProcessingError(tenantId, contact.id, remoteJid, error, currentState, provider, io);
      return;
    }
  }

  if (isCommercialState(currentState)) {
    try {
      const { commercialFlowService } = await import('../commercial-flow.service');

      const commercialResult = await commercialFlowService.processMessage(
        tenantId,
        contact.id,
        messageText,
        mediaPath,
        mediaType,
      );

      await sendWithRetry(provider, remoteJid, commercialResult.response, tenantId);

      if (commercialResult.shouldTransfer) {
        const handoffMsg = 'Vou te direcionar para o departamento responsável, tá? Logo logo alguém da equipe vai te atender. 😊';
        await sendWithRetry(provider, remoteJid, handoffMsg, tenantId);
        if (io) {
          io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
            contactId: contact.id,
            remoteJid,
            conversationState: commercialResult.newState,
            isBotActive: false,
          });
        }
        processorLogger.info({ remoteJid, state: commercialResult.newState }, 'Commercial handoff');
      } else {
        processorLogger.info({ remoteJid, state: commercialResult.newState }, 'Commercial flow processed');
      }
    } catch (error: any) {
      await handleBotProcessingError(tenantId, contact.id, remoteJid, error, currentState, provider, io);
    }
    return;
  }

  const hasMedia = mediaPath && (mediaType === 'image' || mediaType === 'document');
  if (!messageText.trim() && !hasMedia) return;

  try {
    const pushName = normalized.pushName;
    const result = await triageBotService.processMessage(
      tenantId, contact.id, messageText, pushName, mediaPath, mediaType,
    );

    if (result.newState === 'COMMERCIAL_START') {
      const { commercialFlowService } = await import('../commercial-flow.service');
      const triageMedia = (result as any).mediaPath || mediaPath;
      const triageMediaType = (result as any).mediaType || mediaType;

      const commercialResult = await commercialFlowService.processMessage(
        tenantId,
        contact.id,
        messageText,
        triageMedia,
        triageMediaType,
      );

      await sendWithRetry(provider, remoteJid, commercialResult.response, tenantId);
      processorLogger.info({
        remoteJid, state: commercialResult.newState,
        imageDetected: !!triageMedia,
      }, 'Triage -> Commercial (image-aware)');
      return;
    }

    if (result.response) {
      await sendMultiPartWithRetry(provider, remoteJid, result.response, tenantId);
    }

    if (result.shouldTransfer) {
      const handoffMsg = 'Vou te direcionar para o departamento responsável, tá? Logo logo alguém da equipe vai te atender. 😊';
      await sendWithRetry(provider, remoteJid, handoffMsg, tenantId);
      if (io) {
        io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
          contactId: contact.id,
          remoteJid,
          conversationState: result.newState || 'ROUTED',
          isBotActive: false,
          departmentId: result.departmentId,
        });
      }
      processorLogger.info({
        remoteJid,
        department: result.departmentName || 'human handoff',
        intent: result.detectedIntent,
      }, 'Triage routed');
    } else {
      processorLogger.info({
        remoteJid,
        state: result.newState,
        intent: result.detectedIntent || 'pending',
      }, 'Triage processed');
    }
  } catch (error: any) {
    await handleBotProcessingError(tenantId, contact.id, remoteJid, error, currentState, provider, io);
  }
}

export function extractMessageText(msg: any, normalized: NormalizedMessage): string {
  if (msg.conversation) return msg.conversation;
  if (msg.extendedTextMessage?.text) return msg.extendedTextMessage.text;
  if (msg.imageMessage?.caption) return msg.imageMessage.caption;
  if (msg.videoMessage?.caption) return msg.videoMessage.caption;
  if (msg.documentMessage?.title || msg.documentMessage?.fileName) {
    return msg.documentMessage.title || msg.documentMessage.fileName || '';
  }
  if (normalized.virtualMedia?.url) return normalized.virtualMedia.url;
  return '';
}
