import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { getPaymentGatewayProvider } from '../services/payment-gateway';
import { commercialFlowService } from '../services/commercial-flow.service';
import { fcertaApiService } from '../services/fcerta-api.service';
import { followupScheduler } from '../services/followup-scheduler.service';
import { postSaleService } from '../services/post-sale.service';
import { getProviderForTenant } from '../services/whatsapp';
import { decryptIfNeeded } from '../lib/crypto';
import { recordAceleraSale } from '../services/acelera-billing.service';
import logger from '../lib/logger';

const webhookLogger = logger.child({ service: 'payment-webhook' });

let _io: any = null;
export function setPaymentWebhookIO(io: any) { _io = io; }

async function sendPaymentConfirmation(
  tenantId: string,
  contact: { id: string; remoteJid: string | null },
  message: string,
): Promise<boolean> {
  if (!contact.remoteJid) return false;

  try {
    const provider = await getProviderForTenant(tenantId);
    if (provider) {
      await provider.sendTextMessage(contact.remoteJid, message, undefined, tenantId);

      await prisma.message.create({
        data: {
          tenantId,
          contactId: contact.id,
          content: message,
          type: 'text',
          status: 'sent',
          timestamp: new Date(),
          isFromMe: true,
        },
      });

      if (_io) {
        _io.to(`tenant:${tenantId}`).emit('new_message', {
          contactId: contact.id,
          remoteJid: contact.remoteJid,
          text: message,
          fromMe: true,
          tenantId,
          timestamp: Date.now(),
        });
      }

      webhookLogger.info({ contactId: contact.id }, 'Payment confirmation sent via provider');
      return true;
    }
  } catch (err: any) {
    webhookLogger.warn({ error: err.message, contactId: contact.id }, 'Provider sendMessage failed, trying Meta API fallback');
  }

  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { metaAccessToken: true, metaPhoneId: true },
    });

    if (tenant?.metaAccessToken && tenant?.metaPhoneId) {
      const phoneNumber = contact.remoteJid.replace(/@.*$/, '');
      if (phoneNumber) {
        const axios = require('axios');
        await axios.post(
          `https://graph.facebook.com/v22.0/${tenant.metaPhoneId}/messages`,
          {
            messaging_product: 'whatsapp',
            to: phoneNumber,
            type: 'text',
            text: { body: message },
          },
          {
            headers: {
              Authorization: `Bearer ${decryptIfNeeded(tenant.metaAccessToken)}`,
              'Content-Type': 'application/json',
            },
          },
        );

        await prisma.message.create({
          data: {
            tenantId,
            contactId: contact.id,
            content: message,
            type: 'text',
            status: 'sent',
            timestamp: new Date(),
            isFromMe: true,
          },
        });

        webhookLogger.info({ contactId: contact.id }, 'Payment confirmation sent via Meta API fallback');
        return true;
      }
    }
  } catch (err: any) {
    webhookLogger.error({ error: err.message, contactId: contact.id }, 'Meta API fallback also failed');
  }

  return false;
}

