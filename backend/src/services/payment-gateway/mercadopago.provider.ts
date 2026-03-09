import axios from 'axios';
import crypto from 'crypto';
import logger from '../../lib/logger';
import {
  PaymentGatewayProvider,
  PaymentCreateRequest,
  PaymentCreateResult,
  PaymentStatusResult,
  WebhookValidationResult,
} from './index';

const gatewayLogger = logger.child({ service: 'mercadopago-provider' });

export class MercadoPagoProvider implements PaymentGatewayProvider {
  readonly name = 'mercadopago';
  private client: any;
  private accessToken: string;
  private sandbox: boolean;

  constructor(accessToken: string, sandbox: boolean = true) {
    this.accessToken = accessToken;
    this.sandbox = sandbox;
    this.client = axios.create({
      baseURL: 'https://api.mercadopago.com',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
      },
      timeout: 15000,
    });
  }

  async createPayment(request: PaymentCreateRequest): Promise<PaymentCreateResult> {
    if (request.billingType === 'PIX') {
      const directResult = await this.createDirectPayment(request);
      if (directResult.success) return directResult;
      gatewayLogger.info('Direct PIX creation failed, falling back to Checkout Preference');
    }

    return this.createCheckoutPreference(request);
  }

  private async createDirectPayment(request: PaymentCreateRequest): Promise<PaymentCreateResult> {
    try {
      const paymentMethodId = this.mapBillingType(request.billingType);
      const idempotencyKey = `acelera-${request.externalReference || Date.now()}-${Date.now()}`;

      const payerEmail = request.customerEmail || 'cliente@acelera-it.com';

      const paymentData: any = {
        transaction_amount: request.amount,
        description: request.description || 'Pedido Acelera',
        payment_method_id: paymentMethodId,
        payer: {
          email: payerEmail,
          first_name: (request.customerName || 'Cliente').split(' ')[0],
          last_name: (request.customerName || 'Cliente').split(' ').slice(1).join(' ') || 'Acelera',
        },
        external_reference: request.externalReference || '',
      };

      if (request.notificationUrl) {
        paymentData.notification_url = request.notificationUrl;
      }

      if (request.customerCpfCnpj) {
        const cpf = request.customerCpfCnpj.replace(/\D/g, '');
        paymentData.payer.identification = {
          type: cpf.length > 11 ? 'CNPJ' : 'CPF',
          number: cpf,
        };
      }

      if (request.billingType === 'BOLETO' && request.customerZipCode) {
        paymentData.payer.address = {
          zip_code: request.customerZipCode.replace(/\D/g, ''),
          street_name: request.customerStreet || '',
          street_number: request.customerStreetNumber || 'S/N',
          neighborhood: request.customerNeighborhood || '',
          city: request.customerCity || '',
          federal_unit: request.customerState || 'SP',
        };
      }

      const response = await this.client.post('/v1/payments', paymentData, {
        headers: { 'X-Idempotency-Key': idempotencyKey },
      });

      const payment = response.data;
      const result: PaymentCreateResult = {
        success: true,
        externalPaymentId: String(payment.id),
        status: payment.status,
        rawResponse: payment,
      };

      if (request.billingType === 'PIX') {
        const txData = payment.point_of_interaction?.transaction_data;
        if (txData) {
          result.pixQrCodeBase64 = txData.qr_code_base64;
          result.pixCopyPaste = txData.qr_code;
          result.paymentLink = txData.ticket_url || txData.qr_code;
        }
      } else if (request.billingType === 'BOLETO') {
        const txDetails = payment.transaction_details;
        if (txDetails) {
          result.boletoUrl = txDetails.external_resource_url;
          result.boletoBarcode = txDetails.payment_method_reference_id;
          result.paymentLink = txDetails.external_resource_url;
        }
      } else if (request.billingType === 'CREDIT_CARD') {
        result.paymentLink = payment.transaction_details?.external_resource_url || '';
      }

      gatewayLogger.info({
        externalPaymentId: payment.id,
        billingType: request.billingType,
        amount: request.amount,
        status: payment.status,
        method: 'direct',
      }, 'Mercado Pago direct payment created');

      return result;
    } catch (error: any) {
      const errorMsg = error.response?.data?.message
        || error.response?.data?.cause?.[0]?.description
        || error.message;
      gatewayLogger.warn({
        error: errorMsg,
        statusCode: error.response?.status,
        request: { amount: request.amount, billingType: request.billingType },
      }, 'Mercado Pago direct payment failed');
      return {
        success: false,
        externalPaymentId: '',
        status: 'failed',
        error: errorMsg,
      };
    }
  }

  private async createCheckoutPreference(request: PaymentCreateRequest): Promise<PaymentCreateResult> {
    try {
      const excludedTypes: any[] = [];
      if (request.billingType === 'PIX') {
        excludedTypes.push(
          { id: 'credit_card' }, { id: 'debit_card' }, { id: 'ticket' }, { id: 'atm' },
        );
      } else if (request.billingType === 'BOLETO') {
        excludedTypes.push(
          { id: 'credit_card' }, { id: 'debit_card' }, { id: 'bank_transfer' }, { id: 'atm' },
        );
      }

      const preferenceData: any = {
        items: [{
          title: request.description || 'Pedido Acelera',
          quantity: 1,
          unit_price: request.amount,
          currency_id: 'BRL',
        }],
        external_reference: request.externalReference || '',
        payment_methods: {
          excluded_payment_types: excludedTypes,
          installments: 1,
        },
        expires: true,
        expiration_date_to: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      };

      if (request.notificationUrl) {
        preferenceData.notification_url = request.notificationUrl;
      }

      const response = await this.client.post('/checkout/preferences', preferenceData);
      const preference = response.data;

      const paymentLink = this.sandbox
        ? preference.sandbox_init_point
        : preference.init_point;

      gatewayLogger.info({
        preferenceId: preference.id,
        billingType: request.billingType,
        amount: request.amount,
        sandbox: this.sandbox,
        method: 'checkout_preference',
      }, 'Mercado Pago checkout preference created');

      return {
        success: true,
        externalPaymentId: preference.id,
        paymentLink,
        status: 'pending',
        rawResponse: preference,
      };
    } catch (error: any) {
      const errorMsg = error.response?.data?.message
        || error.response?.data?.cause?.[0]?.description
        || error.message;
      gatewayLogger.error({
        error: errorMsg,
        responseData: error.response?.data,
        request: { amount: request.amount, billingType: request.billingType },
      }, 'Mercado Pago checkout preference creation failed');
      return {
        success: false,
        externalPaymentId: '',
        status: 'failed',
        error: errorMsg,
      };
    }
  }

  async getPaymentStatus(externalPaymentId: string): Promise<PaymentStatusResult> {
    try {
      const response = await this.client.get(`/v1/payments/${externalPaymentId}`);
      const payment = response.data;

      return {
        externalPaymentId: String(payment.id),
        status: this.mapStatus(payment.status),
        paidAt: payment.date_approved || payment.date_last_updated,
        amount: payment.transaction_amount,
        rawResponse: payment,
      };
    } catch (error: any) {
      gatewayLogger.error({ externalPaymentId, error: error.message }, 'Failed to get Mercado Pago payment status');
      return {
        externalPaymentId,
        status: 'unknown',
      };
    }
  }

  validateWebhook(
    headers: Record<string, string>,
    body: any,
    webhookSecret: string,
    _rawBody?: Buffer,
  ): WebhookValidationResult {
    if (webhookSecret) {
      const xSignature = headers['x-signature'] || '';
      const xRequestId = headers['x-request-id'] || '';

      if (!xSignature || !xRequestId) {
        gatewayLogger.warn('Mercado Pago webhook missing signature headers while secret is configured');
        return { isValid: false };
      }

      const parts: Record<string, string> = {};
      xSignature.split(',').forEach((part: string) => {
        const [key, ...rest] = part.trim().split('=');
        if (key && rest.length) parts[key] = rest.join('=');
      });

      const ts = parts['ts'] || '';
      const v1 = parts['v1'] || '';

      if (!ts || !v1) {
        gatewayLogger.warn('Mercado Pago webhook x-signature malformed');
        return { isValid: false };
      }

      const dataId = body?.data?.id ? String(body.data.id) : '';
      const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`;

      const hmacGenerated = crypto
        .createHmac('sha256', webhookSecret)
        .update(manifest)
        .digest('hex');

      if (hmacGenerated !== v1) {
        gatewayLogger.warn('Mercado Pago webhook signature mismatch');
        return { isValid: false };
      }
    }

    const type = body?.type;
    const action = body?.action;
    const dataId = body?.data?.id;

    if (!type || !dataId) {
      return { isValid: false };
    }

    if (type !== 'payment') {
      gatewayLogger.info({ type, action }, 'Mercado Pago webhook non-payment event, ignoring');
      return { isValid: false };
    }

    return {
      isValid: true,
      event: action || type,
      externalPaymentId: String(dataId),
      paymentStatus: undefined,
      rawPayload: body,
    };
  }

  private mapBillingType(billingType: 'PIX' | 'BOLETO' | 'CREDIT_CARD'): string {
    switch (billingType) {
      case 'PIX':
        return 'pix';
      case 'BOLETO':
        return 'bolbradesco';
      case 'CREDIT_CARD':
        return 'credit_card';
      default:
        return 'pix';
    }
  }

  private mapStatus(mpStatus: string): PaymentStatusResult['status'] {
    switch (mpStatus) {
      case 'approved':
        return 'confirmed';
      case 'pending':
      case 'in_process':
      case 'authorized':
        return 'pending';
      case 'rejected':
      case 'cancelled':
        return 'cancelled';
      case 'refunded':
        return 'refunded';
      case 'in_mediation':
        return 'pending';
      default:
        return 'unknown';
    }
  }
}
