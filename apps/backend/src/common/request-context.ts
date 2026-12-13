import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';
import { isWebClient } from '../auth/web-session';

/** Per-request facts needed deep in services without threading the request through every call. */
export interface RequestContext {
  /** The request came from the browser web app (`X-Client: web`). */
  webClient: boolean;
  /**
   * The HTTPS origin the browser used, when it reached the API through the HTTPS gateway
   * (e.g. https://192.168.1.20:8443 or https://localhost:8443). Signed media URLs must use this
   * exact origin: the browser has only accepted that origin's certificate, and the S3 signature
   * covers the Host header. Only set for origins on the CORS allow-list.
   */
  gatewayOrigin?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function requestContext(): RequestContext | undefined {
  return storage.getStore();
}

/** Origin the browser used to reach us via the HTTPS gateway, if any and if allowed. */
export function gatewayOriginOf(req: Request, allowedOrigins: readonly string[]): string | undefined {
  const proto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0]?.trim();
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0]?.trim();
  if (proto !== 'https' || !host) return undefined;
  const origin = `https://${host}`;
  return allowedOrigins.includes(origin) ? origin : undefined;
}

export function createRequestContextMiddleware(allowedOrigins: readonly string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const webClient = isWebClient(req);
    storage.run({ webClient, gatewayOrigin: webClient ? gatewayOriginOf(req, allowedOrigins) : undefined }, next);
  };
}

/** Test seam: run a function inside a given context. */
export function runWithRequestContext<T>(ctx: RequestContext, fn: () => T): T {
  return storage.run(ctx, fn);
}
