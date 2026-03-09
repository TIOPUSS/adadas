import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const IS_PROD = process.env.NODE_ENV === 'production';

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().default(3002),
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z.string().min(1),
    JWT_REFRESH_SECRET: IS_PROD ? z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars in production') : z.string().optional(),
    JWT_EXPIRY: z.string().default('24h'),
    SUPERADMIN_JWT_SECRET: IS_PROD ? z.string().min(16, 'SUPERADMIN_JWT_SECRET must be at least 16 chars in production') : z.string().optional(),
    SETUP_TOKEN: IS_PROD ? z.string().min(8, 'SETUP_TOKEN is required in production') : z.string().optional(),

    ALLOWED_ORIGINS: z.string().optional(),
    FRONTEND_URL: z.string().optional(),

    AI_AGENT_ENABLED: z.string().default('false').transform(val => val !== 'false'),
    LLM_PROVIDER: z.enum(['groq', 'gemini', 'openai', 'anthropic']).optional(),
    LLM_FALLBACK_PROVIDER: z.enum(['groq', 'gemini', 'openai', 'anthropic']).optional(),
    GROQ_API_KEY: z.string().optional(),
    GOOGLE_API_KEY: z.string().optional(),
    OPENAI_API_KEY: z.string().optional(),

    WHATSAPP_PROVIDER: z.enum(['meta', 'baileys']).default('meta'),

    META_ACCESS_TOKEN: z.string().optional(),
    META_PHONE_NUMBER_ID: z.string().optional(),
    META_WABA_ID: z.string().optional(),
    META_VERIFY_TOKEN: z.string().optional(),
    META_APP_SECRET: z.string().optional(),

    MERCADOPAGO_ACCESS_TOKEN: z.string().optional(),

    ENCRYPTION_KEY: IS_PROD ? z.string().length(64, 'ENCRYPTION_KEY must be exactly 64 hex characters (32 bytes)') : z.string().optional(),
    ENCRYPTION_KEY_PREVIOUS: z.string().optional(),

    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).optional(),
})
    .transform(data => {
        const checkKey = (provider: string) => {
            if (provider === 'groq' && !data.GROQ_API_KEY) return false;
            if (provider === 'gemini' && !data.GOOGLE_API_KEY) return false;
            if (provider === 'openai' && !data.OPENAI_API_KEY) return false;
            return true;
        };
        if (data.LLM_PROVIDER && !checkKey(data.LLM_PROVIDER)) {
            console.warn(`LLM_PROVIDER=${data.LLM_PROVIDER} set but API key not found. LLM calls will use fallback or fail gracefully.`);
        }
        if (data.LLM_FALLBACK_PROVIDER && !checkKey(data.LLM_FALLBACK_PROVIDER)) {
            console.warn(`LLM_FALLBACK_PROVIDER=${data.LLM_FALLBACK_PROVIDER} set but API key not found.`);
        }
        if (IS_PROD && data.JWT_SECRET && data.JWT_SECRET.length < 32) {
            console.warn('JWT_SECRET should be at least 32 characters for production security.');
        }
        return data;
    });

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
    console.error('❌ Invalid environment variables:', _env.error.format());
    process.exit(1);
}

export const env = _env.data;
