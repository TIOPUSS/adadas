export interface NormalizedMessage {
  key: {
    remoteJid: string;
    fromMe: boolean;
    id: string;
  };
  message: any;
  messageTimestamp: number;
  status: number;
  pushName?: string;
  virtualMedia?: {
    url: string;
    type: string;
    mimetype: string;
    fileName: string;
  };
}

export interface ConnectionStatus {
  status: 'connecting' | 'open' | 'close' | 'error';
  qrCode?: string | null;
  sync?: {
    historyLoaded: boolean;
    chatCount: number;
    messageCount: number;
    lastUpdate: Date;
  };
  provider: 'meta' | 'baileys';
  configured?: boolean;
}

export interface ConversationWindow {
  isOpen: boolean;
  lastInboundAt: Date | null;
  hoursRemaining: number;
}

export interface TemplateMessage {
  name: string;
  language: string;
  components?: any[];
  status?: string;
  category?: string;
}

export interface InteractiveButton {
  id: string;
  title: string;
}

export interface InteractiveListSection {
  title: string;
  rows: { id: string; title: string; description?: string }[];
}

export interface WhatsAppProvider {
  readonly providerName: 'meta' | 'baileys';

  setSocketIO(io: any): void;

  getStatus(): ConnectionStatus;

  connect(): Promise<any>;

  logout(): Promise<void>;

  sendTextMessage(
    to: string,
    text: string,
    senderUserId?: string,
    tenantId?: string,
  ): Promise<NormalizedMessage>;

  sendInteractiveButtons(
    to: string,
    bodyText: string,
    buttons: InteractiveButton[],
    senderUserId?: string,
    tenantId?: string,
  ): Promise<NormalizedMessage>;

  sendInteractiveList(
    to: string,
    headerText: string,
    bodyText: string,
    buttonText: string,
    sections: InteractiveListSection[],
    senderUserId?: string,
    tenantId?: string,
  ): Promise<NormalizedMessage>;

  sendTemplateMessage(
    to: string,
    templateName: string,
    languageCode: string,
    components: any[],
    senderUserId?: string,
    tenantId?: string,
  ): Promise<NormalizedMessage>;

  fetchTemplates(tenantId?: string): Promise<TemplateMessage[]>;

  checkConversationWindow(contactId: string): Promise<ConversationWindow>;

  getChats(): any[];
  getMessages(jid: string): any[];

  syncToDb(): Promise<{ success: boolean; chatsSynced: number; provider?: string }>;

  handleWebhook?(body: any): Promise<void>;
  verifyWebhook?(mode: string, token: string, challenge: string): string | null;

  sendTypingIndicator?(to: string): Promise<void>;
}
