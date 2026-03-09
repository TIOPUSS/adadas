import { rateLimit } from 'express-rate-limit';

// Strict limiter for authentication routes (login, register, reset password)
export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20, // limit each IP to 20 requests per windowMs
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Muitas tentativas de login, por favor tente novamente mais tarde.' },
});

// Standard limiter for typical API endpoints
export const apiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 300, // Increased limit from 120 to 300 to better accommodate chat/realtime
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Muitas requisições, por favor tente novamente mais tarde.' },
});

// Relaxed limiter for webhooks/callbacks (they can burst)
export const webhookLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 1000, // allow up to 1000 requests per minute
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Muitas requisições, por favor tente novamente mais tarde.' },
});
