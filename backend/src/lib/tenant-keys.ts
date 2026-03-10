import { prisma } from './prisma';
import { decryptIfNeeded } from './crypto';

export interface TenantApiKeys {
    googleApiKey: string | null;
    openaiApiKey: string | null;
    groqApiKey: string | null;
    metaAccessToken: string | null;
    metaPhoneId: string | null;
    metaWabaId: string | null;
    metaVerifyToken: string | null;
    metaAppSecret: string | null;
    metaAppId: string | null;
}

export async function getTenantApiKeys(tenantId: string): Promise<TenantApiKeys> {
    const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
            googleApiKey: true,
            openaiApiKey: true,
            groqApiKey: true,
            metaAccessToken: true,
            metaPhoneId: true,
            metaWabaId: true,
            metaVerifyToken: true,
            metaAppSecret: true,
            metaAppId: true,
        },
    });

    if (!tenant) {
        return {
            googleApiKey: null, openaiApiKey: null, groqApiKey: null,
            metaAccessToken: null, metaPhoneId: null, metaWabaId: null,
            metaVerifyToken: null, metaAppSecret: null, metaAppId: null,
        };
    }

    return {
        googleApiKey: decryptIfNeeded(tenant.googleApiKey),
        openaiApiKey: decryptIfNeeded(tenant.openaiApiKey),
        groqApiKey: decryptIfNeeded(tenant.groqApiKey),
        metaAccessToken: decryptIfNeeded(tenant.metaAccessToken),
        metaPhoneId: tenant.metaPhoneId,
        metaWabaId: tenant.metaWabaId,
        metaVerifyToken: decryptIfNeeded(tenant.metaVerifyToken),
        metaAppSecret: decryptIfNeeded(tenant.metaAppSecret),
        metaAppId: decryptIfNeeded(tenant.metaAppId),
    };
}

export function decryptKey(value: string | null | undefined): string | null {
    return decryptIfNeeded(value);
}
