// Small fetch wrapper for the Little Moments API.
// - attaches the access token
// - on 401, refreshes once (single-flight, shared by concurrent requests) and retries once
// - stores the NEW refresh token on every refresh (rotation)
// - signs out when the refresh token is rejected
// - normalises errors into ApiError
// It never logs request/response bodies or tokens.
import { WEB_CLIENT_HEADER, WEB_CLIENT_VALUE, type AuthTokens } from '@little-moments/shared';
import { API_URL, IS_WEB } from './config';
import { ApiError, networkError, normaliseError } from './errors';

export interface TokenHandlers {
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  /** Persist rotated tokens. Must store the new refresh token. */
  onTokensRefreshed: (tokens: AuthTokens) => Promise<void> | void;
  /** Called when the session can no longer be refreshed. */
  onAuthFailure: () => Promise<void> | void;
}

type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, QueryValue>;
  /** Attach the bearer token and enable refresh-on-401. Default true. */
  auth?: boolean;
  signal?: AbortSignal;
}

let handlers: TokenHandlers | null = null;
let refreshInFlight: Promise<string | null> | null = null;
let fetchImpl: typeof fetch = (...args) => fetch(...args);
let baseUrl = API_URL;

export function configureApiClient(next: TokenHandlers): void {
  handlers = next;
}

/** Test seam: override fetch / base URL. */
export function __setTransportForTests(opts: { fetch?: typeof fetch; baseUrl?: string }): void {
  if (opts.fetch) fetchImpl = opts.fetch;
  if (opts.baseUrl) baseUrl = opts.baseUrl;
  refreshInFlight = null;
}

export function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const params = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return params.length ? `${url}?${params.join('&')}` : url;
}

async function parseBody(res: Response): Promise<unknown> {
  if (res.status === 204) return undefined;
  const text = await res.text().catch(() => '');
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

async function send(path: string, opts: RequestOptions, accessToken: string | null): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  // Web: identify as a web client so the API uses the httpOnly refresh cookie, and send it.
  if (IS_WEB) headers[WEB_CLIENT_HEADER] = WEB_CLIENT_VALUE;
  try {
    return await fetchImpl(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      headers,
      credentials: IS_WEB ? 'include' : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw e;
    throw networkError();
  }
}

/**
 * Exchange the stored refresh token for new tokens. Concurrent callers share one request.
 * Resolves to the new access token, or null when the session is over (and signs out).
 * Network failures reject with a NETWORK_ERROR ApiError and do NOT sign the user out.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const run = async (): Promise<string | null> => {
    // Native apps send their stored refresh token; the web relies on the httpOnly cookie.
    const refreshToken = IS_WEB ? null : handlers?.getRefreshToken() ?? null;
    if (!refreshToken && !IS_WEB) {
      await handlers?.onAuthFailure();
      return null;
    }
    const res = await send('/auth/refresh', { method: 'POST', body: refreshToken ? { refreshToken } : {}, auth: false }, null);
    const body = await parseBody(res);
    if (!res.ok) {
      if (res.status >= 500 || res.status === 429) throw normaliseError(res.status, body);
      // 400/401/403: refresh token invalid, expired or reused → session is over.
      await handlers?.onAuthFailure();
      return null;
    }
    const tokens = body as AuthTokens;
    await handlers?.onTokensRefreshed(tokens);
    return tokens.accessToken;
  };
  refreshInFlight = run().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const useAuth = opts.auth !== false;
  const token = useAuth ? handlers?.getAccessToken() ?? null : null;
  let res = await send(path, opts, token);

  if (res.status === 401 && useAuth) {
    // If another request already rotated the token while this one was in flight, reuse it.
    const current = handlers?.getAccessToken() ?? null;
    const fresh = current && current !== token ? current : await refreshAccessToken();
    if (!fresh) {
      throw new ApiError(401, 'UNAUTHENTICATED', 'Your session has ended. Please sign in again.');
    }
    res = await send(path, opts, fresh);
    if (res.status === 401) {
      await handlers?.onAuthFailure();
    }
  }

  const body = await parseBody(res);
  if (!res.ok) throw normaliseError(res.status, body);
  return body as T;
}

export const api = {
  get: <T>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>) => apiRequest<T>(path, { ...opts, method: 'GET' }),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...opts, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...opts, method: 'PATCH', body }),
  delete: <T = void>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...opts, method: 'DELETE' }),
};
