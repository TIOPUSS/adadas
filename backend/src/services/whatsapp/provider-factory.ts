import { prisma } from '../../lib/prisma';
import logger from '../../lib/logger';
import type { WhatsAppProvider } from './types';

const factoryLogger = logger.child({ service: 'whatsapp-factory' });

let metaProviderInstance: WhatsAppProvider | null = null;
let baileysProviderInstance: WhatsAppProvider | null = null;
let storedIO: any = null;

export function getMetaProvider(): WhatsAppProvider {
  if (!metaProviderInstance) {
    const { MetaWhatsAppProvider } = require('./meta.provider');
    metaProviderInstance = new MetaWhatsAppProvider();
    if (storedIO) metaProviderInstance!.setSocketIO(storedIO);
  }
  return metaProviderInstance!;
}

export function getBaileysProvider(): WhatsAppProvider {
  if (!baileysProviderInstance) {
    const { BaileysWhatsAppProvider } = require('./baileys.provider');
    baileysProviderInstance = new BaileysWhatsAppProvider();
    if (storedIO) baileysProviderInstance!.setSocketIO(storedIO);
  }
  return baileysProviderInstance!;
}

export async function getProviderForTenant(tenantId: string): Promise<WhatsAppProvider> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { whatsappProvider: true, metaPhoneId: true, metaAccessToken: true },
  });

  if (!tenant) {
    factoryLogger.warn({ tenantId }, 'Tenant not found, defaulting to meta provider');
    return getMetaProvider();
  }

  const providerType = tenant.whatsappProvider || 'meta';

  if (providerType === 'baileys') {
    return getBaileysProvider();
  }

  return getMetaProvider();
}

export function getProviderByName(name: 'meta' | 'baileys'): WhatsAppProvider {
  if (name === 'baileys') return getBaileysProvider();
  return getMetaProvider();
}

export function setSocketIOForAll(io: any): void {
  storedIO = io;
  if (metaProviderInstance) metaProviderInstance.setSocketIO(io);
  if (baileysProviderInstance) baileysProviderInstance.setSocketIO(io);
}
