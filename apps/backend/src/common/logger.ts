import type { Params } from 'nestjs-pino';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { AppConfig } from '../config/env';

/** Paths censored anywhere they appear in a log object. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'password',
  'newPassword',
  'currentPassword',
  'token',
  'tokens',
  'accessToken',
  'refreshToken',
  'code',
  'url',
  'thumbnailUrl',
  'avatarUrl',
  '*.password',
  '*.newPassword',
  '*.currentPassword',
  '*.token',
  '*.tokens',
  '*.accessToken',
  '*.refreshToken',
  '*.code',
  // `req.url` stays visible (its query string is stripped by the serializer below);
  // signed URLs in any other logged object are censored.
  'upload.url',
  'asset.url',
  'signedUrl',
  '*.upload.url',
  '*.asset.url',
  '*.signedUrl',
  '*.thumbnailUrl',
  '*.avatarUrl',
  '*.story',
  '*.title',
  '*.content', // letter text
  '*.excerpt',
];

/** Path only: query strings can carry signatures or personal filters. */
export function stripQuery(url: string | undefined): string | undefined {
  return url?.split('?')[0];
}

export function loggerParams(config: AppConfig): Params {
  return {
    pinoHttp: {
      level: config.LOG_LEVEL,
      redact: { paths: REDACT_PATHS, censor: '[redacted]' },
      genReqId: (req: IncomingMessage) => (req.headers['x-request-id'] as string) || randomUUID(),
      // Only method + path + id for requests; never headers, bodies or query strings.
      serializers: {
        req: (req: { id: string; method: string; url: string }) => ({ id: req.id, method: req.method, url: stripQuery(req.url) }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      customLogLevel: (_req: IncomingMessage, res: ServerResponse, err?: Error) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      autoLogging: { ignore: (req: IncomingMessage) => stripQuery(req.url) === '/api/v1/health' },
      transport: undefined,
    },
  };
}
