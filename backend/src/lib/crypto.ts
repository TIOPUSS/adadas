import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const PREFIX = 'enc:v1:';

function getEncryptionKey(): Buffer | null {
    const keyHex = process.env.ENCRYPTION_KEY;
    if (!keyHex) return null;
    const buf = Buffer.from(keyHex, 'hex');
    if (buf.length !== 32) {
        throw new Error('ENCRYPTION_KEY must be exactly 32 bytes (64 hex characters)');
    }
    return buf;
}

function getPreviousKey(): Buffer | null {
    const keyHex = process.env.ENCRYPTION_KEY_PREVIOUS;
    if (!keyHex) return null;
    const buf = Buffer.from(keyHex, 'hex');
    if (buf.length !== 32) return null;
    return buf;
}

export function encrypt(plaintext: string): string {
    const key = getEncryptionKey();
    if (!key) {
        throw new Error('ENCRYPTION_KEY não configurada. Defina a variável de ambiente ENCRYPTION_KEY (64 caracteres hexadecimais) para proteger dados sensíveis.');
    }

    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();

    const payload = Buffer.concat([iv, tag, encrypted]);
    return PREFIX + payload.toString('base64');
}

export function decrypt(ciphertext: string): string {
    if (!ciphertext || !ciphertext.startsWith(PREFIX)) {
        return ciphertext;
    }

    const key = getEncryptionKey();
    if (!key) return ciphertext;

    const payload = Buffer.from(ciphertext.slice(PREFIX.length), 'base64');
    const iv = payload.subarray(0, IV_LENGTH);
    const tag = payload.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
    const encrypted = payload.subarray(IV_LENGTH + TAG_LENGTH);

    try {
        const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
        decipher.setAuthTag(tag);
        return decipher.update(encrypted) + decipher.final('utf8');
    } catch {
        const prevKey = getPreviousKey();
        if (prevKey) {
            try {
                const decipher = crypto.createDecipheriv(ALGORITHM, prevKey, iv);
                decipher.setAuthTag(tag);
                return decipher.update(encrypted) + decipher.final('utf8');
            } catch {
                throw new Error('Failed to decrypt: invalid key');
            }
        }
        throw new Error('Failed to decrypt: invalid key');
    }
}

export function isEncrypted(value: string | null | undefined): boolean {
    return !!value && value.startsWith(PREFIX);
}

export function encryptIfNeeded(value: string | null | undefined): string | null {
    if (!value) return null;
    if (isEncrypted(value)) return value;
    return encrypt(value);
}

export function decryptIfNeeded(value: string | null | undefined): string | null {
    if (!value) return null;
    if (!isEncrypted(value)) return value;
    try {
        const result = decrypt(value);
        return result || null;
    } catch (err) {
        console.warn('[crypto] decryptIfNeeded failed for encrypted value:', err);
        return null;
    }
}

const SENSITIVE_TENANT_FIELDS = [
    'metaAccessToken', 'metaAppSecret', 'metaVerifyToken',
    'groqApiKey', 'googleApiKey', 'openaiApiKey',
] as const;

const SENSITIVE_COMMERCIAL_FIELDS = [
    'paymentGatewayApiKey', 'paymentGatewaySecret', 'paymentWebhookSecret',
] as const;

export function encryptTenantSecrets(data: Record<string, any>): Record<string, any> {
    const result = { ...data };
    for (const field of SENSITIVE_TENANT_FIELDS) {
        if (result[field] && typeof result[field] === 'string' && !isEncrypted(result[field])) {
            result[field] = encrypt(result[field]);
        }
    }
    return result;
}

export function decryptTenantSecrets(data: Record<string, any>): Record<string, any> {
    if (!data) return data;
    const result = { ...data };
    for (const field of SENSITIVE_TENANT_FIELDS) {
        if (result[field] && typeof result[field] === 'string') {
            result[field] = decryptIfNeeded(result[field]);
        }
    }
    return result;
}

export function encryptCommercialSecrets(data: Record<string, any>): Record<string, any> {
    const result = { ...data };
    for (const field of SENSITIVE_COMMERCIAL_FIELDS) {
        if (result[field] && typeof result[field] === 'string' && !isEncrypted(result[field])) {
            result[field] = encrypt(result[field]);
        }
    }
    return result;
}

export function decryptCommercialSecrets(data: Record<string, any>): Record<string, any> {
    if (!data) return data;
    const result = { ...data };
    for (const field of SENSITIVE_COMMERCIAL_FIELDS) {
        if (result[field] && typeof result[field] === 'string') {
            result[field] = decryptIfNeeded(result[field]);
        }
    }
    return result;
}

export function generateEncryptionKey(): string {
    return crypto.randomBytes(32).toString('hex');
}
