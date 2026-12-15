import { loadConfig } from './env';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  S3_BUCKET: 'bucket',
} as NodeJS.ProcessEnv;

describe('S3 credentials config', () => {
  it('accepts both static keys', () => {
    const c = loadConfig({ ...base, S3_ACCESS_KEY_ID: 'key', S3_SECRET_ACCESS_KEY: 'secret' });
    expect(c.S3_ACCESS_KEY_ID).toBe('key');
    expect(c.S3_SECRET_ACCESS_KEY).toBe('secret');
  });

  it('treats missing or empty keys as "use the IAM role"', () => {
    expect(loadConfig({ ...base }).S3_ACCESS_KEY_ID).toBeUndefined();
    const empty = loadConfig({ ...base, S3_ACCESS_KEY_ID: '', S3_SECRET_ACCESS_KEY: '  ' });
    expect(empty.S3_ACCESS_KEY_ID).toBeUndefined();
    expect(empty.S3_SECRET_ACCESS_KEY).toBeUndefined();
  });

  it('refuses only one of the two keys', () => {
    expect(() => loadConfig({ ...base, S3_ACCESS_KEY_ID: 'key' })).toThrow(/S3_ACCESS_KEY_ID/);
    expect(() => loadConfig({ ...base, S3_SECRET_ACCESS_KEY: 'secret' })).toThrow(/S3_ACCESS_KEY_ID/);
  });
});
