import express from 'express';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { getMetaProvider } from '../services/whatsapp';
import { decryptIfNeeded } from '../lib/crypto';
import logger from '../lib/logger';

const router = express.Router();

const META_APP_SECRET = process.env.META_APP_SECRET || '';

function verifyWebhookSignature(req: express.Request, rawBody: Buffer, appSecret?: string): boolean {
    const secret = appSecret || META_APP_SECRET;
    if (!secret) {
        logger.error('[Webhook] META_APP_SECRET not configured - rejecting webhook for security');
        return false;
    }
    const signature = req.headers['x-hub-signature-256'] as string;
    if (!signature) {
        logger.error('[Webhook] Missing X-Hub-Signature-256 header');
        return false;
    }
    const expectedSignature = 'sha256=' + crypto
        .createHmac('sha256', secret)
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

router.get('/webhook', async (req, res) => {
    const mode = req.query['hub.mode'] as string;
    const token = req.query['hub.verify_token'] as string;
    const challenge = req.query['hub.challenge'] as string;

    const metaProvider = getMetaProvider();
    const result = metaProvider.verifyWebhook?.(mode, token, challenge);
    if (result) {
        return res.status(200).send(result);
    }

    if (mode === 'subscribe') {
        const tenants = await prisma.tenant.findMany({
            where: { active: true, metaVerifyToken: { not: null } },
            select: { id: true, metaVerifyToken: true },
        });
        const matched = tenants.find(t => {
            try {
                const decrypted = decryptIfNeeded(t.metaVerifyToken);
                return decrypted === token;
            } catch {
                return t.metaVerifyToken === token;
            }
        });
        if (matched) {
            logger.info({ tenantId: matched.id }, '[Webhook] Verify token matched tenant');
            return res.status(200).send(challenge);
        }
    }

    res.status(403).send('Forbidden');
});

router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    try {
        const rawBody = req.body as Buffer;
        const body = JSON.parse(rawBody.toString('utf8'));

        let tenantSecret: string | undefined;
        if (body.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id) {
            const phoneId = body.entry[0].changes[0].value.metadata.phone_number_id;
            const tenant = await prisma.tenant.findFirst({
                where: { metaPhoneId: phoneId, active: true },
                select: { metaAppSecret: true },
            });
            if (tenant?.metaAppSecret) {
                try {
                    const { decryptIfNeeded } = require('../lib/crypto');
                    tenantSecret = decryptIfNeeded(tenant.metaAppSecret) || undefined;
                } catch {
                    tenantSecret = tenant.metaAppSecret;
                }
            }
        }

        if (!verifyWebhookSignature(req, rawBody, tenantSecret)) {
            logger.error('[Webhook] Invalid signature - rejecting request');
            return res.status(401).send('Invalid signature');
        }

        // Respond immediately to Meta — never let the processing block the 200 response
        // Meta retries if it doesn't get a 200 within ~5s, causing duplicate processing
        res.status(200).send('EVENT_RECEIVED');

        // Process asynchronously after responding
        setImmediate(async () => {
            try {
                const metaProvider = getMetaProvider();
                await metaProvider.handleWebhook?.(body);
            } catch (error) {
                logger.error({ err: error }, '[Webhook] Async processing error');
            }
        });
    } catch (error) {
        logger.error({ err: error }, '[Webhook] Error parsing webhook');
        res.status(200).send('EVENT_RECEIVED');
    }
});

export default router;
