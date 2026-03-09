import { prisma } from '../lib/prisma';
import { fcertaApiService } from './fcerta-api.service';
import logger from '../lib/logger';

const pollingLogger = logger.child({ service: 'fcerta-polling' });

class FCertaPollingService {
  private intervalHandles: Map<string, NodeJS.Timeout> = new Map();
  private isRunning = false;

  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    pollingLogger.info('FC polling service starting');

    await this.setupPollingForAllTenants();

    setInterval(() => this.setupPollingForAllTenants(), 60 * 60 * 1000);
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    for (const [tenantId, handle] of this.intervalHandles) {
      clearInterval(handle);
      pollingLogger.info({ tenantId }, 'Stopped FC polling for tenant');
    }
    this.intervalHandles.clear();
  }

  private async setupPollingForAllTenants(): Promise<void> {
    try {
      const configs = await prisma.commercialConfig.findMany({
        where: {
          fcApiEnabled: true,
          fcAutoSyncOrders: true,
        },
        select: {
          tenantId: true,
          fcSyncInterval: true,
        },
      });

      const activeIds = new Set(configs.map((c: any) => c.tenantId));

      for (const [tenantId, handle] of this.intervalHandles) {
        if (!activeIds.has(tenantId)) {
          clearInterval(handle);
          this.intervalHandles.delete(tenantId);
          pollingLogger.info({ tenantId }, 'Stopped polling for disabled tenant');
        }
      }

      for (const config of configs) {
        if (!this.intervalHandles.has(config.tenantId)) {
          this.startPollingForTenant(config.tenantId, config.fcSyncInterval || 5);
        }
      }
    } catch (error: any) {
      pollingLogger.error({ error: error.message }, 'Failed to setup FC polling');
    }
  }

  private startPollingForTenant(tenantId: string, intervalMinutes: number): void {
    const intervalMs = Math.max(intervalMinutes, 2) * 60 * 1000;
    const activePolls = new Set<string>();

    const handle = setInterval(async () => {
      if (activePolls.has(tenantId)) {
        pollingLogger.warn({ tenantId }, 'FC poll already running for tenant, skipping');
        return;
      }
      activePolls.add(tenantId);
      try {
        const updated = await fcertaApiService.checkOrderStatusUpdates(tenantId);
        if (updated > 0) {
          pollingLogger.info({ tenantId, updated }, 'FC status poll found updates');
        }
      } catch (error: any) {
        pollingLogger.error({ tenantId, error: error.message }, 'FC status poll error');
      } finally {
        activePolls.delete(tenantId);
      }
    }, intervalMs);

    this.intervalHandles.set(tenantId, handle);
    pollingLogger.info({ tenantId, intervalMinutes }, 'Started FC polling for tenant');
  }

  async pollNow(tenantId: string): Promise<number> {
    return fcertaApiService.checkOrderStatusUpdates(tenantId);
  }
}

export const fcertaPollingService = new FCertaPollingService();
