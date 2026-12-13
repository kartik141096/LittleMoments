import type { Request, Response } from 'express';
import { loadConfig } from '../config/env';
import { clearRefreshCookie, isWebClient, readCookie, refreshTokenFromCookie, setRefreshCookie } from './web-session';

const baseEnv = {
  DATABASE_URL: 'postgresql://u:p@localhost:5433/db',
  REDIS_URL: 'redis://localhost:6380',
  JWT_ACCESS_SECRET: 'x'.repeat(40),
  S3_BUCKET: 'bucket',
  S3_ACCESS_KEY_ID: 'k',
  S3_SECRET_ACCESS_KEY: 's',
} as NodeJS.ProcessEnv;

const req = (headers: Record<string, string>) => ({ headers }) as unknown as Request;

describe('web session cookie helpers', () => {
  it('parses cookies without trusting malformed input', () => {
    expect(readCookie('a=1; lm_rt=abc_DEF-123; b=2', 'lm_rt')).toBe('abc_DEF-123');
    expect(readCookie('lm_rtx=1; xlm_rt=2', 'lm_rt')).toBeUndefined();
    expect(readCookie('lm_rt="quoted"', 'lm_rt')).toBe('quoted');
    expect(readCookie('lm_rt=%E0%A4%A', 'lm_rt')).toBeUndefined();
    expect(readCookie(undefined, 'lm_rt')).toBeUndefined();
  });

  it('only reads the cookie for X-Client: web', () => {
    const token = 'a'.repeat(43);
    expect(isWebClient(req({ 'x-client': 'web' }))).toBe(true);
    expect(isWebClient(req({ 'x-client': 'mobile' }))).toBe(false);
    expect(refreshTokenFromCookie(req({ cookie: `lm_rt=${token}` }))).toBeUndefined();
    expect(refreshTokenFromCookie(req({ cookie: `lm_rt=${token}`, 'x-client': 'web' }))).toBe(token);
    expect(refreshTokenFromCookie(req({ cookie: `lm_rt=${'a'.repeat(500)}`, 'x-client': 'web' }))).toBeUndefined();
  });

  it('COOKIE_SECURE defaults to true only in production and can be overridden', () => {
    expect(loadConfig({ ...baseEnv, NODE_ENV: 'production' }).COOKIE_SECURE).toBe(true);
    expect(loadConfig({ ...baseEnv, NODE_ENV: 'development' }).COOKIE_SECURE).toBe(false);
    expect(loadConfig({ ...baseEnv, NODE_ENV: 'development', COOKIE_SECURE: 'true' }).COOKIE_SECURE).toBe(true);
    expect(loadConfig({ ...baseEnv, NODE_ENV: 'production', COOKIE_SECURE: 'false' }).COOKIE_SECURE).toBe(false);
    expect(() => loadConfig({ ...baseEnv, CORS_ORIGINS: 'http://a.test,*' })).toThrow(/CORS_ORIGINS/);
  });

  it('sets and clears the cookie with the documented attributes', () => {
    const calls: unknown[][] = [];
    const res = { cookie: (...args: unknown[]) => calls.push(args) } as unknown as Response;
    const config = loadConfig({ ...baseEnv, NODE_ENV: 'production' });
    setRefreshCookie(res, 'tok', config);
    clearRefreshCookie(res, config);
    const attrs = { httpOnly: true, sameSite: 'strict', path: '/api/v1/auth', secure: true };
    expect(calls[0]).toEqual(['lm_rt', 'tok', { ...attrs, maxAge: 30 * 86_400_000 }]);
    expect(calls[1]).toEqual(['lm_rt', '', { ...attrs, maxAge: 0 }]);
  });
});
