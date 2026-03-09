const BACKEND_PORT = process.env.BACKEND_PORT || '3001';
const FRONTEND_PORT = process.env.FRONTEND_PORT || '5000';
const PROXY_PORT = process.env.PROXY_PORT || '8080';

const required = ['DATABASE_URL', 'JWT_SECRET', 'ENCRYPTION_KEY'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`ERRO: Variável de ambiente ${key} não definida. Configure antes de iniciar.`);
    process.exit(1);
  }
}

module.exports = {
  apps: [
    {
      name: 'gfarma-backend',
      cwd: './backend',
      script: './node_modules/.bin/tsx',
      args: 'src/index.ts',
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
        SUPERADMIN_JWT_SECRET: process.env.SUPERADMIN_JWT_SECRET || process.env.JWT_SECRET,
        GOOGLE_API_KEY: process.env.GOOGLE_API_KEY || '',
        OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
        ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,
      },
    },
    {
      name: 'gfarma-frontend',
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
      name: 'gfarma-proxy',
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