async function processPaymentConfirmation(
  tenantId: string,
  quote: any,
  config: any,
  paymentId: string,
) {
  if (quote.paymentStatus === 'received') return;

  await prisma.quote.update({
    where: { id: quote.id },
    data: {
      paymentStatus: 'received',
      paymentConfirmedAt: new Date(),
      orderStatus: 'confirmed',
      externalPaymentId: paymentId,
    },
  });

  await followupScheduler.cancelFollowups(quote.id);

  const contact = quote.contact;
  if (!contact) return;

  let context: any = {};
  try { context = JSON.parse(contact.commercialData || '{}'); } catch {}

  const customerName = contact.pushName || contact.name || 'cliente';

  const isDeliveryOrder = quote.deliveryMethod === 'shipping' || context.deliveryMethod === 'shipping';

  if (isDeliveryOrder) {
    try {
      if (!context.quoteId) {
        context.quoteId = quote.id;
      }
      if (!context.deliveryAddress && quote.deliveryAddress) {
        context.deliveryAddress = quote.deliveryAddress;
        context.deliveryCep = quote.deliveryCep || context.deliveryCep;
      }
      if (!context.deliveryFee && quote.deliveryFee != null) {
        context.deliveryFee = quote.deliveryFee;
      }
      if (!context.orderTotal || context.orderTotal === 0) {
        context.orderTotal = quote.orderTotal;
      }
      if (!context.paymentMethod) {
        context.paymentMethod = quote.paymentMethod;
      }

      const confirmMsg = commercialFlowService.buildDeliveryConfirmMessage(context, config, customerName);

      await sendPaymentConfirmation(tenantId, contact, confirmMsg);

      await prisma.contact.update({
        where: { id: contact.id },
        data: {
          conversationState: 'CONFIRMING_DELIVERY_ADDRESS',
          commercialData: JSON.stringify(context),
          isBotActive: true,
          status: 'bot',
        },
      });

      if (_io) {
        _io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
          contactId: contact.id,
          remoteJid: contact.remoteJid,
          conversationState: 'CONFIRMING_DELIVERY_ADDRESS',
          isBotActive: true,
          paymentConfirmed: true,
          awaitingDeliveryConfirm: true,
          quoteId: quote.id,
        });

        _io.to(`tenant:${tenantId}`).emit('payment_confirmed', {
          quoteId: quote.id,
          contactId: contact.id,
          remoteJid: contact.remoteJid,
          customerName,
          orderTotal: quote.orderTotal,
          paymentMethod: quote.paymentMethod,
          gatewayProvider: quote.gatewayProvider,
          awaitingDeliveryConfirm: true,
        });
      }

      webhookLogger.info({
        quoteId: quote.id,
        contactId: contact.id,
        deliveryAddress: context.deliveryAddress,
      }, 'Payment confirmed — awaiting delivery address confirmation');
    } catch (err: any) {
      webhookLogger.error({ error: err.message, quoteId: quote.id }, 'Failed to initiate delivery confirmation');
    }
  } else {
    if (config.fcApiEnabled) {
      fcertaApiService.syncOrderToFC(tenantId, quote.id)
        .then(r => webhookLogger.info({ quoteId: quote.id, fcOrderId: r.fcOrderId, success: r.success }, 'Webhook FC direct sync'))
        .catch(e => webhookLogger.error({ quoteId: quote.id, error: e.message }, 'Webhook FC direct sync failed'));
    }

    try {
      const result = await commercialFlowService.confirmPayment(
        tenantId, contact.id, context, config, customerName,
      );

      await sendPaymentConfirmation(tenantId, contact, result.response);

      await prisma.contact.update({
        where: { id: contact.id },
        data: {
          conversationState: 'ORDER_CONFIRMED',
          commercialData: JSON.stringify(context),
          isBotActive: false,
          status: 'human',
        },
      });

      if (_io) {
        _io.to(`tenant:${tenantId}`).emit('contact_status_changed', {
          contactId: contact.id,
          remoteJid: contact.remoteJid,
          conversationState: 'ORDER_CONFIRMED',
          isBotActive: false,
          paymentConfirmed: true,
          quoteId: quote.id,
        });

        _io.to(`tenant:${tenantId}`).emit('payment_confirmed', {
          quoteId: quote.id,
          contactId: contact.id,
          remoteJid: contact.remoteJid,
          customerName,
          orderTotal: quote.orderTotal,
          paymentMethod: quote.paymentMethod,
          gatewayProvider: quote.gatewayProvider,
        });
      }

      webhookLogger.info({
        quoteId: quote.id,
        contactId: contact.id,
        orderTotal: quote.orderTotal,
      }, 'Payment confirmed and customer notified');
    } catch (err: any) {
      webhookLogger.error({ error: err.message, quoteId: quote.id }, 'Failed to process payment confirmation');
    }

    try {
      await postSaleService.processPostSale(tenantId, contact.id, quote.id);
    } catch (err: any) {
      webhookLogger.warn({ error: err.message }, 'Post-sale processing failed from webhook');
    }
  }

  const tenantData = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { tenantType: true },
  });
  if (tenantData?.tenantType === 'farmacia' && quote.orderTotal) {
    recordAceleraSale(tenantId, quote.id, contact.id, quote.orderTotal)
      .catch(e => webhookLogger.error({ error: e.message }, 'Acelera billing failed'));
  }
}

