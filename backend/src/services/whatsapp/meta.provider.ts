import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { prisma } from '../../lib/prisma';
import logger from '../../lib/logger';
import { persistInboundMessage, processInboundTriage, extractMessageText } from './message-processor';
import { decryptIfNeeded } from '../../lib/crypto';
import type {
  WhatsAppProvider,
  NormalizedMessage,
  ConnectionStatus,
  ConversationWindow,
  TemplateMessage,
  InteractiveButton,
  InteractiveListSection,
} from './types';

const metaLogger = logger.child({ service: 'whatsapp-meta' });

interface MetaMessagePayload {
  from: string;
  id: string;
  timestamp: string;
  type: string;
  text?: { body: string };
  image?: { id: string; mime_type: string; sha256: string; caption?: string };
  audio?: { id: string; mime_type: string; sha256: string };
  video?: { id: string; mime_type: string; sha256: string; caption?: string };
  document?: { id: string; mime_type: string; sha256: string; filename?: string; caption?: string };
  sticker?: { id: string; mime_type: string; sha256: string };
  contacts?: any[];
  location?: { latitude: number; longitude: number; name?: string; address?: string };
  button?: { text: string; payload: string };
  interactive?: any;
}

interface MetaWebhookEntry {
  id: string;
  changes: {
    value: {
      messaging_product: string;
      metadata: { display_phone_number: string; phone_number_id: string };
      contacts?: { profile: { name: string }; wa_id: string }[];
      messages?: MetaMessagePayload[];
      statuses?: { id: string; status: string; timestamp: string; recipient_id: string; errors?: any[] }[];
    };
    field: string;
  }[];
}

export class MetaWhatsAppProvider implements WhatsAppProvider {
  readonly providerName = 'meta' as const;
  private phoneNumberId: string;
  private accessToken: string;
  private verifyToken: string;
  private apiVersion = process.env.META_API_VERSION || 'v22.0';
  private baseUrl: string;
  private mediaDir = path.resolve(__dirname, '../../../public/media');
  private io: any = null;
  private connectionStatus: 'open' | 'close' | 'error' = 'close';
  private templates: TemplateMessage[] = [];
  private readonly MAX_RETRIES = 3;
  private readonly RETRY_DELAYS = [1000, 3000, 10000];
  private cachedTenantId: string | null = null;

  constructor() {
    this.phoneNumberId = process.env.META_PHONE_NUMBER_ID || '';
    this.accessToken = process.env.META_ACCESS_TOKEN || '';
    this.verifyToken = process.env.META_VERIFY_TOKEN || '';
    this.baseUrl = `https://graph.facebook.com/${this.apiVersion}`;

    if (!fs.existsSync(this.mediaDir)) {
      fs.mkdirSync(this.mediaDir, { recursive: true });
    }

    if (this.phoneNumberId && this.accessToken) {
      this.connectionStatus = 'open';
      metaLogger.info({ apiVersion: this.apiVersion }, 'WhatsApp Cloud API configured (global fallback)');
    } else {
      this.connectionStatus = 'open';
      metaLogger.info({ apiVersion: this.apiVersion }, 'WhatsApp Cloud API initialized (multi-tenant mode — credentials from database)');
    }
  }

