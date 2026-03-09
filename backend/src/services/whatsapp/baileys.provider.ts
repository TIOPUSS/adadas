import P from 'pino';
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  WASocket,
  ConnectionState,
  downloadMediaMessage,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import * as qrcode from 'qrcode';
import * as fs from 'fs';
import * as path from 'path';
import { prisma } from '../../lib/prisma';
import appLogger from '../../lib/logger';
import { persistInboundMessage } from './message-processor';
import type {
  WhatsAppProvider,
  NormalizedMessage,
  ConnectionStatus,
  ConversationWindow,
  TemplateMessage,
  InteractiveButton,
  InteractiveListSection,
} from './types';

const baileysLogger = appLogger.child({ service: 'whatsapp-baileys' });

export class BaileysWhatsAppProvider implements WhatsAppProvider {
  readonly providerName = 'baileys' as const;
  private socket: WASocket | null = null;
  private qrCode: string | null = null;
  private connectionStatus: 'connecting' | 'open' | 'close' = 'close';
  private authDir = path.resolve(__dirname, '../../../auth_info_baileys');
  private dataFile = path.resolve(__dirname, '../../../whatsapp_data.json');
  private mediaDir = path.resolve(__dirname, '../../../public/media');
  private shouldReconnect = true;
  private io: any = null;
  private chats: any[] = [];
  private messages: { [jid: string]: any[] } = {};
  private syncStatus = { historyLoaded: false, chatCount: 0, messageCount: 0, lastUpdate: new Date() };
  private cachedTenantId: string | null = null;

  constructor() {
    for (const dir of [this.authDir, this.mediaDir]) {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    }
    this.loadData();
  }

  private loadData(): void {
    if (fs.existsSync(this.dataFile)) {
      try {
        const raw = fs.readFileSync(this.dataFile, 'utf-8');
        const data = JSON.parse(raw);
        this.chats = data.chats || [];
        this.messages = data.messages || {};
        this.syncStatus.chatCount = this.chats.length;
        this.syncStatus.historyLoaded = this.chats.length > 0;
      } catch {
        baileysLogger.error('Error loading baileys data file');
      }
    }
  }

  private saveData(): void {
    try {
      fs.writeFileSync(this.dataFile, JSON.stringify({ chats: this.chats, messages: this.messages }, null, 2));
    } catch {
      baileysLogger.error('Error saving baileys data file');
    }
  }

  private async resolveTenantId(): Promise<string | null> {
    if (this.cachedTenantId) return this.cachedTenantId;
    const tenant = await prisma.tenant.findFirst({
      where: { active: true, whatsappProvider: 'baileys' },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    if (tenant) {
      this.cachedTenantId = tenant.id;
      return tenant.id;
    }
    appLogger.warn('Baileys: nenhum tenant com provider=baileys encontrado, evento descartado');
    return null;
  }

  setSocketIO(io: any): void {
    this.io = io;
  }

  getStatus(): ConnectionStatus {
    return {
      status: this.connectionStatus,
      qrCode: this.qrCode,
      sync: this.syncStatus,
      provider: 'baileys',
    };
  }

  async connect(): Promise<any> {
    if (this.socket && (this.connectionStatus === 'open' || this.connectionStatus === 'connecting')) {
      return { status: 'already_active', state: this.connectionStatus };
    }

    const { state, saveCreds } = await useMultiFileAuthState(this.authDir);
    const { version } = await fetchLatestBaileysVersion();
    const pinoLogger = P({ level: 'error' });

    baileysLogger.info({ version: version.join('.') }, 'Starting Baileys');

    this.socket = makeWASocket({
      version,
      logger: pinoLogger,
      printQRInTerminal: false,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, pinoLogger),
      },
      browser: ['Telos', 'Chrome', '1.0.0'],
      generateHighQualityLinkPreview: true,
    });

    this.connectionStatus = 'connecting';

    this.socket.ev.on('creds.update', saveCreds);

    this.socket.ev.on('connection.update', async (update: Partial<ConnectionState>) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        this.qrCode = await qrcode.toDataURL(qr);
        this.connectionStatus = 'connecting';
        baileysLogger.info('New QR Code received');
        if (this.io) {
          const tid = await this.resolveTenantId();
          const target = tid ? this.io.to(`tenant:${tid}`) : this.io;
          target.emit('qr_code', { base64: this.qrCode });
        }
      }

      if (connection === 'close') {
        const shouldReconnect = (lastDisconnect?.error as Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
        this.connectionStatus = 'close';
        this.qrCode = null;
        if (shouldReconnect && this.shouldReconnect) {
          setTimeout(() => this.connect(), 3000);
        }
      } else if (connection === 'open') {
        baileysLogger.info('WhatsApp connected via Baileys');
        this.connectionStatus = 'open';
        this.qrCode = null;
        if (this.io) {
          const tid = await this.resolveTenantId();
          const target = tid ? this.io.to(`tenant:${tid}`) : this.io;
          target.emit('whatsapp_status', { state: 'open', provider: 'baileys' });
        }
      }
    });