const contactSelect = { id: true, remoteJid: true, name: true, pushName: true, commercialData: true, conversationState: true };

const router = Router();

router.post('/payment/:tenantId', async (req, res) => {
  const { tenantId } = req.params;
  try {
    const config = await prisma.commercialConfig.findUnique({ where: { tenantId } });
    if (!config || !config.paymentGatewayProvider || config.paymentGatewayProvider === 'manual') {
      return res.status(404).json({ error: 'No payment gateway configured' });
    }

    const webhookSecret = decryptIfNeeded(config.paymentWebhookSecret) || '';

    const gateway = getPaymentGatewayProvider(
      config.paymentGatewayProvider,
      decryptIfNeeded(config.paymentGatewayApiKey) || '',
      config.paymentGatewaySandbox ?? true,
    );

    if (!gateway) {
      return res.status(404).json({ error: 'Gateway provider not found' });
    }

    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === 'string') headers[key] = value;
    }

    const rawBody = (req as any).rawBody || Buffer.from(JSON.stringify(req.body));
    const validation = gateway.validateWebhook(headers, req.body, webhookSecret, rawBody);

    if (!validation.isValid) {
      webhookLogger.warn({ tenantId, type: req.body?.type, action: req.body?.action }, 'Invalid payment webhook');
      return res.status(401).json({ error: 'Invalid webhook' });
    }

    webhookLogger.info({
      tenantId,
      event: validation.event,
      externalPaymentId: validation.externalPaymentId,
      paymentStatus: validation.paymentStatus,
    }, 'Payment webhook received');

    res.status(200).json({ received: true });

    let resolvedStatus = validation.paymentStatus;
    if (!resolvedStatus && validation.externalPaymentId && config.paymentGatewayProvider === 'mercadopago') {
      try {
        const paymentDetails = await gateway.getPaymentStatus(validation.externalPaymentId);
        resolvedStatus = paymentDetails.status === 'confirmed' ? 'confirmed' : undefined;
        webhookLogger.info({
          tenantId,
          externalPaymentId: validation.externalPaymentId,
          fetchedStatus: paymentDetails.status,
          externalReference: paymentDetails.rawResponse?.external_reference,
        }, 'Mercado Pago payment status fetched');

        if (resolvedStatus === 'confirmed') {
          let quote = await prisma.quote.findFirst({
            where: { tenantId, externalPaymentId: validation.externalPaymentId },
            include: { contact: { select: contactSelect } },
          });

          if (!quote) {
            const extRef = paymentDetails.rawResponse?.external_reference;
            if (extRef) {
              quote = await prisma.quote.findFirst({
                where: {
                  tenantId,
                  OR: [
                    { id: extRef },
                    { externalPaymentId: extRef },
                  ],
                },
                include: { contact: { select: contactSelect } },
              });
            }
          }

          if (quote) {
            await processPaymentConfirmation(tenantId, quote, config, validation.externalPaymentId);
          } else {
            webhookLogger.warn({
              tenantId,
              externalPaymentId: validation.externalPaymentId,
              externalReference: paymentDetails.rawResponse?.external_reference,
            }, 'Payment confirmed but no matching quote found');
          }
        }
      } catch (err: any) {
        webhookLogger.error({ error: err.message }, 'Failed to fetch Mercado Pago payment status');
      }
    } else if (resolvedStatus === 'confirmed' && validation.externalPaymentId) {
      const quote = await prisma.quote.findFirst({
        where: { tenantId, externalPaymentId: validation.externalPaymentId },
        include: { contact: { select: contactSelect } },
      });

      if (quote) {
        await processPaymentConfirmation(tenantId, quote, config, validation.externalPaymentId);
      }
    }
  } catch (error: any) {
    webhookLogger.error({ tenantId, error: error.message }, 'Payment webhook processing error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal error' });
    }
  }
});

