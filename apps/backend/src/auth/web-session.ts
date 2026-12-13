import type { CookieOptions, Request, Response } from 'express';
import { WEB_CLIENT_HEADER, WEB_CLIENT_VALUE } from '@little-moments/shared';
import type { AppConfig } from '../config/env';

/**
 * Refresh-token transport for browser clients (docs/SECURITY.md → "Web clients").
 *
 * Native apps keep the refresh token in secure storage and send it in the JSON body. Browsers get
 * it in an HttpOnly cookie instead, so page scripts (and any XSS) can never read it. The cookie is
 * only honoured when the request carries `X-Client: web`: that custom header forces a CORS
 * preflight, which only allow-listed origins pass, and together with SameSite=Strict it stops
 * cross-site requests from riding on the cookie (CSRF).
 */
export const REFRESH_COOKIE = 'lm_rt';
/** Scoped to the auth routes so the cookie is never sent with ordinary API calls. */
export const REFRESH_COOKIE_PATH = '/api/v1/auth';
const MAX_TOKEN_LENGTH = 200;

export function isWebClient(req: Request): boolean {
  const value = req.headers[WEB_CLIENT_HEADER.toLowerCase()];
  return typeof value === 'string' && value.trim().toLowerCase() === WEB_CLIENT_VALUE;
}

/** Minimal Cookie header parser: returns the first value for `name`, or undefined. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    let value = part.slice(eq + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) value = value.slice(1, -1);
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** The refresh token from the `lm_rt` cookie — only for web clients, and only if plausibly sized. */
export function refreshTokenFromCookie(req: Request): string | undefined {
  if (!isWebClient(req)) return undefined;
  const value = readCookie(req.headers.cookie, REFRESH_COOKIE);
  return value && value.length <= MAX_TOKEN_LENGTH ? value : undefined;
}

function cookieOptions(config: AppConfig): CookieOptions {
  return { httpOnly: true, sameSite: 'strict', path: REFRESH_COOKIE_PATH, secure: config.COOKIE_SECURE };
}

export function setRefreshCookie(res: Response, token: string, config: AppConfig): void {
  // Express converts maxAge (ms) into `Max-Age` (s) + `Expires`.
  res.cookie(REFRESH_COOKIE, token, { ...cookieOptions(config), maxAge: config.REFRESH_TOKEN_TTL_DAYS * 86_400_000 });
}

export function clearRefreshCookie(res: Response, config: AppConfig): void {
  res.cookie(REFRESH_COOKIE, '', { ...cookieOptions(config), maxAge: 0 });
}