    this.socket.ev.on('messaging-history.set', async ({ chats, messages }) => {
      baileysLogger.info({ chats: chats.length, messages: messages.length }, 'History sync');
      this.chats = chats.map(c => ({
        ...c,
        id: c.id || (c as any).remoteJid,
        conversationTimestamp: c.conversationTimestamp || (c as any).lastMsgTimestamp,
      }));

      for (const m of messages) {
        const jid = m.key.remoteJid!;
        if (!this.messages[jid]) this.messages[jid] = [];
        const processed = await this.processMediaMessage(m);
        this.messages[jid] = [...this.messages[jid], processed].slice(-20);
        try {
          const tenantId = await this.resolveTenantId();
          if (tenantId) await this.persistBaileysMessage(processed, tenantId);
        } catch {}
      }

      this.syncStatus = { historyLoaded: true, chatCount: this.chats.length, messageCount: messages.length, lastUpdate: new Date() };
      this.saveData();
    });

    this.socket.ev.on('chats.upsert', (newChats) => {
      newChats.forEach(chat => {
        const id = chat.id || (chat as any).remoteJid;
        const index = this.chats.findIndex(c => (c.id || c.remoteJid) === id);
        if (index === -1) this.chats.unshift(chat);
        else this.chats[index] = { ...this.chats[index], ...chat };
      });
      this.saveData();
    });

    this.socket.ev.on('messages.upsert', async ({ messages: msgs, type }) => {
      console.log(`[BAILEYS] messages.upsert type=${type} count=${msgs.length}`);
      if (type !== 'notify') return;
      const { messageQueue } = await import('../message-queue.service');

      for (const m of msgs) {
        const jid = m.key.remoteJid;
        if (!jid) continue;
        console.log(`[BAILEYS] Message from ${jid} fromMe=${m.key.fromMe} id=${m.key.id}`);

        const msgId = m.key.id || '';

        const processed = await this.processMediaMessage(m);

        if (!this.messages[jid]) this.messages[jid] = [];
        this.messages[jid] = [...this.messages[jid], processed].slice(-20);

        const chatIndex = this.chats.findIndex(c => (c.id || c.remoteJid) === jid);
        if (chatIndex !== -1) {
          this.chats[chatIndex].lastMessage = processed;
          this.chats[chatIndex].conversationTimestamp = m.messageTimestamp;
          const [chat] = this.chats.splice(chatIndex, 1);
          this.chats.unshift(chat);
        } else {
          this.chats.unshift({ id: jid, lastMessage: processed, conversationTimestamp: m.messageTimestamp });
        }

        if (m.key.fromMe || jid.includes('status@broadcast') || jid.includes('@g.us')) continue;

        try {
          const tenantId = await this.resolveTenantId();
          if (!tenantId) continue;
          const pushName = m.pushName || jid.split('@')[0];

          const normalized = this.normalizeBaileysMessage(processed, jid, pushName);

          const msg = processed.message;
          let messageText = '';
          if (msg?.conversation) messageText = msg.conversation;
          else if (msg?.extendedTextMessage?.text) messageText = msg.extendedTextMessage.text;
          else if (msg?.imageMessage?.caption) messageText = msg.imageMessage.caption;
          else if (msg?.videoMessage?.caption) messageText = msg.videoMessage.caption;
          else if (msg?.buttonResponseMessage?.selectedDisplayText) messageText = msg.buttonResponseMessage.selectedDisplayText;
          else if (msg?.listResponseMessage?.title) messageText = msg.listResponseMessage.title;
          else messageText = `[${Object.keys(msg || {})[0] || 'unknown'}]`;

          console.log(`[BAILEYS] Enqueuing message text="${messageText}" tenant=${tenantId}`);
          const jobId = await messageQueue.enqueueInbound({
            webhookMessageId: msgId || `baileys_${Date.now()}`,
            tenantId,
            remoteJid: jid,
            messageText,
            normalizedJson: JSON.stringify(normalized),
            pushName,
            providerName: 'baileys',
            receivedAt: Date.now(),
          });
          console.log(`[BAILEYS] Enqueue result: ${jobId}`);
        } catch (err: any) {
          console.log(`[BAILEYS] ERROR: ${err.message}`);
          baileysLogger.error({ jid, error: err.message }, 'Failed to enqueue inbound message');
        }
      }
      this.saveData();
    });

