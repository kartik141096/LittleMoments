import { INestApplication } from '@nestjs/common';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppConfig } from './config/env';
import { createValidationPipe } from './common/validation';
import { createRequestContextMiddleware } from './common/request-context';

// Byte sizes are BigInt in the database; serialise them as JSON numbers (safe below 2^53).
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

/** Shared by main.ts and the e2e tests so both run the exact same HTTP pipeline. */

export function setupApp(app: INestApplication, config: AppConfig): void {
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix('api/v1');
  app.use(createRequestContextMiddleware(config.CORS_ORIGINS));
  app.useGlobalPipes(createValidationPipe());
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.enableCors({
    // Explicit allow-list only (never `*`): credentials are allowed so the web app can send the
    // HttpOnly refresh-token cookie to /auth routes. `X-Client` marks web requests (docs/SECURITY.md).
    origin: config.CORS_ORIGINS.length ? config.CORS_ORIGINS : false,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Client', 'X-Request-Id'],
    maxAge: 600,
  });
  const http = app.getHttpAdapter().getInstance();
  http.disable('x-powered-by');
  if (config.TRUST_PROXY) http.set('trust proxy', 1);
  app.enableShutdownHooks();
}
