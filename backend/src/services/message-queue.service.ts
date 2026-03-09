import PgBoss from 'pg-boss';
import { prisma } from '../lib/prisma';
import logger from '../lib/logger';

const mqLogger = logger.child({ service: 'message-queue' });

const INBOUND_QUEUE = 'whatsapp-inbound';
const OUTBOUND_QUEUE = 'whatsapp-outbound';
const OUTBOUND_RETRY_QUEUE = 'whatsapp-outbound-retry';

const DEDUP_CACHE_SIZE = 10000;
const DEDUP_TTL_MS = 30 * 60 * 1000;

export interface InboundJobData {
  webhookMessageId: string;
  tenantId: string;
  remoteJid: string;
  messageText: string;
  normalizedJson: string;
  pushName: string;
  providerName: 'meta' | 'baileys';
  receivedAt: number;
}

export interface OutboundJobData {
  tenantId: string;
  remoteJid: string;
  content: string;
  providerName: 'meta' | 'baileys';
  senderUserId?: string;
  templateName?: string;
  templateLanguage?: string;
  templateComponents?: any[];
  retryCount: number;
  maxRetries: number;
  originalJobId?: string;
}

interface DedupEntry {
  timestamp: number;
}

class MessageQueueService {
  private boss: PgBoss | null = null;
  private started = false;
  private dedupCache = new Map<string, DedupEntry>();
  private dedupCleanupInterval: NodeJS.Timeout | null = null;
  private inboundHandler: ((job: InboundJobData) => Promise<void>) | null = null;
  private outboundRetryHandler: ((job: OutboundJobData) => Promise<void>) | null = null;

  async initialize(): Promise<void> {
    if (this.started) return;

    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      mqLogger.warn('DATABASE_URL not set, message queue disabled');
      return;
    }

