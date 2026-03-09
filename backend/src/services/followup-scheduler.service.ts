import PgBoss from 'pg-boss';
import { prisma } from '../lib/prisma';
import logger from '../lib/logger';
import { formatInTimeZone, toDate } from 'date-fns-tz';

const followupLogger = logger.child({ service: 'followup-scheduler' });

export interface FollowupJobData {
  tenantId: string;
  contactId: string;
  quoteId: string;
  step: '2h' | '24h' | '48h';
  customerName: string;
  orderTotal: number;
}

class FollowupSchedulerService {
  private boss: PgBoss | null = null;
  private started = false;

  async initialize(): Promise<void> {
    if (this.started) return;

    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      followupLogger.warn('DATABASE_URL not set, follow-up scheduler disabled');
      return;
    }

    try {
      this.boss = new PgBoss({
        connectionString: databaseUrl,
        schema: 'pgboss',
        retryLimit: 2,
        retryDelay: 60,
        expireInMinutes: 60,
        archiveCompletedAfterSeconds: 60 * 60 * 24 * 7,
        deleteAfterDays: 14,
      });

      this.boss.on('error', (error) => {
        followupLogger.error({ error: error.message }, 'pg-boss error');
      });

      await this.boss.start();
      this.started = true;

      await this.boss.work('followup-reminder', async (job: any) => {
        await this.processFollowupJob(job.data as FollowupJobData);
      });

      followupLogger.info('Follow-up scheduler initialized');
    } catch (error: any) {
      followupLogger.error({ error: error.message }, 'Failed to initialize follow-up scheduler');
    }
  }

  async scheduleFollowups(data: {
    tenantId: string;
    contactId: string;
    quoteId: string;
    customerName: string;
    orderTotal: number;
  }): Promise<void> {
    if (!this.boss || !this.started) {
      followupLogger.warn('Scheduler not initialized, skipping follow-up scheduling');
      return;
    }

    const [config, tenant] = await Promise.all([
      prisma.commercialConfig.findUnique({
        where: { tenantId: data.tenantId },
      }),
      prisma.tenant.findUnique({
        where: { id: data.tenantId },
        select: { timezone: true },
      }),
    ]);

    if (!config?.followupEnabled) {
      followupLogger.info({ tenantId: data.tenantId }, 'Follow-up disabled for tenant');
      return;
    }

    const timezone = tenant?.timezone || 'America/Sao_Paulo';

    const steps: { step: FollowupJobData['step']; delayMinutes: number }[] = [
      { step: '2h', delayMinutes: config.followup2hDelay || 120 },
      { step: '24h', delayMinutes: config.followup24hDelay || 1440 },
      { step: '48h', delayMinutes: config.followup48hDelay || 2880 },
    ];

    for (const { step, delayMinutes } of steps) {
      const startAfter = new Date(Date.now() + delayMinutes * 60 * 1000);
      const singletonKey = `followup-${data.quoteId}-${step}`;

      try {
        await this.boss.send('followup-reminder', {
          ...data,
          step,
        } as FollowupJobData, {
          startAfter,
          singletonKey,
          retryLimit: 1,
        });

        followupLogger.info({
          quoteId: data.quoteId,
          step,
          scheduledFor: formatInTimeZone(startAfter, timezone, "yyyy-MM-dd HH:mm:ssXXX"),
          timezone,
        }, 'Follow-up job scheduled');
      } catch (error: any) {
        followupLogger.error({
          quoteId: data.quoteId,
          step,
          error: error.message,
        }, 'Failed to schedule follow-up');
      }
    }
  }

  async cancelFollowups(quoteId: string): Promise<void> {
    if (!this.boss || !this.started) return;

    await this.cancelFollowupsByQuoteId(quoteId);
  }

  async cancelFollowupsByQuoteId(quoteId: string): Promise<void> {
    if (!this.boss || !this.started) return;

    try {
      const sql = `
        UPDATE pgboss.job 
        SET state = 'cancelled' 
        WHERE name = 'followup-reminder' 
        AND state IN ('created', 'retry') 
        AND data->>'quoteId' = $1
      `;
      await prisma.$executeRawUnsafe(sql, quoteId);
      followupLogger.info({ quoteId }, 'Follow-up jobs cancelled via SQL');
    } catch (error: any) {
      followupLogger.warn({ quoteId, error: error.message }, 'SQL cancellation failed');
    }
  }

  private async processFollowupJob(data: FollowupJobData): Promise<void> {
    followupLogger.info({
      quoteId: data.quoteId,
      step: data.step,
      contactId: data.contactId,
    }, 'Processing follow-up job');

    try {
      const quote = await prisma.quote.findUnique({
        where: { id: data.quoteId },
      });

      if (!quote) {
        followupLogger.warn({ quoteId: data.quoteId }, 'Quote not found, skipping follow-up');
        return;
      }

      if (quote.paymentStatus === 'received' || quote.paymentStatus === 'confirmed' || quote.orderStatus === 'confirmed') {
        followupLogger.info({ quoteId: data.quoteId }, 'Payment already confirmed, skipping follow-up');
        return;
      }

      const config = await prisma.commercialConfig.findUnique({
        where: { tenantId: data.tenantId },
      });

      if (!config?.followupEnabled) return;

      const contact = await prisma.contact.findUnique({
        where: { id: data.contactId },
        select: { id: true, remoteJid: true, tenantId: true },
      });

      if (!contact) return;

      const tenant = await prisma.tenant.findUnique({
        where: { id: data.tenantId },
        select: { metaAccessToken: true, metaPhoneId: true },
      });

      if (!tenant?.metaAccessToken || !tenant?.metaPhoneId) return;

      let messageTemplate = '';
      let shouldApplyCoupon = false;

      switch (data.step) {
        case '2h':
          messageTemplate = config.followup2hMessage || '';
          break;
        case '24h':
          messageTemplate = config.followup24hMessage || '';
          break;
        case '48h':
          messageTemplate = config.followup48hMessage || '';
          shouldApplyCoupon = true;
          break;
      }

      if (!messageTemplate) return;

      let couponValue = 0;
      let valorComCupom = data.orderTotal;

      if (shouldApplyCoupon && config.followupCouponPercent > 0) {
        const couponPercent = config.followupCouponPercent;
        couponValue = data.orderTotal * (couponPercent / 100);
        valorComCupom = data.orderTotal - couponValue;

        await prisma.quote.update({
          where: { id: data.quoteId },
          data: {
            followupCouponApplied: true,
            followupCouponPercent: couponPercent,
          },
        });
      }

      const message = messageTemplate
        .replace(/\{\{nome_cliente\}\}/g, data.customerName)
        .replace(/\{\{valor_total\}\}/g, data.orderTotal.toFixed(2))
        .replace(/\{\{percentual_cupom\}\}/g, (config.followupCouponPercent || 5).toString())
        .replace(/\{\{valor_com_cupom\}\}/g, valorComCupom.toFixed(2))
        .replace(/\{\{[a-z_]+\}\}/g, '');

      if (!contact.remoteJid) return;

      const { getProviderForTenant } = require('./whatsapp');
      const provider = await getProviderForTenant(data.tenantId);
      await provider.sendTextMessage(contact.remoteJid, message.trim(), undefined, data.tenantId);

      await prisma.message.create({
        data: {
          tenantId: data.tenantId,
          contactId: data.contactId,
          content: message.trim(),
          type: 'text',
          status: 'sent',
          timestamp: new Date(),
          isFromMe: true,
        },
      });

      const currentContact = await prisma.contact.findUnique({
        where: { id: data.contactId },
        select: { isBotActive: true, conversationState: true },
      });
      const wasInHumanHandoff = currentContact && !currentContact.isBotActive &&
        ['HUMAN_HANDOFF', 'COMMERCIAL_HANDOFF', 'ROUTED'].includes(currentContact.conversationState || '');

      await prisma.contact.update({
        where: { id: data.contactId },
        data: {
          conversationState: 'PAYMENT_FOLLOWUP',
          isBotActive: wasInHumanHandoff ? false : true,
        },
      });

      followupLogger.info({
        quoteId: data.quoteId,
        step: data.step,
        contactId: data.contactId,
      }, 'Follow-up message sent');

    } catch (error: any) {
      followupLogger.error({
        quoteId: data.quoteId,
        step: data.step,
        error: error.message,
      }, 'Failed to process follow-up job');
      throw error;
    }
  }

  async stop(): Promise<void> {
    if (this.boss) {
      await this.boss.stop();
      this.started = false;
      followupLogger.info('Follow-up scheduler stopped');
    }
  }

  isRunning(): boolean {
    return this.started;
  }
}

export const followupScheduler = new FollowupSchedulerService();