  private async resolveTenantId(): Promise<string> {
    if (this.cachedTenantId) return this.cachedTenantId;
    const tenant = await prisma.tenant.findFirst({
      where: { active: true },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!tenant) throw new Error('Nenhum tenant ativo encontrado');
    this.cachedTenantId = tenant.id;
    return tenant.id;
  }

  private async resolveTenantByPhoneId(phoneNumberId: string): Promise<any> {
    if (phoneNumberId) {
      const tenant = await prisma.tenant.findFirst({
        where: { metaPhoneId: phoneNumberId, active: true },
        select: { id: true, metaAccessToken: true, metaPhoneId: true, metaWabaId: true, metaAppSecret: true, metaVerifyToken: true, groqApiKey: true, name: true },
      });
      if (tenant) return tenant;
    }
    metaLogger.warn({ phoneNumberId }, 'Webhook received for unknown phoneNumberId — discarding message');
    return null;
  }

  private getTenantCredentials(tenant: any): { accessToken: string; phoneNumberId: string; wabaId: string } {
    return {
      accessToken: decryptIfNeeded(tenant.metaAccessToken) || this.accessToken,
      phoneNumberId: tenant.metaPhoneId || this.phoneNumberId,
      wabaId: tenant.metaWabaId || process.env.META_WABA_ID || '',
    };
  }

  private async apiCallWithRetry<T>(method: 'get' | 'post', url: string, data?: any, config?: any): Promise<T> {
    let lastError: any;
    for (let attempt = 0; attempt < this.MAX_RETRIES; attempt++) {
      try {
        const response = method === 'get'
          ? await axios.get<T>(url, config)
          : await axios.post<T>(url, data, config);
        return response.data;
      } catch (error: any) {
        lastError = error;
        const status = error.response?.status;
        const errorData = error.response?.data?.error;

        if (status === 401) {
          metaLogger.error('Authentication failed - check META_ACCESS_TOKEN');
          throw error;
        }
        if (status === 400) {
          metaLogger.error({ msg: errorData?.message || error.message }, 'Bad request');
          throw error;
        }

        if (status === 429 || (errorData?.code === 4 || errorData?.code === 80007)) {
          const retryAfter = parseInt(error.response?.headers?.['retry-after'] || '0') * 1000;
          const delay = Math.max(retryAfter, this.RETRY_DELAYS[attempt] || 10000);
          metaLogger.warn({ attempt: attempt + 1, delay }, 'Rate limited, retrying');
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }

        if (status && status >= 500) {
          const delay = this.RETRY_DELAYS[attempt] || 10000;
          metaLogger.warn({ status, attempt: attempt + 1, delay }, 'Server error, retrying');
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }

        throw error;
      }
    }
    metaLogger.error('All retries exhausted');
    throw lastError;
  }

  setSocketIO(io: any): void {
    this.io = io;
  }

  getStatus(): ConnectionStatus {
    return {
      status: this.connectionStatus,
      qrCode: null,
      sync: { historyLoaded: true, chatCount: 0, messageCount: 0, lastUpdate: new Date() },
      provider: 'meta',
      configured: !!(this.phoneNumberId && this.accessToken),
    };
  }

  async getStatusForTenant(tenantId: string): Promise<ConnectionStatus> {
    try {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { metaAccessToken: true, metaPhoneId: true },
      });
      let hasToken = false;
      try {
        hasToken = !!(tenant?.metaAccessToken && decryptIfNeeded(tenant.metaAccessToken));
      } catch {
        metaLogger.warn({ tenantId }, 'Failed to decrypt tenant token for status check');
      }
      const hasPhone = !!(tenant?.metaPhoneId);
      const configured = hasToken && hasPhone;
      return {
        status: configured ? 'open' : 'close',
        qrCode: null,
        sync: { historyLoaded: true, chatCount: 0, messageCount: 0, lastUpdate: new Date() },
        provider: 'meta',
        configured,
      };
    } catch (err) {
      metaLogger.error({ tenantId, err }, 'Error checking tenant status');
      return {
        status: 'close',
        qrCode: null,
        provider: 'meta',
        configured: false,
      };
    }
  }

  async connect(): Promise<any> {
    if (this.phoneNumberId && this.accessToken) {
      this.connectionStatus = 'open';
      return { status: 'connected', provider: 'meta' };
    }
    return { status: 'not_configured', provider: 'meta' };
  }

  async connectForTenant(tenantId: string): Promise<any> {
    try {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { metaAccessToken: true, metaPhoneId: true },
      });
      let hasToken = false;
      try {
        hasToken = !!(tenant?.metaAccessToken && decryptIfNeeded(tenant.metaAccessToken));
      } catch {
        metaLogger.warn({ tenantId }, 'Failed to decrypt tenant token for connect');
      }
      const hasPhone = !!(tenant?.metaPhoneId);
      if (hasToken && hasPhone) {
        return { status: 'connected', provider: 'meta' };
      }
      return { status: 'not_configured', provider: 'meta' };
    } catch (err) {
      metaLogger.error({ tenantId, err }, 'Error connecting for tenant');
      return { status: 'error', provider: 'meta' };
    }
  }

  async logout(): Promise<void> {
    this.connectionStatus = 'close';
  }

  verifyWebhook(mode: string, token: string, challenge: string): string | null {
    if (mode === 'subscribe' && token === this.verifyToken) {
      metaLogger.info('Webhook verification successful');
      return challenge;
    }
    return null;
  }

  async handleWebhook(body: { object: string; entry: MetaWebhookEntry[] }): Promise<void> {
    if (body.object !== 'whatsapp_business_account') return;

    const { messageQueue } = await import('../message-queue.service');

    for (const entry of body.entry) {
      for (const change of entry.changes) {
        const value = change.value;
        const phoneNumberId = value.metadata?.phone_number_id || '';
        let tenant: any = null;
        let tenantCreds: { accessToken: string; phoneNumberId: string; wabaId: string } | null = null;

        try {
          tenant = await this.resolveTenantByPhoneId(phoneNumberId);
          if (tenant) tenantCreds = this.getTenantCredentials(tenant);
        } catch (err: any) {
          metaLogger.error({ phoneNumberId, error: err.message }, 'Failed to resolve tenant');
        }

        if (!tenant) {
          metaLogger.warn({ phoneNumberId }, 'No tenant matched — skipping all messages for this entry');
          continue;
        }

        if (value.messages) {
          for (const msg of value.messages) {
            try {
              const contactInfo = value.contacts?.find(c => c.wa_id === msg.from);
              const pushName = contactInfo?.profile?.name || msg.from;
              const normalized = await this.normalizeInboundMessage(msg, pushName, tenantCreds || undefined);

              let messageText = '';
              if (msg.type === 'text') messageText = msg.text?.body || '';
              else if (msg.type === 'interactive') messageText = msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || '';
              else if (msg.type === 'button') messageText = msg.button?.text || '';
              else if (msg.type === 'image' || msg.type === 'document') messageText = msg.image?.caption || msg.document?.filename || `[${msg.type}]`;
              else messageText = `[${msg.type}]`;

              const tenantId = tenant.id;

              // Meta-specific interactive handling needs to be done here or moved to a shared place.
              // For now, if it's interactive, we might want to handle it before enqueuing or as part of the job.
              // Let's keep interactive handling async too if possible, but handleInteractiveResponse currently 
              // sends messages back.
              if (msg.type === 'interactive') {
                await this.handleInteractiveResponse(msg, tenantId, tenantCreds || undefined);
              }

              await messageQueue.enqueueInbound({
                webhookMessageId: msg.id,
                tenantId,
                remoteJid: normalized.key.remoteJid,
                messageText,
                normalizedJson: JSON.stringify(normalized),
                pushName,
                providerName: 'meta',
                receivedAt: Date.now(),
              });
            } catch (msgError: any) {
              metaLogger.error({ msgId: msg.id, from: msg.from, error: msgError.message }, 'Failed to enqueue message');
            }
          }
        }

        if (value.statuses) {
          for (const status of value.statuses) {
            await this.handleStatusUpdate(status);
          }
        }
      }
    }
  }

  private async normalizeInboundMessage(msg: MetaMessagePayload, pushName: string, tenantCredentials?: { accessToken: string; phoneNumberId: string; wabaId: string }): Promise<NormalizedMessage> {
    const remoteJid = `${msg.from}@s.whatsapp.net`;
    const timestamp = parseInt(msg.timestamp);
    const mediaAccessToken = tenantCredentials?.accessToken || this.accessToken;

    let messageContent: any = {};
    let virtualMedia: NormalizedMessage['virtualMedia'] | undefined;

    switch (msg.type) {
      case 'text':
        messageContent = { conversation: msg.text?.body || '' };
        break;
      case 'image':
        if (msg.image) {
          const mediaResult = await this.downloadMedia(msg.image.id, msg.image.mime_type, msg.id, mediaAccessToken);
          messageContent = { imageMessage: { caption: msg.image.caption || '', mimetype: msg.image.mime_type } };
          if (mediaResult) virtualMedia = { url: mediaResult.localPath, type: 'image', mimetype: msg.image.mime_type, fileName: mediaResult.fileName };
        }
        break;
      case 'audio':
        if (msg.audio) {
          const mediaResult = await this.downloadMedia(msg.audio.id, msg.audio.mime_type, msg.id, mediaAccessToken);
          messageContent = { audioMessage: { mimetype: msg.audio.mime_type } };
          if (mediaResult) virtualMedia = { url: mediaResult.localPath, type: 'audio', mimetype: msg.audio.mime_type, fileName: mediaResult.fileName };
        }
        break;
      case 'video':
        if (msg.video) {
          const mediaResult = await this.downloadMedia(msg.video.id, msg.video.mime_type, msg.id, mediaAccessToken);
          messageContent = { videoMessage: { caption: msg.video.caption || '', mimetype: msg.video.mime_type } };
          if (mediaResult) virtualMedia = { url: mediaResult.localPath, type: 'video', mimetype: msg.video.mime_type, fileName: mediaResult.fileName };
        }
        break;
      case 'document':
        if (msg.document) {
          const mediaResult = await this.downloadMedia(msg.document.id, msg.document.mime_type, msg.id, mediaAccessToken);
          messageContent = { documentMessage: { title: msg.document.filename || 'Documento', fileName: msg.document.filename, mimetype: msg.document.mime_type } };
          if (mediaResult) virtualMedia = { url: mediaResult.localPath, type: 'document', mimetype: msg.document.mime_type, fileName: msg.document.filename || mediaResult.fileName };
        }
        break;
      case 'sticker':
        if (msg.sticker) {
          const mediaResult = await this.downloadMedia(msg.sticker.id, msg.sticker.mime_type, msg.id, mediaAccessToken);
          messageContent = { stickerMessage: { mimetype: msg.sticker.mime_type } };
          if (mediaResult) virtualMedia = { url: mediaResult.localPath, type: 'sticker', mimetype: msg.sticker.mime_type, fileName: mediaResult.fileName };
        }
        break;
      case 'location':
        if (msg.location) {
          const locText = msg.location.name
            ? `${msg.location.name}\n${msg.location.address || ''}\nhttps://maps.google.com/?q=${msg.location.latitude},${msg.location.longitude}`
            : `https://maps.google.com/?q=${msg.location.latitude},${msg.location.longitude}`;
          messageContent = { conversation: locText };
        }
        break;
      case 'button':
        messageContent = { conversation: msg.button?.text || '' };
        break;
      case 'interactive': {
        const interactiveText = msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || 'Resposta interativa';
        messageContent = { conversation: interactiveText };
        break;
      }
      default:
        messageContent = { conversation: `[${msg.type}]` };
        break;
    }

    return {
      key: { remoteJid, fromMe: false, id: msg.id },
      message: messageContent,
      messageTimestamp: timestamp,
      status: 2,
      pushName,
      virtualMedia,
    };
  }

  private async downloadMedia(mediaId: string, mimeType: string, messageId: string, accessTokenOverride?: string): Promise<{ localPath: string; fileName: string } | null> {
    try {
      const token = accessTokenOverride || this.accessToken;
      const mediaInfoRes = await axios.get<{ url: string }>(`${this.baseUrl}/${mediaId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const mediaUrl = mediaInfoRes.data.url;
      const extension = mimeType.split('/')[1]?.split(';')[0] || 'bin';
      const fileName = `${messageId}.${extension}`;
      const filePath = path.join(this.mediaDir, fileName);

      if (!fs.existsSync(filePath)) {
        const response = await axios.get(mediaUrl, {
          headers: { Authorization: `Bearer ${token}` },
          responseType: 'arraybuffer',
        });
        fs.writeFileSync(filePath, Buffer.from(response.data as ArrayBuffer));
        metaLogger.debug({ messageId }, 'Downloaded media');
      }

      return { localPath: `/media/${fileName}`, fileName };
    } catch (error: any) {
      metaLogger.error({ mediaId, error: error.message }, 'Failed to download media');
      return null;
    }
  }

  private async handleStatusUpdate(status: { id: string; status: string; timestamp: string; recipient_id: string }): Promise<void> {
    try {
      const statusMap: Record<string, string> = { sent: 'sent', delivered: 'delivered', read: 'read', failed: 'failed' };
      const dbStatus = statusMap[status.status];
      if (!dbStatus) return;

      if (status.status === 'failed') {
        metaLogger.warn({ msgId: status.id, recipient: status.recipient_id }, 'Message delivery failed');
      }

      await prisma.message.update({
        where: { id: status.id },
        data: { status: dbStatus },
      }).catch(() => {});
    } catch (e: any) {
      metaLogger.error({ msgId: status.id, error: e.message }, 'Status update error');
    }
  }

  private async handleInteractiveResponse(msg: MetaMessagePayload, tenantId: string, tenantCredentials?: { accessToken: string; phoneNumberId: string; wabaId: string }): Promise<void> {
    try {
      const remoteJid = `${msg.from}@s.whatsapp.net`;
      const buttonId = msg.interactive?.button_reply?.id || msg.interactive?.list_reply?.id;
      if (!buttonId) return;

      if (buttonId.startsWith('dept_')) {
        const departmentId = buttonId.replace('dept_', '');
        const department = await prisma.department.findUnique({
          where: { id: departmentId },
          select: { name: true },
        });
        if (!department) return;

        const contact = await prisma.contact.findUnique({
          where: { tenantId_remoteJid: { tenantId, remoteJid } },
          select: { id: true },
        });

        if (contact) {
          await prisma.contact.update({
            where: { id: contact.id },
            data: {
              departmentId,
              lifecycleStatus: 'In Progress',
              isBotActive: false,
              conversationState: 'ROUTED',
              status: 'human',
            },
          });
        }

        await this.sendTextMessage(
          remoteJid,
          `Você foi conectado ao departamento de *${department.name}*!\n\nEm breve um de nossos atendentes irá responder.`,
          undefined,
          tenantId,
        );

        if (this.io) {
          this.io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
            contactId: contact?.id,
            remoteJid,
            conversationState: 'ROUTED',
            isBotActive: false,
            departmentId,
          });
        }

        metaLogger.info({ from: msg.from, department: department.name }, 'Auto-assigned to department');
      }
    } catch (error: any) {
      metaLogger.error({ error: error.message }, 'Interactive response error');
    }
  }

  async sendTextMessage(to: string, text: string, senderUserId?: string, tenantId?: string): Promise<NormalizedMessage> {
    const resolvedTenantId = tenantId || await this.resolveTenantId();
    let token = this.accessToken;
    let phoneId = this.phoneNumberId;

    if (tenantId) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { metaAccessToken: true, metaPhoneId: true },
      });
      if (tenant?.metaAccessToken) token = decryptIfNeeded(tenant.metaAccessToken) || token;
      if (tenant?.metaPhoneId) phoneId = tenant.metaPhoneId;
    }

    const phoneNumber = to.replace('@s.whatsapp.net', '');

    const contact = await prisma.contact.findUnique({
      where: { tenantId_remoteJid: { tenantId: resolvedTenantId, remoteJid: to } },
    });
    if (contact?.blocked) {
      metaLogger.warn({ to }, 'Message blocked (opted-out)');
      throw new Error('Contact blocked');
    }

    const result = await this.apiCallWithRetry<{ messages: { id: string }[] }>(
      'post',
      `${this.baseUrl}/${phoneId}/messages`,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phoneNumber,
        type: 'text',
        text: { body: text },
      },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
    );

    const msgId = result.messages?.[0]?.id || `out_${Date.now()}`;
    const timestamp = Math.floor(Date.now() / 1000);

    const normalized: NormalizedMessage = {
      key: { remoteJid: to, fromMe: true, id: msgId },
      message: { conversation: text },
      messageTimestamp: timestamp,
      status: 2,
    };

    const { contactId: persistedContactId } = await persistInboundMessage(normalized, undefined, resolvedTenantId, senderUserId);

    if (this.io && resolvedTenantId) {
      this.io.to(`tenant:${resolvedTenantId}`).emit('new_message', {
        ...normalized,
        contactId: persistedContactId,
        remoteJid: to,
        text,
        fromMe: true,
        tenantId: resolvedTenantId,
      });
    }

    if (contact?.blocked === undefined) {
      const errorCheck = (result as any);
      if (errorCheck?.error?.code === 131056 && contact) {
        await prisma.contact.update({
          where: { id: contact.id },
          data: { blocked: true },
        }).catch(() => {});
      }
    }

    return normalized;
  }

  async sendMediaMessage(
    to: string,
    mediaType: 'image' | 'audio' | 'video' | 'document',
    mediaUrl: string,
    caption?: string,
    filename?: string,
    senderUserId?: string,
    tenantId?: string
  ): Promise<NormalizedMessage> {
    const resolvedTenantId = tenantId || await this.resolveTenantId();
    let token = this.accessToken;
    let phoneId = this.phoneNumberId;

    if (tenantId) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { metaAccessToken: true, metaPhoneId: true },
      });
      if (tenant?.metaAccessToken) token = decryptIfNeeded(tenant.metaAccessToken) || token;
      if (tenant?.metaPhoneId) phoneId = tenant.metaPhoneId;
    }

    const phoneNumber = to.replace('@s.whatsapp.net', '');

    const mediaPayload: any = { link: mediaUrl };
    if (caption && (mediaType === 'image' || mediaType === 'video' || mediaType === 'document')) {
      mediaPayload.caption = caption;
    }
    if (filename && mediaType === 'document') {
      mediaPayload.filename = filename;
    }

    const result = await this.apiCallWithRetry<{ messages: { id: string }[] }>(
      'post',
      `${this.baseUrl}/${phoneId}/messages`,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phoneNumber,
        type: mediaType,
        [mediaType]: mediaPayload,
      },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
    );

    const msgId = result.messages?.[0]?.id || `out_${Date.now()}`;
    const timestamp = Math.floor(Date.now() / 1000);

    const normalized: NormalizedMessage = {
      key: { remoteJid: to, fromMe: true, id: msgId },
      message: { conversation: caption || `[${mediaType}]` },
      messageTimestamp: timestamp,
      status: 2,
    };

    const { contactId: persistedContactId } = await persistInboundMessage(normalized, undefined, resolvedTenantId, senderUserId);

    if (this.io && resolvedTenantId) {
      this.io.to(`tenant:${resolvedTenantId}`).emit('new_message', {
        ...normalized,
        contactId: persistedContactId,
        remoteJid: to,
        text: caption || `[${mediaType}]`,
        fromMe: true,
        tenantId: resolvedTenantId,
      });
    }

    return normalized;
  }

  async sendInteractiveButtons(to: string, bodyText: string, buttons: InteractiveButton[], senderUserId?: string, tenantId?: string): Promise<NormalizedMessage> {
    const phoneNumber = to.replace('@s.whatsapp.net', '');
    let token = this.accessToken;
    let phoneId = this.phoneNumberId;

    if (tenantId) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { metaAccessToken: true, metaPhoneId: true },
      });
      if (tenant?.metaAccessToken) token = decryptIfNeeded(tenant.metaAccessToken) || token;
      if (tenant?.metaPhoneId) phoneId = tenant.metaPhoneId;
    }

    if (buttons.length > 3) {
      throw new Error('Meta API supports maximum 3 buttons. Use sendInteractiveList for more options.');
    }

    const result = await this.apiCallWithRetry<{ messages: { id: string }[] }>(
      'post',
      `${this.baseUrl}/${phoneId}/messages`,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phoneNumber,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: bodyText },
          action: {
            buttons: buttons.map(btn => ({
              type: 'reply',
              reply: { id: btn.id, title: btn.title.substring(0, 20) },
            })),
          },
        },
      },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
    );

    const msgId = result.messages?.[0]?.id || `interactive_${Date.now()}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const buttonsText = buttons.map((b, i) => `${i + 1}️⃣ ${b.title}`).join('\n');
    const fullText = `${bodyText}\n\n${buttonsText}`;
    const normalized: NormalizedMessage = {
      key: { remoteJid: to, fromMe: true, id: msgId },
      message: { conversation: fullText },
      messageTimestamp: timestamp,
      status: 2,
    };

    const resolvedTenantId = tenantId || await this.resolveTenantId();
    await persistInboundMessage(normalized, undefined, resolvedTenantId, senderUserId);
    return normalized;
  }

  async sendInteractiveList(to: string, headerText: string, bodyText: string, buttonText: string, sections: InteractiveListSection[], senderUserId?: string, tenantId?: string): Promise<NormalizedMessage> {
    const phoneNumber = to.replace('@s.whatsapp.net', '');
    let token = this.accessToken;
    let phoneId = this.phoneNumberId;

    if (tenantId) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { metaAccessToken: true, metaPhoneId: true },
      });
      if (tenant?.metaAccessToken) token = decryptIfNeeded(tenant.metaAccessToken) || token;
      if (tenant?.metaPhoneId) phoneId = tenant.metaPhoneId;
    }

    const result = await this.apiCallWithRetry<{ messages: { id: string }[] }>(
      'post',
      `${this.baseUrl}/${phoneId}/messages`,
      {
        messaging_product: 'whatsapp',
        to: phoneNumber,
        type: 'interactive',
        interactive: {
          type: 'list',
          header: { type: 'text', text: headerText },
          body: { text: bodyText },
          action: {
            button: buttonText,
            sections: sections.map(section => ({
              title: section.title,
              rows: section.rows.map(row => ({
                id: row.id,
                title: row.title.substring(0, 24),
                description: row.description?.substring(0, 72) || undefined,
              })),
            })),
          },
        },
      },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
    );

    const msgId = result.messages?.[0]?.id || `list_${Date.now()}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const listItems = sections.flatMap(s => s.rows.map(r => `• ${r.title}`)).join('\n');
    const fullText = `${bodyText}\n\n${listItems}`;
    const normalized: NormalizedMessage = {
      key: { remoteJid: to, fromMe: true, id: msgId },
      message: { conversation: fullText },
      messageTimestamp: timestamp,
      status: 2,
    };

    const resolvedTenantId = tenantId || await this.resolveTenantId();
    await persistInboundMessage(normalized, undefined, resolvedTenantId, senderUserId);
    return normalized;
  }

  async sendTemplateMessage(to: string, templateName: string, languageCode: string = 'pt_BR', components: any[] = [], senderUserId?: string, tenantId?: string): Promise<NormalizedMessage> {
    const phoneNumber = to.replace('@s.whatsapp.net', '');
    let token = this.accessToken;
    let phoneId = this.phoneNumberId;

    if (tenantId) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { metaAccessToken: true, metaPhoneId: true },
      });
      if (tenant?.metaAccessToken) token = decryptIfNeeded(tenant.metaAccessToken) || token;
      if (tenant?.metaPhoneId) phoneId = tenant.metaPhoneId;
    }

    const payload: any = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phoneNumber,
      type: 'template',
      template: { name: templateName, language: { code: languageCode } },
    };
    if (components.length > 0) payload.template.components = components;

    const result = await this.apiCallWithRetry<{ messages: { id: string }[] }>(
      'post',
      `${this.baseUrl}/${phoneId}/messages`,
      payload,
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
    );

    const msgId = result.messages?.[0]?.id || `tmpl_${Date.now()}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const normalized: NormalizedMessage = {
      key: { remoteJid: to, fromMe: true, id: msgId },
      message: { conversation: `[Template: ${templateName}]` },
      messageTimestamp: timestamp,
      status: 2,
    };

    const resolvedTenantId = tenantId || await this.resolveTenantId();
    await persistInboundMessage(normalized, undefined, resolvedTenantId, senderUserId);
    return normalized;
  }

  async fetchTemplates(tenantId?: string): Promise<TemplateMessage[]> {
    try {
      let token = this.accessToken;
      let wabaId = process.env.META_WABA_ID || '';

      if (tenantId) {
        const tenant = await prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { metaAccessToken: true, metaWabaId: true },
        });
        if (tenant?.metaAccessToken) token = decryptIfNeeded(tenant.metaAccessToken) || token;
        if (tenant?.metaWabaId) wabaId = tenant.metaWabaId;
      }

      if (!wabaId) {
        metaLogger.warn('META_WABA_ID not configured');
        return [];
      }

      const result = await this.apiCallWithRetry<{ data: any[] }>(
        'get',
        `${this.baseUrl}/${wabaId}/message_templates`,
        undefined,
        { headers: { Authorization: `Bearer ${token}` }, params: { status: 'APPROVED', limit: 100 } },
      );

      this.templates = (result.data || []).map((t: any) => ({
        name: t.name,
        language: t.language,
        components: t.components,
        status: t.status,
        category: t.category,
      }));

      metaLogger.info({ count: this.templates.length }, 'Fetched approved templates');
      return this.templates;
    } catch (error: any) {
      metaLogger.error({ error: error.message }, 'Failed to fetch templates');
      return [];
    }
  }

  async checkConversationWindow(contactId: string): Promise<ConversationWindow> {
    try {
      const lastInbound = await prisma.message.findFirst({
        where: { contactId, senderId: null, type: { not: 'system' } },
        orderBy: { timestamp: 'desc' },
        select: { timestamp: true },
      });

      if (!lastInbound) return { isOpen: false, lastInboundAt: null, hoursRemaining: 0 };

      const now = new Date();
      const diffMs = now.getTime() - lastInbound.timestamp.getTime();
      const diffHours = diffMs / (1000 * 60 * 60);
      const isOpen = diffHours <= 24;
      const hoursRemaining = isOpen ? Math.max(0, 24 - diffHours) : 0;

      return { isOpen, lastInboundAt: lastInbound.timestamp, hoursRemaining: Math.round(hoursRemaining * 10) / 10 };
    } catch {
      return { isOpen: false, lastInboundAt: null, hoursRemaining: 0 };
    }
  }

  getChats(): any[] { return []; }
  getMessages(_jid: string): any[] { return []; }
  async syncToDb() { return { success: true, chatsSynced: 0, provider: 'meta' }; }
}