router.post('/payment-test/:tenantId', async (req, res) => {
  const { tenantId } = req.params;
  const { amount, description, billingType } = req.body;

  try {
    const config = await prisma.commercialConfig.findUnique({ where: { tenantId } });
    if (!config || !config.paymentGatewayProvider || config.paymentGatewayProvider === 'manual') {
      return res.status(400).json({ error: 'Nenhum gateway de pagamento configurado para este tenant.' });
    }

    const gateway = getPaymentGatewayProvider(
      config.paymentGatewayProvider,
      decryptIfNeeded(config.paymentGatewayApiKey) || '',
      config.paymentGatewaySandbox ?? true,
    );

    if (!gateway) {
      return res.status(400).json({ error: 'Provider não encontrado.' });
    }

    const appDomain = process.env.REPLIT_DOMAINS || process.env.REPLIT_DEV_DOMAIN || '';
    const notificationUrl = appDomain ? `https://${appDomain}/webhook/payment/${tenantId}` : undefined;

    const result = await gateway.createPayment({
      amount: amount || 10.00,
      description: description || 'Teste de Pagamento Acelera',
      customerName: 'Teste Acelera',
      billingType: billingType || 'PIX',
      externalReference: `test-${Date.now()}`,
      notificationUrl,
    });

    webhookLogger.info({
      tenantId,
      success: result.success,
      externalPaymentId: result.externalPaymentId,
      paymentLink: result.paymentLink,
    }, 'Payment test executed');

    return res.json({
      success: result.success,
      externalPaymentId: result.externalPaymentId,
      paymentLink: result.paymentLink,
      pixCopyPaste: result.pixCopyPaste,
      status: result.status,
      error: result.error,
      sandbox: config.paymentGatewaySandbox,
      webhookUrl: notificationUrl,
    });
  } catch (error: any) {
    webhookLogger.error({ tenantId, error: error.message }, 'Payment test failed');
    return res.status(500).json({ error: error.message });
  }
});

router.post('/payment-simulate-confirm/:tenantId', async (req, res) => {
  const { tenantId } = req.params;
  const { quoteId } = req.body;

  try {
    const config = await prisma.commercialConfig.findUnique({ where: { tenantId } });
    if (!config) {
      return res.status(400).json({ error: 'Config não encontrada.' });
    }

    const quote = quoteId
      ? await prisma.quote.findFirst({
          where: { tenantId, id: quoteId },
          include: { contact: { select: contactSelect } },
        })
      : await prisma.quote.findFirst({
          where: { tenantId, paymentStatus: { in: ['awaiting', 'pending'] } },
          orderBy: { createdAt: 'desc' },
          include: { contact: { select: contactSelect } },
        });

    if (!quote) {
      return res.status(404).json({ error: 'Nenhum orçamento pendente encontrado para simular confirmação.' });
    }

    await processPaymentConfirmation(tenantId, quote, config, quote.externalPaymentId || `sim-${Date.now()}`);

    webhookLogger.info({ tenantId, quoteId: quote.id }, 'Payment confirmation simulated');

    return res.json({
      success: true,
      quoteId: quote.id,
      contactName: quote.contact?.pushName || quote.contact?.name || 'N/A',
      orderTotal: quote.orderTotal,
      message: 'Confirmação simulada com sucesso! O cliente receberia a mensagem de confirmação via WhatsApp.',
    });
  } catch (error: any) {
    webhookLogger.error({ tenantId, error: error.message }, 'Payment simulation failed');
    return res.status(500).json({ error: error.message });
  }
});

export default router;
