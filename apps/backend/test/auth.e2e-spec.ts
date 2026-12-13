import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { API, auth, createApp, uniqueEmail } from './helpers';

describe('Auth (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;

  beforeAll(async () => {
    app = await createApp();
    http = app.getHttpServer();
  });
  afterAll(() => app.close());

  it('register → login → refresh rotation → reuse revokes family → logout', async () => {
    const email = uniqueEmail('Auth.Flow');
    const password = 'a-long-enough-password';

    // Register (email is normalised to lower case)
    const reg = await request(http)
      .post(`${API}/auth/register`)
      .send({ name: 'Ava Tan', email: email.toUpperCase(), password })
      .expect(201);
    expect(reg.body.user).toMatchObject({ name: 'Ava Tan', avatarUrl: null });
    expect(reg.body.user).not.toHaveProperty('email');
    expect(reg.body.tokens.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(new Date(reg.body.tokens.accessTokenExpiresAt).getTime()).toBeGreaterThan(Date.now());
    const device0 = reg.body.tokens;
    await request(http).get(`${API}/users/me`).set(auth(device0)).expect(200);

    // Duplicate registration
    const dup = await request(http)
      .post(`${API}/auth/register`)
      .send({ name: 'Someone', email, password })
      .expect(409);
    expect(dup.body.error.code).toBe('ACCOUNT_ALREADY_EXISTS');

    // Login on a second device
    const badLogin = await request(http).post(`${API}/auth/login`).send({ email, password: 'not-the-password' }).expect(401);
    expect(badLogin.body.error).toEqual({ code: 'INVALID_CREDENTIALS', message: "That sign-in address or password isn't quite right." });
    const login = await request(http).post(`${API}/auth/login`).send({ email, password, deviceName: 'Pixel 9' }).expect(200);
    const device1 = login.body.tokens;

    // Refresh rotates the token
    const r1 = await request(http).post(`${API}/auth/refresh`).send({ refreshToken: device1.refreshToken }).expect(200);
    expect(r1.body.refreshToken).not.toEqual(device1.refreshToken);
    expect(r1.body.accessToken).not.toEqual(device1.accessToken);
    await request(http).get(`${API}/users/me`).set(auth(r1.body)).expect(200);
    // The previous access token stays valid until it expires (rotation alone is not revocation)
    await request(http).get(`${API}/users/me`).set(auth(device1)).expect(200);

    // Sessions: two devices, the current one flagged
    const sessions = await request(http).get(`${API}/auth/sessions`).set(auth(r1.body)).expect(200);
    expect(sessions.body).toHaveLength(2);
    expect(sessions.body.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
    expect(sessions.body.find((s: { current: boolean }) => s.current).deviceName).toBe('Pixel 9');

    // Reusing the old (rotated) refresh token revokes the whole family
    const reuse = await request(http).post(`${API}/auth/refresh`).send({ refreshToken: device1.refreshToken }).expect(401);
    expect(reuse.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    await request(http).post(`${API}/auth/refresh`).send({ refreshToken: r1.body.refreshToken }).expect(401);
    const revokedAccess = await request(http).get(`${API}/users/me`).set(auth(r1.body)).expect(401);
    expect(revokedAccess.body.error.code).toBe('UNAUTHENTICATED');

    // …but the other device is unaffected
    await request(http).get(`${API}/users/me`).set(auth(device0)).expect(200);

    // Logout ends that session immediately
    await request(http).post(`${API}/auth/logout`).set(auth(device0)).send({ refreshToken: device0.refreshToken }).expect(204);
    await request(http).get(`${API}/users/me`).set(auth(device0)).expect(401);
    await request(http).post(`${API}/auth/refresh`).send({ refreshToken: device0.refreshToken }).expect(401);
  });

  it('rejects malformed and forged access tokens', async () => {
    await request(http).get(`${API}/users/me`).expect(401);
    await request(http).get(`${API}/users/me`).set({ Authorization: 'Bearer nope' }).expect(401);
    const forged =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ4Iiwic2lkIjoieSJ9.c2lnbmF0dXJlLXRoYXQtaXMtd3Jvbmc';
    await request(http).get(`${API}/users/me`).set({ Authorization: `Bearer ${forged}` }).expect(401);
  });

  it('does not expose email verification or email-based password recovery endpoints', async () => {
    await request(http).post(`${API}/auth/verify-email`).send({ code: '123456' }).expect(404);
    await request(http).post(`${API}/auth/resend-verification`).expect(404);
    await request(http).post(`${API}/auth/forgot-password`).send({ email: uniqueEmail() }).expect(404);
    await request(http).post(`${API}/auth/reset-password`).send({ email: uniqueEmail(), code: '123456', newPassword: 'new-password-123' }).expect(404);
  });

  it('revokes a specific session and all other sessions', async () => {
    const email = uniqueEmail('sessions');
    const password = 'a-long-enough-password';
    const a = (await request(http).post(`${API}/auth/register`).send({ name: 'Dev', email, password }).expect(201)).body.tokens;
    const b = (await request(http).post(`${API}/auth/login`).send({ email, password, deviceName: 'iPad' }).expect(200)).body.tokens;
    const c = (await request(http).post(`${API}/auth/login`).send({ email, password, deviceName: 'iPhone' }).expect(200)).body.tokens;

    const list = (await request(http).get(`${API}/auth/sessions`).set(auth(a)).expect(200)).body as { id: string; deviceName: string }[];
    const ipad = list.find((s) => s.deviceName === 'iPad')!;
    await request(http).delete(`${API}/auth/sessions/${ipad.id}`).set(auth(a)).expect(204);
    await request(http).get(`${API}/users/me`).set(auth(b)).expect(401);

    await request(http).post(`${API}/auth/sessions/revoke-others`).set(auth(a)).send({ refreshToken: a.refreshToken }).expect(204);
    await request(http).get(`${API}/users/me`).set(auth(c)).expect(401);
    await request(http).get(`${API}/users/me`).set(auth(a)).expect(200);
    expect((await request(http).get(`${API}/auth/sessions`).set(auth(a)).expect(200)).body).toHaveLength(1);
  });

  it('validates input with field details and returns a consistent error shape', async () => {
    const res = await request(http)
      .post(`${API}/auth/register`)
      .send({ name: '', email: 'not-an-email', password: 'short', isAdmin: true })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    const fields = res.body.error.details.map((d: { field: string }) => d.field).sort();
    expect(fields).toEqual(['email', 'isAdmin', 'name', 'password']);
    const notFound = await request(http).get(`${API}/does-not-exist`).expect(404);
    expect(notFound.body).toEqual({ error: { code: 'NOT_FOUND', message: "We couldn't find what you were looking for." } });
  });

  describe('web clients (X-Client: web, refresh token in an HttpOnly cookie)', () => {
    const WEB = { 'X-Client': 'web' };
    const password = 'a-long-enough-password';

    /** Parses the `lm_rt` Set-Cookie header into its value and (lower-cased) attributes. */
    const rtCookie = (res: request.Response) => {
      const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('lm_rt='));
      if (!raw) return null;
      const [pair, ...attrs] = raw.split(';').map((p) => p.trim());
      const attributes = new Map<string, string | true>(
        attrs.map((a): [string, string | true] => {
          const i = a.indexOf('=');
          return i < 0 ? [a.toLowerCase(), true] : [a.slice(0, i).toLowerCase(), a.slice(i + 1)];
        }),
      );
      return { value: decodeURIComponent(pair.slice('lm_rt='.length)), attributes, raw };
    };
    const cookieHeader = (value: string) => ({ Cookie: `other=1; lm_rt=${value}` });

    it('login sets an HttpOnly SameSite=Strict cookie scoped to /api/v1/auth and returns refreshToken: null', async () => {
      const email = uniqueEmail('web.login');
      const reg = await request(http).post(`${API}/auth/register`).set(WEB).send({ name: 'Web Parent', email, password }).expect(201);
      expect(reg.body.tokens.refreshToken).toBeNull();
      expect(reg.body.tokens.accessToken).toEqual(expect.any(String));
      expect(rtCookie(reg)?.value).toMatch(/^[A-Za-z0-9_-]{43}$/);

      const login = await request(http).post(`${API}/auth/login`).set(WEB).send({ email, password }).expect(200);
      expect(login.body.tokens.refreshToken).toBeNull();
      expect(login.body.user).not.toHaveProperty('email');
      const c = rtCookie(login)!;
      expect(c.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(c.attributes.get('httponly')).toBe(true);
      expect(c.attributes.get('samesite')).toBe('Strict');
      expect(c.attributes.get('path')).toBe('/api/v1/auth');
      expect(c.attributes.get('max-age')).toBe(String(30 * 86_400));
      expect(c.attributes.has('secure')).toBe(false); // COOKIE_SECURE defaults to false outside production
      await request(http).get(`${API}/users/me`).set(auth(login.body.tokens)).expect(200);
    });

    it('refresh via cookie rotates it; reusing the old cookie revokes the family; logout clears it', async () => {
      const email = uniqueEmail('web.refresh');
      await request(http).post(`${API}/auth/register`).send({ name: 'Web Parent', email, password }).expect(201);
      const login = await request(http).post(`${API}/auth/login`).set(WEB).send({ email, password }).expect(200);
      const first = rtCookie(login)!.value;

      // Cookie without the X-Client header is never accepted (native semantics: body token required).
      const noHeader = await request(http).post(`${API}/auth/refresh`).set(cookieHeader(first)).send({}).expect(400);
      expect(noHeader.body.error.code).toBe('VALIDATION_FAILED');
      expect(rtCookie(noHeader)).toBeNull();
      await request(http).post(`${API}/auth/refresh`).set({ ...cookieHeader(first), 'X-Client': 'mobile' }).send({}).expect(400);

      // Web refresh rotates: new cookie, null body token, working access token.
      const r1 = await request(http).post(`${API}/auth/refresh`).set(WEB).set(cookieHeader(first)).send({}).expect(200);
      expect(r1.body.refreshToken).toBeNull();
      const second = rtCookie(r1)!.value;
      expect(second).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(second).not.toBe(first);
      await request(http).get(`${API}/users/me`).set(auth(r1.body)).expect(200);

      // Reusing the rotated cookie value: 401, cookie cleared, whole family revoked.
      const reuse = await request(http).post(`${API}/auth/refresh`).set(WEB).set(cookieHeader(first)).send({}).expect(401);
      expect(reuse.body.error).toEqual({ code: 'INVALID_REFRESH_TOKEN', message: 'Your session has ended. Please sign in again.' });
      const cleared = rtCookie(reuse)!;
      expect(cleared.value).toBe('');
      expect(cleared.attributes.get('max-age')).toBe('0');
      expect(cleared.attributes.get('path')).toBe('/api/v1/auth');
      await request(http).post(`${API}/auth/refresh`).set(WEB).set(cookieHeader(second)).send({}).expect(401);
      await request(http).get(`${API}/users/me`).set(auth(r1.body)).expect(401);

      // Missing cookie on a web refresh: same 401 shape, cookie cleared.
      const missing = await request(http).post(`${API}/auth/refresh`).set(WEB).send({}).expect(401);
      expect(missing.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      expect(rtCookie(missing)?.attributes.get('max-age')).toBe('0');

      // Logout with the cookie: 204, cookie cleared, session gone.
      const login2 = await request(http).post(`${API}/auth/login`).set(WEB).send({ email, password }).expect(200);
      const third = rtCookie(login2)!.value;
      const out = await request(http).post(`${API}/auth/logout`).set(WEB).set(auth(login2.body.tokens)).set(cookieHeader(third)).send({}).expect(204);
      const outCookie = rtCookie(out)!;
      expect(outCookie.value).toBe('');
      expect(outCookie.attributes.get('max-age')).toBe('0');
      expect(outCookie.attributes.get('samesite')).toBe('Strict');
      expect(outCookie.attributes.get('httponly')).toBe(true);
      await request(http).get(`${API}/users/me`).set(auth(login2.body.tokens)).expect(401);
      await request(http).post(`${API}/auth/refresh`).set(WEB).set(cookieHeader(third)).send({}).expect(401);
    });

    it('logout with the cookie also ends a different session; revoke-others accepts the cookie', async () => {
      const email = uniqueEmail('web.revoke');
      const native = (await request(http).post(`${API}/auth/register`).send({ name: 'Web Parent', email, password }).expect(201)).body.tokens;
      const webLogin = await request(http).post(`${API}/auth/login`).set(WEB).send({ email, password }).expect(200);
      const webToken = rtCookie(webLogin)!.value;
      const other = (await request(http).post(`${API}/auth/login`).send({ email, password, deviceName: 'iPad' }).expect(200)).body.tokens;

      // Web revoke-others with no body: token comes from the cookie.
      await request(http).post(`${API}/auth/sessions/revoke-others`).set(WEB).set(auth(webLogin.body.tokens)).set(cookieHeader(webToken)).send({}).expect(204);
      await request(http).get(`${API}/users/me`).set(auth(native)).expect(401);
      await request(http).get(`${API}/users/me`).set(auth(other)).expect(401);
      await request(http).get(`${API}/users/me`).set(auth(webLogin.body.tokens)).expect(200);

      // Without a cookie, web revoke-others is a 401; native without a body token is a 400 as before.
      const webMissing = await request(http).post(`${API}/auth/sessions/revoke-others`).set(WEB).set(auth(webLogin.body.tokens)).send({}).expect(401);
      expect(webMissing.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      await request(http).post(`${API}/auth/sessions/revoke-others`).set(auth(webLogin.body.tokens)).set(cookieHeader(webToken)).send({}).expect(400);
    });

    it('native clients are unchanged: body tokens, no cookies, cookie ignored', async () => {
      const email = uniqueEmail('native');
      const reg = await request(http).post(`${API}/auth/register`).send({ name: 'Native Parent', email, password }).expect(201);
      expect(reg.body.tokens.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(reg.headers['set-cookie']).toBeUndefined();
      const login = await request(http).post(`${API}/auth/login`).send({ email, password }).expect(200);
      expect(login.headers['set-cookie']).toBeUndefined();
      const r = await request(http).post(`${API}/auth/refresh`).send({ refreshToken: login.body.tokens.refreshToken }).expect(200);
      expect(r.body.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(r.headers['set-cookie']).toBeUndefined();
      const missing = await request(http).post(`${API}/auth/refresh`).send({}).expect(400);
      expect(missing.body.error).toEqual({
        code: 'VALIDATION_FAILED',
        message: 'Some details need another look.',
        details: [{ field: 'refreshToken', message: 'Your session has ended. Please sign in again.' }],
      });
      const bad = await request(http).post(`${API}/auth/refresh`).send({ refreshToken: 'x'.repeat(43) }).expect(401);
      expect(bad.headers['set-cookie']).toBeUndefined();
      const out = await request(http).post(`${API}/auth/logout`).set(auth(r.body)).send({ refreshToken: r.body.refreshToken }).expect(204);
      expect(out.headers['set-cookie']).toBeUndefined();
      await request(http).post(`${API}/auth/refresh`).send({ refreshToken: r.body.refreshToken }).expect(401);
    });

    it('CORS: allowed origin may send X-Client with credentials; other origins get no allow-origin', async () => {
      const ok = await request(http)
        .options(`${API}/auth/refresh`)
        .set({ Origin: 'http://localhost:8081', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-client' })
        .expect(204);
      expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:8081');
      expect(ok.headers['access-control-allow-credentials']).toBe('true');
      const allowed = String(ok.headers['access-control-allow-headers']).toLowerCase().split(',').map((h) => h.trim());
      expect(allowed).toEqual(expect.arrayContaining(['authorization', 'content-type', 'x-client']));

      const evil = await request(http)
        .options(`${API}/auth/refresh`)
        .set({ Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-client' });
      expect(evil.headers['access-control-allow-origin']).toBeUndefined();

      const simple = await request(http).get(`${API}/health`).set({ Origin: 'https://evil.example' }).expect(200);
      expect(simple.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  it('reports health of every dependency', async () => {
    const res = await request(http).get(`${API}/health`).expect(200);
    expect(res.body).toEqual({ status: 'ok', checks: { database: 'ok', redis: 'ok', storage: 'ok' } });
  });
});
