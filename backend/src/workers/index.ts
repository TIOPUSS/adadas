import { Server } from 'socket.io';
import { followupScheduler } from '../services/followup-scheduler.service';
import { messageQueue } from '../services/message-queue.service';
import { fcertaPollingService } from '../services/fcerta-polling.service';
import { refreshAllTenantTokens } from '../services/meta-token-refresh.service';
import { runMediaCleanup } from './media-cleanup.worker';
import logger from '../lib/logger';

const MEDIA_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000; // Daily

export async function initializeBackgroundJobs(io: Server, defaultProvider: string) {
    logger.info('Initializing background workers and schedulers...');

    // 1. Follow-up Scheduler
    followupScheduler.initialize().catch((err: any) => {
        logger.warn({ error: err.message }, 'Follow-up scheduler initialization failed');
    });

    // 2. Message Queue Worker (outbound retry + inbound handler)
    messageQueue.initialize().then(() => {
        console.log('[WORKER] Inbound handler registered');
        messageQueue.onInbound(async (job) => {
            console.log(`[WORKER] Processing inbound: ${job.remoteJid} text="${job.messageText}"`);
            try {
                const { getProviderByName } = await import('../services/whatsapp');
                const provider = getProviderByName(job.providerName);
                if (!provider) {
                    console.log(`[WORKER] Provider ${job.providerName} not found!`);
                    logger.error({ providerName: job.providerName }, 'Provider not found for inbound job');
                    return;
                }

                const { persistInboundMessage, processInboundTriage } = await import('../services/whatsapp/message-processor');
                const { prisma } = await import('../lib/prisma');
                const normalized = JSON.parse(job.normalizedJson);

                const { contactId } = await persistInboundMessage(normalized, job.pushName, job.tenantId);
                console.log(`[WORKER] Message persisted, contactId=${contactId}`);

                // 2. Update Contact lastMessageAt
                await prisma.contact.update({
                    where: { tenantId_remoteJid: { tenantId: job.tenantId, remoteJid: job.remoteJid } },
                    data: { lastMessageAt: new Date() },
                }).catch(() => {});

                // 3. Emit to socket BEFORE triage (so UI shows message immediately)
                if (io) {
                    io.to(`tenant:${job.tenantId}`).emit('new_message', {
                        ...normalized,
                        contactId,
                        remoteJid: job.remoteJid,
                        text: job.messageText,
                        fromMe: normalized.key?.fromMe ?? false,
                        tenantId: job.tenantId,
                    });
                }

                // 4. Process Triage/Bot logic
                await processInboundTriage(
                    job.tenantId,
                    job.remoteJid,
                    job.messageText,
                    normalized,
                    provider,
                    io,
                );
            } catch (error: any) {
                logger.error({ error: error.message, msgId: job.webhookMessageId }, 'Failed to process inbound message job');
                throw error; // Let pg-boss retry
            }
        });

        messageQueue.onOutboundRetry(async (job) => {
            try {
                const { getProviderByName } = await import('../services/whatsapp');
                const provider = getProviderByName(job.providerName);
                if (provider) {
                    if (job.templateName) {
                        await provider.sendTemplateMessage(
                            job.remoteJid,
                            job.templateName,
                            job.templateLanguage || 'pt_BR',
                            job.templateComponents || [],
                            job.senderUserId,
                            job.tenantId,
                        );
                    } else {
                        await provider.sendTextMessage(job.remoteJid, job.content, job.senderUserId, job.tenantId);
                    }
                    logger.info({ remoteJid: job.remoteJid, retry: job.retryCount }, 'Outbound retry succeeded');
                }
            } catch (error: any) {
                logger.warn({ remoteJid: job.remoteJid, retry: job.retryCount, error: error.message }, 'Outbound retry failed');
                if (job.retryCount < job.maxRetries) {
                    await messageQueue.enqueueOutboundRetry({
                        ...job,
                        retryCount: job.retryCount + 1,
                    });
                } else {
                    logger.error({ remoteJid: job.remoteJid, tenantId: job.tenantId, content: job.content?.substring(0, 50) }, 'Outbound message permanently failed after max retries');
                    try {
                        const { prisma } = await import('../lib/prisma');
                        const contact = await prisma.contact.findUnique({
                            where: { tenantId_remoteJid: { tenantId: job.tenantId, remoteJid: job.remoteJid } },
                            select: { id: true },
                        });
                        if (contact) {
                            await prisma.message.create({
                                data: {
                                    id: `delivery_failed_${contact.id}_${Date.now()}`,
                                    tenantId: job.tenantId,
                                    contactId: contact.id,
                                    content: `[Sistema] Falha permanente na entrega da mensagem após ${job.maxRetries + 1} tentativas. Mensagem: "${job.content?.substring(0, 100)}..."`,
                                    type: 'system',
                                    timestamp: new Date(),
                                    status: 'failed',
                                    senderId: null,
                                },
                            });
                        }
                    } catch { }
                }
            }
        });
    }).catch((err: any) => {
        logger.warn({ error: err.message }, 'Message queue initialization failed');
    });

    // 3. Meta Token Auto-Refresh (daily cron via pg-boss)
    messageQueue.scheduleMetaTokenRefresh(() => refreshAllTenantTokens(io)).catch((err: any) => {
        logger.warn({ error: err.message }, 'Meta token refresh schedule failed');
    });

    // 4. Formula Certa Polling
    fcertaPollingService.start().catch((err: any) => {
        logger.warn({ error: err.message }, 'FC polling service initialization failed');
    });

    // 4. Baileys specific initialization (if default provider)
    if (defaultProvider === 'baileys') {
        try {
            const { getBaileysProvider } = require('../services/whatsapp');
            const baileysProvider = getBaileysProvider();
            baileysProvider.setSocketIO(io);
            baileysProvider.connect();

            let syncAttempts = 0;
            const maxAttempts = 12;
            const tryAutoSync = async () => {
                syncAttempts++;
                try {
                    const status = baileysProvider.getStatus();
                    if (status.status === 'open') {
                        logger.info('WhatsApp connected, syncing contacts...');
                        await baileysProvider.syncToDb();
                        logger.info('Sync completed.');
                        return;
                    }
                    if (syncAttempts < maxAttempts) {
                        setTimeout(tryAutoSync, 5000);
                    }
                } catch (e) {
                    logger.error({ err: e }, 'Auto-sync error');
                }
            };
            setTimeout(tryAutoSync, 5000);
        } catch (err: any) {
            logger.error({ err }, 'Failed to initialize Baileys provider in background workers');
        }
    }

    // 5. Media Cleanup Worker — runs daily at startup and then every 24h
    const scheduleMediaCleanup = () => {
        runMediaCleanup().catch((err: any) => {
            logger.warn({ error: err.message }, 'Media cleanup failed');
        });
        setTimeout(scheduleMediaCleanup, MEDIA_CLEANUP_INTERVAL_MS);
    };
    // Run 1 minute after startup to avoid competing with initialization
    setTimeout(scheduleMediaCleanup, 60_000);
    logger.info('Media cleanup worker scheduled (daily)');
}