    try {
      this.boss = new PgBoss({
        connectionString: databaseUrl,
        schema: 'pgboss',
        retryLimit: 3,
        retryDelay: 30,
        retryBackoff: true,
        expireInMinutes: 60,
        archiveCompletedAfterSeconds: 60 * 60 * 24,
        deleteAfterDays: 7,
      });

      this.boss.on('error', (error) => {
        mqLogger.error({ error: error.message }, 'pg-boss message queue error');
      });

      await this.boss.start();
      this.started = true;

      await this.boss.work(INBOUND_QUEUE, async (job: any) => {
        if (this.inboundHandler) {
          await this.inboundHandler(job.data as InboundJobData);
        }
      });

      await this.boss.work(OUTBOUND_RETRY_QUEUE, async (job: any) => {
        if (this.outboundRetryHandler) {
          await this.outboundRetryHandler(job.data as OutboundJobData);
        }
      });

      this.dedupCleanupInterval = setInterval(() => this.cleanupDedupCache(), 5 * 60 * 1000);

      setInterval(() => this.cleanupPersistentDedup(), 30 * 60 * 1000);

      mqLogger.info('Message queue service initialized');
    } catch (error: any) {
      mqLogger.error({ error: error.message }, 'Failed to initialize message queue');
    }
  }

  onInbound(handler: (job: InboundJobData) => Promise<void>): void {
    this.inboundHandler = handler;
  }

  onOutboundRetry(handler: (job: OutboundJobData) => Promise<void>): void {
    this.outboundRetryHandler = handler;
  }

  private markMemoryCache(messageId: string): void {
    this.dedupCache.set(messageId, { timestamp: Date.now() });
    if (this.dedupCache.size > DEDUP_CACHE_SIZE) {
      const entries = Array.from(this.dedupCache.entries());
      entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
      const toRemove = entries.slice(0, Math.floor(DEDUP_CACHE_SIZE * 0.3));
      for (const [key] of toRemove) this.dedupCache.delete(key);
    }
  }

  private isInMemoryCache(messageId: string): boolean {
    const existing = this.dedupCache.get(messageId);
    if (existing) {
      if (Date.now() - existing.timestamp < DEDUP_TTL_MS) return true;
      this.dedupCache.delete(messageId);
    }
    return false;
  }

  /**
   * Atomic deduplication using INSERT ... ON CONFLICT DO NOTHING.
   * Returns true if this messageId was freshly inserted (not a duplicate),
   * false if it already existed (is a duplicate).
   * This is race-condition safe even under high concurrency.
   */
  private async atomicDedupInsert(messageId: string): Promise<boolean> {
    try {
      const expiresAt = new Date(Date.now() + DEDUP_TTL_MS);
      // Raw SQL for atomic INSERT ... ON CONFLICT DO NOTHING
      const result = await prisma.$executeRaw`
        INSERT INTO message_dedup (id, "processedAt", "expiresAt")
        VALUES (${messageId}, NOW(), ${expiresAt})
        ON CONFLICT (id) DO NOTHING
      `;
      // result === 1 means inserted (not a duplicate), 0 means duplicate
      return result === 1;
    } catch (err: any) {
      mqLogger.warn({ err: err.message, messageId }, 'Atomic dedup insert failed, allowing through');
      return true; // Fail open — better to process twice than drop
    }
  }

  isDuplicate(messageId: string): boolean {
    return this.isInMemoryCache(messageId);
  }

  markProcessed(messageId: string): void {
    this.markMemoryCache(messageId);
    void this.atomicDedupInsert(messageId);
  }

  async enqueueInbound(data: InboundJobData): Promise<string | null> {
    if (!this.boss || !this.started) {
      mqLogger.warn('Queue not ready, processing inline');
      return null;
    }

    // Fast path: check in-memory cache first (no DB round trip)
    if (this.isInMemoryCache(data.webhookMessageId)) {
      mqLogger.debug({ msgId: data.webhookMessageId }, 'Duplicate webhook message (memory cache), skipping');
      return 'dedup';
    }

    // Atomic DB insert — prevents race conditions under high concurrency
    const isNew = await this.atomicDedupInsert(data.webhookMessageId);
    if (!isNew) {
      mqLogger.debug({ msgId: data.webhookMessageId }, 'Duplicate webhook message (atomic DB dedup), skipping');
      this.markMemoryCache(data.webhookMessageId);
      return 'dedup';
    }

    // Mark memory cache after confirmed insert
    this.markMemoryCache(data.webhookMessageId);

    try {
      const jobId = await this.boss.send(INBOUND_QUEUE, data, {
        retryLimit: 2,
        retryDelay: 15,
        retryBackoff: true,
      });
      if (jobId) return jobId;
      mqLogger.warn({ msgId: data.webhookMessageId }, 'pg-boss send returned null, processing inline');
      if (this.inboundHandler) await this.inboundHandler(data);
      return 'inline';
    } catch (error: any) {
      if (error.message?.includes('singleton')) {
        mqLogger.debug({ msgId: data.webhookMessageId }, 'Singleton prevented duplicate job');
        return 'dedup';
      }
      mqLogger.error({ error: error.message, msgId: data.webhookMessageId }, 'Failed to enqueue inbound message');
      return null;
    }
  }

  async enqueueOutboundRetry(data: OutboundJobData): Promise<string | null> {
    if (!this.boss || !this.started) return null;

    const delaySeconds = Math.min(30 * Math.pow(2, data.retryCount), 300);

    try {
      const jobId = await this.boss.send(OUTBOUND_RETRY_QUEUE, data, {
        retryLimit: 0,
        startAfter: new Date(Date.now() + delaySeconds * 1000).toISOString(),
        singletonKey: `outbound-${data.remoteJid}-${Date.now()}`,
      });
      mqLogger.info({
        remoteJid: data.remoteJid,
        retry: data.retryCount,
        delaySeconds,
      }, 'Outbound message retry queued');
      return jobId || null;
    } catch (error: any) {
      mqLogger.error({ error: error.message }, 'Failed to enqueue outbound retry');
      return null;
    }
  }

  async getQueueStats(): Promise<{
    inbound: { queued: number; active: number; failed: number };
    outbound: { queued: number; active: number; failed: number };
    dedupCacheSize: number;
  }> {
    if (!this.boss) {
      return {
        inbound: { queued: 0, active: 0, failed: 0 },
        outbound: { queued: 0, active: 0, failed: 0 },
        dedupCacheSize: 0,
      };
    }

    const getStats = async (queueName: string) => {
      try {
        const size = await this.boss!.getQueueSize(queueName);
        return { queued: size || 0, active: 0, failed: 0 };
      } catch {
        return { queued: 0, active: 0, failed: 0 };
      }
    };

    return {
      inbound: await getStats(INBOUND_QUEUE),
      outbound: await getStats(OUTBOUND_RETRY_QUEUE),
      dedupCacheSize: this.dedupCache.size,
    };
  }

  private async cleanupPersistentDedup(): Promise<void> {
    try {
      const deleted = await prisma.messageDedup.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
      if (deleted.count > 0) {
        mqLogger.debug({ deleted: deleted.count }, 'Persistent dedup cleanup');
      }
    } catch (err: any) {
      mqLogger.error({ error: err.message }, 'Failed to cleanup persistent dedup');
    }
  }

  private cleanupDedupCache(): void {
    const now = Date.now();
    let removed = 0;
    for (const [key, entry] of this.dedupCache) {
      if (now - entry.timestamp > DEDUP_TTL_MS) {
        this.dedupCache.delete(key);
        removed++;
      }
    }
    if (removed > 0) {
      mqLogger.debug({ removed, remaining: this.dedupCache.size }, 'Dedup cache cleanup');
    }
  }

  async scheduleMetaTokenRefresh(handler: () => Promise<void>): Promise<void> {
    if (!this.boss || !this.started) {
      mqLogger.warn('Queue not ready, meta-token-refresh schedule skipped');
      return;
    }

    const jobName = 'meta-token-refresh';

    await this.boss.schedule(jobName, '0 3 * * *', {}, {
      retryLimit: 2,
      retryDelay: 300,
    });

    await this.boss.work(jobName, async () => {
      mqLogger.info('meta-token-refresh job started');
      await handler();
      mqLogger.info('meta-token-refresh job completed');
    });

    mqLogger.info('meta-token-refresh job scheduled (daily at 03:00 UTC)');
  }

  async stop(): Promise<void> {
    if (this.dedupCleanupInterval) {
      clearInterval(this.dedupCleanupInterval);
    }
    if (this.boss) {
      await this.boss.stop({ timeout: 10000 });
      this.started = false;
      mqLogger.info('Message queue stopped');
    }
  }

  get isReady(): boolean {
    return this.started && this.boss !== null;
  }
}

export const messageQueue = new MessageQueueService();
