import { prisma } from '../lib/prisma';
import logger from '../lib/logger';

const cwLogger = logger.child({ service: 'conversation-window' });

const WINDOW_DURATION_MS = 24 * 60 * 60 * 1000;
const WINDOW_BUFFER_MS = 60 * 60 * 1000;

export interface ConversationWindowStatus {
  isOpen: boolean;
  lastInboundAt: Date | null;
  expiresAt: Date | null;
  remainingMs: number;
  requiresTemplate: boolean;
}

class ConversationWindowService {
  async checkWindow(contactId: string): Promise<ConversationWindowStatus> {
    try {
      const contact = await prisma.contact.findUnique({
        where: { id: contactId },
        select: { lastMessageAt: true, conversationState: true },
      });

      if (!contact || !contact.lastMessageAt) {
        return {
          isOpen: false,
          lastInboundAt: null,
          expiresAt: null,
          remainingMs: 0,
          requiresTemplate: true,
        };
      }

      const lastInbound = new Date(contact.lastMessageAt);
      const expiresAt = new Date(lastInbound.getTime() + WINDOW_DURATION_MS);
      const now = Date.now();
      const remainingMs = Math.max(0, expiresAt.getTime() - now);
      const isOpen = remainingMs > 0;
      const isNearExpiry = remainingMs > 0 && remainingMs < WINDOW_BUFFER_MS;

      return {
        isOpen,
        lastInboundAt: lastInbound,
        expiresAt,
        remainingMs,
        requiresTemplate: !isOpen,
      };
    } catch (error: any) {
      cwLogger.error({ contactId, error: error.message }, 'Failed to check conversation window');
      return {
        isOpen: true,
        lastInboundAt: null,
        expiresAt: null,
        remainingMs: WINDOW_DURATION_MS,
        requiresTemplate: false,
      };
    }
  }

  async getTemplateFallbackMessage(tenantId: string, purpose: string): Promise<{
    templateName: string;
    languageCode: string;
    components: any[];
  } | null> {
    try {
      const config = await prisma.botConfig.findUnique({
        where: { tenantId },
      });

      const templates: Record<string, { name: string; language: string }> = {
        followup: {
          name: config?.followupTemplateName || 'followup_reminder',
          language: 'pt_BR',
        },
        reengagement: {
          name: config?.reengagementTemplateName || 'hello_world',
          language: 'pt_BR',
        },
        payment: {
          name: config?.paymentTemplateName || 'payment_reminder',
          language: 'pt_BR',
        },
        default: {
          name: 'hello_world',
          language: 'pt_BR',
        },
      };

      const template = templates[purpose] || templates.default;
      return {
        templateName: template.name,
        languageCode: template.language,
        components: [],
      };
    } catch (error: any) {
      cwLogger.error({ tenantId, purpose, error: error.message }, 'Failed to get template fallback');
      return null;
    }
  }

  async logWindowExpiry(contactId: string, tenantId: string): Promise<void> {
    try {
      await prisma.message.create({
        data: {
          id: `window_expired_${contactId}_${Date.now()}`,
          tenantId,
          contactId,
          content: '[Sistema] Janela de conversa de 24h expirou. Mensagens proativas requerem template aprovado pelo Meta.',
          type: 'system',
          timestamp: new Date(),
          status: 'read',
          senderId: null,
        },
      });
    } catch {}
  }
}

export const conversationWindowService = new ConversationWindowService();
