const BACKEND_PORT = process.env.BACKEND_PORT || '3002';
const FRONTEND_PORT = process.env.FRONTEND_PORT || '5001';
const PROXY_PORT = process.env.PROXY_PORT || '8080';

const required = ['DATABASE_URL', 'JWT_SECRET', 'ENCRYPTION_KEY'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`ERRO: Variável de ambiente ${key} não definida. Configure antes de iniciar.`);
    process.exit(1);
  }
}

const passEnv = (key) => process.env[key] ? { [key]: process.env[key] } : {};

module.exports = {
  apps: [
    {
      name: 'acelera-backend',
      cwd: './backend',
      script: 'npx',
      args: 'tsx src/index.ts',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      env: {
        NODE_ENV: 'production',
        PORT: BACKEND_PORT,
        BACKEND_PORT: BACKEND_PORT,
        DATABASE_URL: process.env.DATABASE_URL,
        JWT_SECRET: process.env.JWT_SECRET,
        JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
        SUPERADMIN_JWT_SECRET: process.env.SUPERADMIN_JWT_SECRET || process.env.JWT_SECRET,
        SETUP_TOKEN: process.env.SETUP_TOKEN || '',
        ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,
        ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || '',
        FRONTEND_URL: process.env.FRONTEND_URL || '',
        WHATSAPP_PROVIDER: process.env.WHATSAPP_PROVIDER || 'meta',
        ...passEnv('ENCRYPTION_KEY_PREVIOUS'),
        ...passEnv('GOOGLE_API_KEY'),
        ...passEnv('OPENAI_API_KEY'),
        ...passEnv('GROQ_API_KEY'),
        ...passEnv('LLM_PROVIDER'),
        ...passEnv('LLM_FALLBACK_PROVIDER'),
        ...passEnv('META_ACCESS_TOKEN'),
        ...passEnv('META_PHONE_NUMBER_ID'),
        ...passEnv('META_WABA_ID'),
        ...passEnv('META_VERIFY_TOKEN'),
        ...passEnv('META_APP_SECRET'),
        ...passEnv('META_API_VERSION'),
        ...passEnv('MERCADOPAGO_ACCESS_TOKEN'),
        ...passEnv('LOG_LEVEL'),
      },
    },
    {
      name: 'acelera-frontend',
      cwd: './frontend',
      script: 'node_modules/.bin/next',
      args: `start -p ${FRONTEND_PORT} -H 0.0.0.0`,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      env: {
        NODE_ENV: 'production',
        PORT: FRONTEND_PORT,
        BACKEND_PORT: BACKEND_PORT,
        BACKEND_URL: `http://127.0.0.1:${BACKEND_PORT}`,
      },
    },
    {
      name: 'acelera-proxy',
      script: './proxy.cjs',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 2000,
      env: {
        FRONTEND_PORT: FRONTEND_PORT,
        BACKEND_PORT: BACKEND_PORT,
        PROXY_PORT: PROXY_PORT,
      },
    },
  ],
};
