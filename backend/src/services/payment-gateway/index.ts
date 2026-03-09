export interface PaymentCreateRequest {
  amount: number;
  description: string;
  customerName: string;
  customerCpfCnpj?: string;
  customerEmail?: string;
  customerPhone?: string;
  billingType: 'PIX' | 'BOLETO' | 'CREDIT_CARD';
  dueDate?: string;
  externalReference?: string;
  notificationUrl?: string;
  customerZipCode?: string;
  customerStreet?: string;
  customerStreetNumber?: string;
  customerNeighborhood?: string;
  customerCity?: string;
  customerState?: string;
}

export interface PaymentCreateResult {
  success: boolean;
  externalPaymentId: string;
  paymentLink?: string;
  pixQrCodeBase64?: string;
  pixCopyPaste?: string;
  boletoUrl?: string;
  boletoBarcode?: string;
  status: string;
  rawResponse?: any;
  error?: string;
}

export interface PaymentStatusResult {
  externalPaymentId: string;
  status: 'pending' | 'confirmed' | 'received' | 'overdue' | 'refunded' | 'cancelled' | 'failed' | 'unknown';
  paidAt?: string;
  amount?: number;
  rawResponse?: any;
}

export interface WebhookValidationResult {
  isValid: boolean;
  event?: string;
  externalPaymentId?: string;
  paymentStatus?: 'confirmed' | 'received' | 'overdue' | 'cancelled' | 'refunded';
  amount?: number;
  rawPayload?: any;
}

export interface PaymentGatewayProvider {
  readonly name: string;

  createPayment(request: PaymentCreateRequest): Promise<PaymentCreateResult>;

  getPaymentStatus(externalPaymentId: string): Promise<PaymentStatusResult>;

  validateWebhook(headers: Record<string, string>, body: any, webhookSecret: string, rawBody?: Buffer): WebhookValidationResult;
}

export function getPaymentGatewayProvider(
  providerName: string,
  apiKey: string,
  sandbox: boolean,
): PaymentGatewayProvider | null {
  switch (providerName.toLowerCase()) {
    case 'asaas':
      const { AsaasProvider } = require('./asaas.provider');
      return new AsaasProvider(apiKey, sandbox);
    case 'manual':
      return null;
    case 'mercadopago':
      const { MercadoPagoProvider } = require('./mercadopago.provider');
      const mpKey = apiKey || process.env.MERCADOPAGO_ACCESS_TOKEN || '';
      return new MercadoPagoProvider(mpKey, sandbox);
    case 'juno':
      console.warn(`Payment gateway provider '${providerName}' is not yet implemented. Falling back to manual.`);
      return null;
    default:
      console.warn(`Unknown payment gateway provider: '${providerName}'`);
      return null;
  }
}
