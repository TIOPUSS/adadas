import axios from 'axios';
import logger from '../../lib/logger';
import {
  PaymentGatewayProvider,
  PaymentCreateRequest,
  PaymentCreateResult,
  PaymentStatusResult,
  WebhookValidationResult,
} from './index';

const gatewayLogger = logger.child({ service: 'asaas-provider' });

export class AsaasProvider implements PaymentGatewayProvider {
  readonly name = 'asaas';
  private client: any;

  constructor(apiKey: string, sandbox: boolean = true) {
    const baseURL = sandbox
      ? 'https://sandbox.asaas.com/api/v3'
      : 'https://api.asaas.com/v3';

    this.client = axios.create({
      baseURL,
      headers: {
        'Content-Type': 'application/json',
        'access_token': apiKey,
      },
      timeout: 15000,
    });
  }

  async createPayment(request: PaymentCreateRequest): Promise<PaymentCreateResult> {
    try {
      let customerId = await this.findOrCreateCustomer(request);

      const dueDate = request.dueDate || this.getDefaultDueDate();

      const paymentData: any = {
        customer: customerId,
        billingType: request.billingType,
        value: request.amount,
        dueDate,
        description: request.description,
        externalReference: request.externalReference || '',
      };

      const paymentResponse = await this.client.post('/payments', paymentData);
      const payment = paymentResponse.data;

      const result: PaymentCreateResult = {
        success: true,
        externalPaymentId: payment.id,
        status: payment.status,
        rawResponse: payment,
      };

      if (request.billingType === 'PIX') {
        try {
          const pixResponse = await this.client.get(`/payments/${payment.id}/pixQrCode`);
          result.pixQrCodeBase64 = pixResponse.data.encodedImage;
          result.pixCopyPaste = pixResponse.data.payload;
          result.paymentLink = pixResponse.data.payload;
        } catch (pixError: any) {
          gatewayLogger.warn({ paymentId: payment.id, error: pixError.message }, 'Failed to get PIX QR code');
        }
      } else if (request.billingType === 'BOLETO') {
        result.boletoUrl = payment.bankSlipUrl;
        result.boletoBarcode = payment.identificationField;
        result.paymentLink = payment.bankSlipUrl;
      } else if (request.billingType === 'CREDIT_CARD') {
        result.paymentLink = payment.invoiceUrl;
      }

      gatewayLogger.info({
        externalPaymentId: payment.id,
        billingType: request.billingType,
        amount: request.amount,
      }, 'Payment created successfully');

      return result;
    } catch (error: any) {
      const errorMsg = error.response?.data?.errors?.[0]?.description || error.message;
      gatewayLogger.error({ error: errorMsg, request: { amount: request.amount, billingType: request.billingType } }, 'Payment creation failed');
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
      const response = await this.client.get(`/payments/${externalPaymentId}`);
      const payment = response.data;

      return {
        externalPaymentId: payment.id,
        status: this.mapStatus(payment.status),
        paidAt: payment.confirmedDate || payment.clientPaymentDate,
        amount: payment.value,
        rawResponse: payment,
      };
    } catch (error: any) {
      gatewayLogger.error({ externalPaymentId, error: error.message }, 'Failed to get payment status');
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
    const accessToken = headers['asaas-access-token'] || headers['Asaas-Access-Token'] || '';

    if (webhookSecret && accessToken !== webhookSecret) {
      return { isValid: false };
    }

    const event = body.event;
    const payment = body.payment;

    if (!event || !payment) {
      return { isValid: false };
    }

    let paymentStatus: WebhookValidationResult['paymentStatus'];
    switch (event) {
      case 'PAYMENT_CONFIRMED':
      case 'PAYMENT_RECEIVED':
        paymentStatus = 'confirmed';
        break;
      case 'PAYMENT_OVERDUE':
        paymentStatus = 'overdue';
        break;
      case 'PAYMENT_DELETED':
      case 'PAYMENT_REFUNDED':
        paymentStatus = 'cancelled';
        break;
      default:
        paymentStatus = undefined;
    }

    return {
      isValid: true,
      event,
      externalPaymentId: payment.id,
      paymentStatus,
      amount: payment.value,
      rawPayload: body,
    };
  }

  private async findOrCreateCustomer(request: PaymentCreateRequest): Promise<string> {
    try {
      if (request.customerCpfCnpj) {
        const searchResponse = await this.client.get('/customers', {
          params: { cpfCnpj: request.customerCpfCnpj },
        });
        if (searchResponse.data.data && searchResponse.data.data.length > 0) {
          return searchResponse.data.data[0].id;
        }
      }

      const customerData: any = {
        name: request.customerName || 'Cliente',
      };
      if (request.customerCpfCnpj) customerData.cpfCnpj = request.customerCpfCnpj;
      if (request.customerEmail) customerData.email = request.customerEmail;
      if (request.customerPhone) customerData.mobilePhone = request.customerPhone;

      const createResponse = await this.client.post('/customers', customerData);
      return createResponse.data.id;
    } catch (error: any) {
      gatewayLogger.warn({ error: error.message }, 'Customer creation failed, creating minimal customer');
      const fallbackResponse = await this.client.post('/customers', {
        name: request.customerName || 'Cliente',
      });
      return fallbackResponse.data.id;
    }
  }

  private mapStatus(asaasStatus: string): PaymentStatusResult['status'] {
    switch (asaasStatus) {
      case 'CONFIRMED':
      case 'RECEIVED':
      case 'RECEIVED_IN_CASH':
        return 'confirmed';
      case 'PENDING':
        return 'pending';
      case 'OVERDUE':
        return 'overdue';
      case 'REFUNDED':
      case 'REFUND_REQUESTED':
        return 'refunded';
      case 'DELETED':
        return 'cancelled';
      default:
        return 'unknown';
    }
  }

  private getDefaultDueDate(): string {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return date.toISOString().split('T')[0];
  }
}
