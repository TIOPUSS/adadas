import express from 'express';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { getMetaProvider } from '../services/whatsapp';
import { decryptIfNeeded } from '../lib/crypto';
import logger from '../lib/logger';

const router = express.Router();

function verifyWebhookSignature(req: express.Request, rawBody: Buffer, appSecret: string): boolean {
    const signature = req.headers['x-hub-signature-256'] as string;
    if (!signature) {
        logger.error('[Webhook] Missing X-Hub-Signature-256 header');
        return false;
    }
    const expectedSignature = 'sha256=' + crypto
        .createHmac('sha256', appSecret)
        .update(rawBody)
        .digest('hex');
    try {
        return crypto.timingSafeEqual(
            Buffer.from(signature),
            Buffer.from(expectedSignature)
        );
    } catch {
        return false;
    }
}

async function resolveAppSecretForPhone(phoneId: string): Promise<string | null> {
    if (!phoneId) return null;
    try {
        const tenant = await prisma.tenant.findFirst({
            where: { metaPhoneId: phoneId, active: true },
            select: { metaAppSecret: true },
        });
        if (tenant?.metaAppSecret) {
            try {
                return decryptIfNeeded(tenant.metaAppSecret) || null;
            } catch {
                return tenant.metaAppSecret;
            }
        }
    } catch (dbErr) {
        logger.error({ err: dbErr, phoneId }, '[Webhook] Error looking up tenant app secret');
    }
    return null;
}

router.get('/webhook', async (req, res) => {
    const mode = req.query['hub.mode'] as string;
    const token = req.query['hub.verify_token'] as string;
    const challenge = req.query['hub.challenge'] as string;

    logger.info({ mode, hasToken: !!token, hasChallenge: !!challenge }, '[Webhook] Verification request received');

    if (!mode || !token || !challenge) {
        logger.warn('[Webhook] Missing required query params (hub.mode, hub.verify_token, hub.challenge)');
        return res.status(400).send('Missing required parameters');
    }

    if (mode !== 'subscribe') {
        logger.warn({ mode }, '[Webhook] Invalid hub.mode');
        return res.status(403).send('Invalid mode');
    }

    const globalVerifyToken = process.env.META_VERIFY_TOKEN || '';
    if (globalVerifyToken && globalVerifyToken === token) {
        logger.info('[Webhook] Verified via global META_VERIFY_TOKEN (env var)');
        return res.status(200).send(challenge);
    }

    try {
        const tenants = await prisma.tenant.findMany({
            where: { active: true, metaVerifyToken: { not: null } },
            select: { id: true, name: true, metaVerifyToken: true },
        });

        for (const t of tenants) {
            try {
                const decrypted = decryptIfNeeded(t.metaVerifyToken);
                if (decrypted === token) {
                    logger.info({ tenantId: t.id, tenantName: t.name }, '[Webhook] Verified via tenant metaVerifyToken (DB)');
                    return res.status(200).send(challenge);
                }
            } catch {
                if (t.metaVerifyToken === token) {
                    logger.info({ tenantId: t.id, tenantName: t.name }, '[Webhook] Verified via tenant metaVerifyToken (DB, unencrypted)');
                    return res.status(200).send(challenge);
                }
            }
        }

        logger.warn({
            tokenReceived: token.substring(0, 4) + '***',
            tenantsChecked: tenants.length,
        }, '[Webhook] No matching verify token found in any tenant');
    } catch (err) {
        logger.error({ err }, '[Webhook] Error looking up tenant verify tokens');
    }

    res.status(403).send('Forbidden');
});

router.post('/webhook', express.raw({ type: 'application/json', limit: '10mb' }), async (req, res) => {
    try {
        const rawBody = req.body as Buffer;

        if (!rawBody || rawBody.length === 0) {
            logger.error('[Webhook] Empty body received');
            return res.status(200).send('EVENT_RECEIVED');
        }

        let body: any;
        try {
            body = JSON.parse(rawBody.toString('utf8'));
        } catch (parseErr) {
            logger.error({ err: parseErr }, '[Webhook] Failed to parse JSON body');
            return res.status(200).send('EVENT_RECEIVED');
        }

        const phoneId = body.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
        const tenantSecret = await resolveAppSecretForPhone(phoneId);
        const globalSecret = process.env.META_APP_SECRET || '';
        const effectiveSecret = tenantSecret || globalSecret;

        if (effectiveSecret) {
            if (!verifyWebhookSignature(req, rawBody, effectiveSecret)) {
                logger.error({ phoneId }, '[Webhook] Invalid signature - rejecting request');
                return res.status(401).send('Invalid signature');
            }
        } else {
            logger.warn({ phoneId }, '[Webhook] No app secret configured for this tenant (DB) or globally (env) - accepting without signature verification. Configure metaAppSecret on the tenant.');
        }

        res.status(200).send('EVENT_RECEIVED');

        setImmediate(async () => {
            try {
                const metaProvider = getMetaProvider();
                await metaProvider.handleWebhook?.(body);
            } catch (error) {
                logger.error({ err: error }, '[Webhook] Async processing error');
            }
        });
    } catch (error) {
        logger.error({ err: error }, '[Webhook] Error processing webhook');
        res.status(200).send('EVENT_RECEIVED');
    }
});

export default router;
