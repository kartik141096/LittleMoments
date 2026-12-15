import type { Request } from 'express';
import { gatewayOriginOf, runWithRequestContext } from '../common/request-context';
import type { AppConfig } from '../config/env';
import { S3StorageProvider } from './s3-storage.provider';

const config = {
  S3_REGION: 'us-east-1',
  S3_FORCE_PATH_STYLE: true,
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
  S3_ENDPOINT: 'http://localhost:8333',
  S3_PUBLIC_ENDPOINT: 'http://192.168.1.50:8333',
  S3_BUCKET: 'bucket',
} as unknown as AppConfig;

const req = (headers: Record<string, string>) => ({ headers }) as unknown as Request;
const allowed = ['https://192.168.1.50:8443', 'https://localhost:8443', 'http://localhost:8081'];

describe('gateway origin detection', () => {
  it('uses the HTTPS origin the browser came through when it is allowed', () => {
    expect(gatewayOriginOf(req({ 'x-forwarded-proto': 'https', host: '192.168.1.50:8443' }), allowed)).toBe('https://192.168.1.50:8443');
    expect(gatewayOriginOf(req({ 'x-forwarded-proto': 'https', host: 'localhost:8443' }), allowed)).toBe('https://localhost:8443');
  });

  it('ignores plain HTTP and origins that are not on the allow-list', () => {
    expect(gatewayOriginOf(req({ host: '192.168.1.50:4000' }), allowed)).toBeUndefined();
    expect(gatewayOriginOf(req({ 'x-forwarded-proto': 'https', host: 'evil.example:8443' }), allowed)).toBeUndefined();
  });
});

describe('S3StorageProvider signing host', () => {
  const provider = new S3StorageProvider(config);
  const put = () => provider.presignPut('k', { contentType: 'image/jpeg', contentLength: 3, expiresInSeconds: 60 });

  it('signs for the public endpoint by default (phones, and browsers on plain HTTP)', async () => {
    expect((await put()).url.startsWith('http://192.168.1.50:8333/bucket/k')).toBe(true);
    const plainWeb = await runWithRequestContext({ webClient: true }, put);
    expect(plainWeb.url.startsWith('http://192.168.1.50:8333/bucket/k')).toBe(true);
  });

  it('signs for the exact gateway origin the browser used', async () => {
    for (const origin of ['https://192.168.1.50:8443', 'https://localhost:8443']) {
      const ctx = { webClient: true, gatewayOrigin: origin };
      expect((await runWithRequestContext(ctx, put)).url.startsWith(`${origin}/bucket/k`)).toBe(true);
      const get = await runWithRequestContext(ctx, () => provider.presignGet('k', { expiresInSeconds: 60 }));
      expect(get.url.startsWith(`${origin}/bucket/k`)).toBe(true);
    }
  });

  it('always signs for AWS S3 when no custom endpoint is set, even behind the HTTPS gateway', async () => {
    const aws = new S3StorageProvider({
      ...config,
      S3_ENDPOINT: undefined,
      S3_PUBLIC_ENDPOINT: undefined,
      S3_FORCE_PATH_STYLE: false,
      S3_REGION: 'ap-south-1',
    } as unknown as AppConfig);
    const ctx = { webClient: true, gatewayOrigin: 'https://203.0.113.10' };
    const awsPut = await runWithRequestContext(ctx, () =>
      aws.presignPut('k', { contentType: 'image/jpeg', contentLength: 3, expiresInSeconds: 60 }),
    );
    expect(awsPut.url.startsWith('https://bucket.s3.ap-south-1.amazonaws.com/k')).toBe(true);
    const awsGet = await runWithRequestContext(ctx, () => aws.presignGet('k', { expiresInSeconds: 60 }));
    expect(awsGet.url.startsWith('https://bucket.s3.ap-south-1.amazonaws.com/k')).toBe(true);
  });

  it('keeps internal reads on the server endpoint', async () => {
    const ctx = { webClient: true, gatewayOrigin: 'https://localhost:8443' };
    const get = await runWithRequestContext(ctx, () => provider.presignGet('k', { expiresInSeconds: 60, internal: true }));
    expect(get.url.startsWith('http://localhost:8333/bucket/k')).toBe(true);
  });
});
