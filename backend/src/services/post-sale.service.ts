import { prisma } from '../lib/prisma';
import axios from 'axios';
import { fcertaApiService } from './fcerta-api.service';
import logger from '../lib/logger';

const postSaleLogger = logger.child({ service: 'post-sale' });

class PostSaleService {
  async processPostSale(
    tenantId: string,
    contactId: string,
    quoteId: string,
  ): Promise<void> {
    try {
      const [config, quote, contact, tenant] = await Promise.all([
        prisma.commercialConfig.findUnique({ where: { tenantId } }),
        prisma.quote.findUnique({ where: { id: quoteId } }),
        prisma.contact.findUnique({
          where: { id: contactId },
          select: { id: true, remoteJid: true, name: true, pushName: true },
        }),
        prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { name: true },
        }),
      ]);

      if (!config?.postSaleEnabled || !quote || !contact || !tenant) return;

      const customerName = contact.pushName || contact.name || 'cliente';
      if (!contact.remoteJid) return;

      await this.sendThankYouMessage(tenantId, contact, quote, config, customerName, tenant);

      if (config.fcApiEnabled) {
        await this.syncToFormulaCerta(tenantId, quoteId);
      }

      if (config.externalSyncEnabled && config.externalSyncApiUrl) {
        await this.syncExternalSystem(tenantId, quoteId, quote, config);
      }

      postSaleLogger.info({ tenantId, quoteId, contactId }, 'Post-sale process completed');
    } catch (error: any) {
      postSaleLogger.error({ tenantId, quoteId, contactId, error: error.message }, 'Post-sale process failed');
    }
  }

  private async syncToFormulaCerta(tenantId: string, quoteId: string): Promise<void> {
    try {
      const result = await fcertaApiService.syncOrderToFC(tenantId, quoteId);
      if (result.success) {
        postSaleLogger.info({ quoteId, fcOrderId: result.fcOrderId }, 'Order synced to Fórmula Certa');
      } else {
        postSaleLogger.warn({ quoteId, error: result.error }, 'Failed to sync order to Fórmula Certa (will retry)');
      }
    } catch (error: any) {
      postSaleLogger.error({ quoteId, error: error.message }, 'Fórmula Certa sync error');
    }
  }

  private async sendThankYouMessage(
    tenantId: string,
    contact: any,
    quote: any,
    config: any,
    customerName: string,
    tenant: any,
  ): Promise<void> {
    let infoEntrega = '';

    if (quote.deliveryMethod === 'shipping') {
      const prazoDias = config.shippingEstimateDays || 3;
      let trackingInfo = (config.shippingInfoMessage || '')
        .replace(/\{\{prazo_dias\}\}/g, prazoDias.toString())
        .replace(/\{\{link_rastreio\}\}/g, quote.trackingUrl || 'Em breve disponível');
      infoEntrega = trackingInfo;
    } else if (quote.deliveryMethod === 'pickup') {
      infoEntrega = (config.pickupReadyMessage || '')
        .replace(/\{\{nome_cliente\}\}/g, customerName)
        .replace(/\{\{endereco_retirada\}\}/g, config.pickupAddress || '')
        .replace(/\{\{horario_funcionamento\}\}/g, config.pickupHours || '');
    }

    const orderNumber = quote.id.substring(0, 8).toUpperCase();
    const thankYouMsg = (config.thankYouMessage || '')
      .replace(/\{\{nome_cliente\}\}/g, customerName)
      .replace(/\{\{numero_pedido\}\}/g, orderNumber)
      .replace(/\{\{info_entrega\}\}/g, infoEntrega)
      .replace(/\{\{valor_total\}\}/g, (quote.orderTotal || 0).toFixed(2))
      .replace(/\{\{[a-z_]+\}\}/g, '');

    if (!thankYouMsg.trim()) return;

    try {
      const { getProviderForTenant } = require('./whatsapp');
      const provider = await getProviderForTenant(tenantId);
      await provider.sendTextMessage(contact.remoteJid, thankYouMsg.trim(), undefined, tenantId);

      await prisma.message.create({
        data: {
          tenantId,
          contactId: contact.id,
          content: thankYouMsg.trim(),
          type: 'text',
          status: 'sent',
          timestamp: new Date(),
          isFromMe: true,
        },
      });

      postSaleLogger.info({ quoteId: quote.id }, 'Thank-you message sent');
    } catch (error: any) {
      postSaleLogger.error({ quoteId: quote.id, error: error.message }, 'Failed to send thank-you message');
    }
  }

  private async syncExternalSystem(
    tenantId: string,
    quoteId: string,
    quote: any,
    config: any,
  ): Promise<void> {
    try {
      let compounds: any[] = [];
      try {
        compounds = JSON.parse(quote.compounds || '[]');
      } catch {}

      let upsellItems: any[] = [];
      try {
        upsellItems = JSON.parse(quote.upsellItems || '[]');
      } catch {}

      const syncPayload = {
        orderId: quoteId,
        tenantId,
        compounds,
        upsellItems,
        totalPrice: quote.totalPrice,
        finalPrice: quote.finalPrice,
        orderTotal: quote.orderTotal,
        discountPercent: quote.discountPercent,
        discountAmount: quote.discountAmount,
        deliveryMethod: quote.deliveryMethod,
        deliveryAddress: quote.deliveryAddress,
        deliveryCep: quote.deliveryCep,
        deliveryFee: quote.deliveryFee,
        paymentMethod: quote.paymentMethod,
        paymentStatus: quote.paymentStatus,
        customerName: quote.contact?.name || '',
        createdAt: quote.createdAt,
        status: 'production',
      };

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (config.externalSyncApiKey) {
        headers['Authorization'] = `Bearer ${config.externalSyncApiKey}`;
      }

      const response = await axios.post(config.externalSyncApiUrl, syncPayload, {
        headers,
        timeout: 10000,
      });

      const externalOrderId = (response.data as any)?.orderId || (response.data as any)?.id || '';

      await prisma.quote.update({
        where: { id: quoteId },
        data: {
          orderStatus: 'production',
          externalOrderId: externalOrderId.toString(),
          externalSyncedAt: new Date(),
        },
      });

      postSaleLogger.info({ quoteId, externalOrderId }, 'External system sync completed');
    } catch (error: any) {
      postSaleLogger.error({ quoteId, error: error.message }, 'External system sync failed');

      await prisma.quote.update({
        where: { id: quoteId },
        data: { orderStatus: 'production' },
      });
    }
  }
}

export const postSaleService = new PostSaleService();
