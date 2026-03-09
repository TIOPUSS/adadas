import { PrismaClient } from '@prisma/client';
import { encrypt, isEncrypted } from '../lib/crypto';

const prisma = new PrismaClient();

const TENANT_KEY_FIELDS = [
  'googleApiKey', 'openaiApiKey', 'groqApiKey',
  'metaAccessToken', 'metaVerifyToken', 'metaAppSecret',
];

const COMMERCIAL_KEY_FIELDS = [
  'paymentGatewayApiKey', 'paymentGatewaySecret', 'paymentWebhookSecret',
];

async function encryptExistingKeys() {
  console.log('Starting encryption of existing plaintext keys...\n');

  const tenants = await prisma.tenant.findMany({
    select: {
      id: true, name: true,
      googleApiKey: true, openaiApiKey: true, groqApiKey: true,
      metaAccessToken: true, metaVerifyToken: true, metaAppSecret: true,
    },
  });

  let tenantKeysEncrypted = 0;

  for (const tenant of tenants) {
    const updates: Record<string, string> = {};

    for (const field of TENANT_KEY_FIELDS) {
      const value = (tenant as Record<string, string | null>)[field];
      if (value && !isEncrypted(value)) {
        updates[field] = encrypt(value);
        tenantKeysEncrypted++;
      }
    }

    if (Object.keys(updates).length > 0) {
      await prisma.tenant.update({
        where: { id: tenant.id },
        data: updates,
      });
      console.log(`  Tenant "${tenant.name}" (${tenant.id}): encrypted ${Object.keys(updates).length} key(s) - [${Object.keys(updates).join(', ')}]`);
    } else {
      console.log(`  Tenant "${tenant.name}" (${tenant.id}): no plaintext keys found`);
    }
  }

  const configs = await prisma.commercialConfig.findMany({
    select: {
      id: true, tenantId: true,
      paymentGatewayApiKey: true, paymentGatewaySecret: true, paymentWebhookSecret: true,
    },
  });

  let commercialKeysEncrypted = 0;

  for (const config of configs) {
    const updates: Record<string, string> = {};

    for (const field of COMMERCIAL_KEY_FIELDS) {
      const value = (config as Record<string, string | null>)[field];
      if (value && !isEncrypted(value)) {
        updates[field] = encrypt(value);
        commercialKeysEncrypted++;
      }
    }

    if (Object.keys(updates).length > 0) {
      await prisma.commercialConfig.update({
        where: { id: config.id },
        data: updates,
      });
      console.log(`  CommercialConfig (tenant ${config.tenantId}): encrypted ${Object.keys(updates).length} key(s) - [${Object.keys(updates).join(', ')}]`);
    }
  }

  console.log(`\nDone! Encrypted ${tenantKeysEncrypted} tenant key(s) and ${commercialKeysEncrypted} commercial key(s).`);
}

encryptExistingKeys()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
