import pino from 'pino';

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const logger = pino({
  level: process.env.LOG_LEVEL || (IS_PRODUCTION ? 'info' : 'debug'),
  transport: IS_PRODUCTION
    ? undefined
    : {
        target: 'pino/file',
        options: { destination: 1 },
      },
  formatters: {
    level(label) {
      return { level: label };
    },
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  base: { service: 'telos-backend' },
});

export const aiLogger = logger.child({ module: 'ai-agent' });
export const paymentLogger = logger.child({ module: 'payment' });
export const whatsappLogger = logger.child({ module: 'whatsapp' });
export const authLogger = logger.child({ module: 'auth' });
export const productLogger = logger.child({ module: 'product' });
export const slaLogger = logger.child({ module: 'sla' });
export const httpLogger = logger.child({ module: 'http' });

export default logger;