    return { status: 'initializing' };
  }

  private normalizeBaileysMessage(m: any, jid: string, pushName?: string): NormalizedMessage {
    const timestamp = typeof m.messageTimestamp === 'number'
      ? m.messageTimestamp
      : (m.messageTimestamp ? Number(m.messageTimestamp) : Math.floor(Date.now() / 1000));

    return {
      key: {
        remoteJid: jid,
        fromMe: m.key?.fromMe || false,
        id: m.key?.id || `baileys_${Date.now()}`,
      },
      message: m.message || {},
      messageTimestamp: timestamp,
      status: m.status === 4 ? 4 : m.status === 3 ? 3 : 2,
      pushName,
      virtualMedia: m.virtualMedia,
    };
  }

  private async persistBaileysMessage(m: any, tenantId: string): Promise<void> {
    const jid = m.key?.remoteJid;
    if (!jid || jid.includes('status@broadcast')) return;

    const pushName = m.pushName || jid.split('@')[0];
    const normalized = this.normalizeBaileysMessage(m, jid, pushName);
    await persistInboundMessage(normalized, pushName, tenantId);
  }

  private async processMediaMessage(m: any): Promise<any> {
    try {
      const msg = m.message;
      if (!msg) return m;

      const messageType = Object.keys(msg)[0];
      const isMedia = ['imageMessage', 'audioMessage', 'videoMessage', 'documentMessage', 'stickerMessage'].includes(messageType);

      if (isMedia && this.socket) {
        const mediaData = (msg as any)[messageType];
        const extension = mediaData.mimetype?.split('/')[1]?.split(';')[0] || 'bin';
        const fileName = `${m.key.id}.${extension}`;
        const filePath = path.join(this.mediaDir, fileName);

        if (!fs.existsSync(filePath)) {
          try {
            const buffer = await downloadMediaMessage(m, 'buffer', {}, {
              logger: P({ level: 'error' }),
              reuploadRequest: this.socket.updateMediaMessage,
            });
            fs.writeFileSync(filePath, buffer);
          } catch (err: any) {
            const isForbidden = err.output?.statusCode === 403 || err.message?.includes('403');
            if (isForbidden && this.socket) {
              try {
                const updatedMsg = await this.socket.updateMediaMessage(m);
                const buffer = await downloadMediaMessage(updatedMsg, 'buffer', {}, {
                  logger: P({ level: 'error' }),
                  reuploadRequest: this.socket.updateMediaMessage,
                });
                fs.writeFileSync(filePath, buffer);
                m = updatedMsg;
              } catch {
                baileysLogger.error({ msgId: m.key.id }, 'Media download failed after retry');
              }
            } else {
              baileysLogger.error({ msgId: m.key.id, error: err.message }, 'Media download error');
            }
          }
        }

        return {
          ...m,
          virtualMedia: {
            url: `/media/${fileName}`,
            type: messageType.replace('Message', ''),
            mimetype: mediaData.mimetype,
            fileName: mediaData.fileName || fileName,
          },
        };
      }
    } catch (e: any) {
      baileysLogger.error({ error: e.message }, 'Error processing media message');
    }
    return m;
  }

  async sendTypingIndicator(to: string): Promise<void> {
    if (!this.socket) return;
    try {
      await (this.socket as any).sendPresenceUpdate('composing', to);
    } catch (_) {}
  }

  async sendTextMessage(to: string, text: string, _senderUserId?: string, tenantId?: string): Promise<NormalizedMessage> {
    if (!this.socket) throw new Error('Baileys socket not initialized');

    const m = await this.socket.sendMessage(to, { text });
    try { await (this.socket as any).sendPresenceUpdate('paused', to); } catch (_) {}

    const resolvedTenantId = tenantId || await this.resolveTenantId() || '';
    const normalized = this.normalizeBaileysMessage(m, to);
    const { contactId } = await persistInboundMessage(normalized, undefined, resolvedTenantId, _senderUserId);

    if (this.io && resolvedTenantId) {
      this.io.to(`tenant:${resolvedTenantId}`).emit('new_message', {
        ...normalized,
        contactId,
        remoteJid: to,
        text,
        fromMe: true,
        tenantId: resolvedTenantId,
      });
    }

    if (!this.messages[to]) this.messages[to] = [];
    this.messages[to].push(m);
    this.saveData();

    return normalized;
  }

  async sendInteractiveButtons(to: string, bodyText: string, buttons: InteractiveButton[], senderUserId?: string, tenantId?: string): Promise<NormalizedMessage> {
    if (!this.socket) throw new Error('Baileys socket not initialized');

    const buttonPayload = buttons.map((btn, idx) => ({
      buttonId: btn.id,
      buttonText: { displayText: btn.title },
      type: 1 as const,
    }));

    const m = await this.socket.sendMessage(to, {
      text: bodyText,
      buttons: buttonPayload,
    } as any);

    const resolvedTenantId = tenantId || await this.resolveTenantId() || '';
    const normalized = this.normalizeBaileysMessage(m, to);
    await persistInboundMessage(normalized, undefined, resolvedTenantId, senderUserId);
    return normalized;
  }

  async sendInteractiveList(to: string, headerText: string, bodyText: string, buttonText: string, sections: InteractiveListSection[], senderUserId?: string, tenantId?: string): Promise<NormalizedMessage> {
    if (!this.socket) throw new Error('Baileys socket not initialized');

    const listSections = sections.map(section => ({
      title: section.title,
      rows: section.rows.map(row => ({
        title: row.title,
        rowId: row.id,
        description: row.description || '',
      })),
    }));

    const m = await this.socket.sendMessage(to, {
      text: bodyText,
      title: headerText,
      buttonText,
      sections: listSections,
    } as any);

    const resolvedTenantId = tenantId || await this.resolveTenantId() || '';
    const normalized = this.normalizeBaileysMessage(m, to);
    await persistInboundMessage(normalized, undefined, resolvedTenantId, senderUserId);
    return normalized;
  }

  async sendTemplateMessage(to: string, _templateName: string, _languageCode: string, _components: any[], senderUserId?: string, tenantId?: string): Promise<NormalizedMessage> {
    baileysLogger.warn('Template messages not supported in Baileys, sending as text');
    return this.sendTextMessage(to, `[Template: ${_templateName}]`, senderUserId, tenantId);
  }

  async fetchTemplates(_tenantId?: string): Promise<TemplateMessage[]> {
    return [];
  }

  async checkConversationWindow(_contactId: string): Promise<ConversationWindow> {
    return { isOpen: true, lastInboundAt: null, hoursRemaining: 24 };
  }

  getChats(): any[] { return this.chats.slice(0, 20); }
  getMessages(jid: string): any[] { return this.messages[jid] || []; }

  async logout(): Promise<void> {
    this.shouldReconnect = false;
    try {
      await this.socket?.logout();
    } finally {
      this.socket = null;
      this.connectionStatus = 'close';
      this.qrCode = null;
      this.chats = [];
      this.messages = {};
      this.syncStatus.historyLoaded = false;
      if (fs.existsSync(this.dataFile)) fs.unlinkSync(this.dataFile);
      if (fs.existsSync(this.authDir)) fs.rmSync(this.authDir, { recursive: true, force: true });
    }
  }

  async syncToDb(): Promise<{ success: boolean; chatsSynced: number; provider: string }> {
    const tenantId = await this.resolveTenantId();
    if (!tenantId) return { success: false, chatsSynced: 0, provider: 'baileys' };
    const topChats = this.chats.slice(0, 10);

    const getValidDate = (timestamp: any) => {
      if (!timestamp) return new Date();
      const num = Number(timestamp);
      return !isNaN(num) ? new Date(num * 1000) : new Date();
    };

    for (const chat of topChats) {
      const jid = chat.id || chat.remoteJid;
      if (!jid) continue;

      const name = chat.name || chat.verifiedName || chat.notify || jid.split('@')[0];

      await prisma.contact.upsert({
        where: { tenantId_remoteJid: { tenantId, remoteJid: jid } },
        update: {
          name,
          lastMessageAt: getValidDate(chat.conversationTimestamp),
          unreadCount: chat.unreadCount || 0,
          avatar: chat.profilePictureUrl || null,
        },
        create: {
          tenantId,
          remoteJid: jid,
          name,
          lastMessageAt: getValidDate(chat.conversationTimestamp),
          unreadCount: chat.unreadCount || 0,
          avatar: chat.profilePictureUrl || null,
        },
      });
    }

    return { success: true, chatsSynced: topChats.length, provider: 'baileys' };
  }
}
