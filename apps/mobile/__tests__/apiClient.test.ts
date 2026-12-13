import { __setTransportForTests, apiRequest, configureApiClient } from '@/api/client';
import { ApiError, normaliseError } from '@/api/errors';

type Call = { url: string; init: RequestInit };

function res(status: number, body?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  } as unknown as Response;
}

function authHeader(call: Call): string | undefined {
  return (call.init.headers as Record<string, string>).Authorization;
}

describe('api client', () => {
  let calls: Call[];
  let tokens: { access: string | null; refresh: string | null };
  let onAuthFailure: jest.Mock;
  let onTokensRefreshed: jest.Mock;

  function setup(handler: (url: string, init: RequestInit) => Promise<Response> | Response) {
    calls = [];
    __setTransportForTests({
      baseUrl: 'https://api.test/api/v1',
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, init: init ?? {} });
        return handler(url, init ?? {});
      }) as typeof fetch,
    });
  }

  beforeEach(() => {
    tokens = { access: 'access-1', refresh: 'refresh-1' };
    onAuthFailure = jest.fn();
    onTokensRefreshed = jest.fn((t: { accessToken: string; refreshToken: string }) => {
      tokens = { access: t.accessToken, refresh: t.refreshToken };
    });
    configureApiClient({
      getAccessToken: () => tokens.access,
      getRefreshToken: () => tokens.refresh,
      onTokensRefreshed,
      onAuthFailure,
    });
  });

  it('attaches the bearer token and parses JSON', async () => {
    setup(() => res(200, { id: 'u1' }));
    await expect(apiRequest<{ id: string }>('/users/me')).resolves.toEqual({ id: 'u1' });
    expect(calls[0]?.url).toBe('https://api.test/api/v1/users/me');
    expect(authHeader(calls[0]!)).toBe('Bearer access-1');
  });

  it('serialises query params and skips empty values', async () => {
    setup(() => res(200, { items: [], nextCursor: null }));
    await apiRequest('/children/c1/memories', { query: { limit: 20, cursor: undefined, type: 'photo', tag: '' } });
    expect(calls[0]?.url).toBe('https://api.test/api/v1/children/c1/memories?limit=20&type=photo');
  });

  it('on 401 refreshes once (single-flight) for concurrent requests, stores the rotated token and retries', async () => {
    let refreshCount = 0;
    setup(async (url, init) => {
      if (url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        expect(JSON.parse(String(init.body))).toEqual({ refreshToken: 'refresh-1' });
        await new Promise((r) => setTimeout(r, 10));
        return res(200, { accessToken: 'access-2', refreshToken: 'refresh-2', accessTokenExpiresAt: '2026-12-01T00:15:00Z' });
      }
      const auth = (init.headers as Record<string, string>).Authorization;
      return auth === 'Bearer access-2' ? res(200, { ok: url }) : res(401, { error: { code: 'UNAUTHENTICATED', message: 'Expired' } });
    });

    const results = await Promise.all([apiRequest('/a'), apiRequest('/b'), apiRequest('/c')]);

    expect(refreshCount).toBe(1);
    expect(onTokensRefreshed).toHaveBeenCalledTimes(1);
    expect(tokens).toEqual({ access: 'access-2', refresh: 'refresh-2' });
    expect(results).toEqual([
      { ok: 'https://api.test/api/v1/a' },
      { ok: 'https://api.test/api/v1/b' },
      { ok: 'https://api.test/api/v1/c' },
    ]);
    expect(onAuthFailure).not.toHaveBeenCalled();
  });

  it('signs out when the refresh token is rejected', async () => {
    setup((url) => {
      if (url.endsWith('/auth/refresh')) return res(401, { error: { code: 'INVALID_REFRESH_TOKEN', message: 'Nope' } });
      return res(401, { error: { code: 'UNAUTHENTICATED', message: 'Expired' } });
    });
    const err = await apiRequest('/users/me').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
    // original + refresh, no retry
    expect(calls).toHaveLength(2);
  });

  it('does not sign out when refresh fails because of the network', async () => {
    setup((url) => {
      if (url.endsWith('/auth/refresh')) throw new TypeError('Network request failed');
      return res(401);
    });
    const err = (await apiRequest('/users/me').catch((e: unknown) => e)) as ApiError;
    expect(err.code).toBe('NETWORK_ERROR');
    expect(onAuthFailure).not.toHaveBeenCalled();
  });

  it('does not try to refresh for unauthenticated (public) calls', async () => {
    setup(() => res(401, { error: { code: 'INVALID_CREDENTIALS', message: "That sign-in address or password isn't quite right." } }));
    const err = (await apiRequest('/auth/login', { method: 'POST', body: {}, auth: false }).catch((e: unknown) => e)) as ApiError;
    expect(err.code).toBe('INVALID_CREDENTIALS');
    expect(err.message).toBe("That sign-in address or password isn't quite right.");
    expect(calls).toHaveLength(1);
    expect(authHeader(calls[0]!)).toBeUndefined();
  });

  it('normalises validation errors with details', async () => {
    setup(() =>
      res(400, {
        error: { code: 'VALIDATION_FAILED', message: 'Please check the highlighted fields.', details: [{ field: 'email', message: 'Invalid email' }] },
      }),
    );
    const err = (await apiRequest('/auth/register', { method: 'POST', body: {}, auth: false }).catch((e: unknown) => e)) as ApiError;
    expect(err).toMatchObject({ status: 400, code: 'VALIDATION_FAILED', message: 'Please check the highlighted fields.' });
    expect(err.fieldMessage('email')).toBe('Invalid email');
  });

  it('maps network failures to a friendly NETWORK_ERROR', async () => {
    setup(() => {
      throw new TypeError('Network request failed');
    });
    const err = (await apiRequest('/children').catch((e: unknown) => e)) as ApiError;
    expect(err).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});

describe('normaliseError', () => {
  it('handles non-JSON 5xx bodies without leaking details', () => {
    const e = normaliseError(502, undefined);
    expect(e.code).toBe('INTERNAL_ERROR');
    expect(e.message).not.toMatch(/502/);
  });

  it('handles 429 without a body', () => {
    expect(normaliseError(429, undefined).code).toBe('RATE_LIMITED');
  });

  it('ignores malformed details', () => {
    const e = normaliseError(400, { error: { code: 'VALIDATION_FAILED', message: 'x', details: [{ nope: true }, { field: 'a', message: 'b' }] } });
    expect(e.details).toEqual([{ field: 'a', message: 'b' }]);
  });
});
