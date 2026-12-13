import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import type { AuthResponse } from '@little-moments/shared';
import { AppModule } from '../src/app.module';
import { loadConfig } from '../src/config/env';
import { setupApp } from '../src/setup-app';

export const API = '/api/v1';

export async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ bufferLogs: true });
  setupApp(app, loadConfig());
  await app.init();
  return app;
}

export const uniqueEmail = (label = 'parent') => `${label}.${randomUUID().slice(0, 8)}@example.test`;

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function waitFor<T>(fn: () => Promise<T | null | undefined | false>, timeoutMs = 20_000, everyMs = 200): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v) return v as T;
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await sleep(everyMs);
  }
}

export interface TestUser {
  id: string;
  email: string;
  password: string;
  accessToken: string;
  refreshToken: string;
}

export async function registerUser(app: INestApplication, opts: { name?: string } = {}): Promise<TestUser> {
  const email = uniqueEmail();
  const password = 'a-long-enough-password';
  const res = await request(app.getHttpServer())
    .post(`${API}/auth/register`)
    .send({ name: opts.name ?? 'Test Parent', email, password })
    .expect(201);
  const body = res.body as AuthResponse;
  const user: TestUser = {
    id: body.user.id,
    email,
    password,
    accessToken: body.tokens.accessToken,
    refreshToken: body.tokens.refreshToken as string, // native flow: always a string
  };
  return user;
}

export const auth = (u: { accessToken: string }) => ({ Authorization: `Bearer ${u.accessToken}` });

export async function createChild(app: INestApplication, u: TestUser, body: Record<string, unknown> = {}): Promise<string> {
  const res = await request(app.getHttpServer())
    .post(`${API}/children`)
    .set(auth(u))
    .send({ name: 'Millie', dateOfBirth: '2026-04-01', ...body })
    .expect(201);
  return res.body.id as string;
}

/** A small but real JPEG (with EXIF orientation 6 = rotated 90°). */
export function makeJpeg(width = 800, height = 600): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 244, g: 199, b: 161 } } })
    .jpeg({ quality: 70 })
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

/** Full client upload flow: request → PUT to the presigned URL → complete. Returns the asset id. */
export async function uploadFile(
  app: INestApplication,
  u: TestUser,
  childId: string,
  bytes: Buffer,
  opts: { kind?: string; mimeType?: string; expectComplete?: number } = {},
): Promise<{ assetId: string; complete: request.Response }> {
  const kind = opts.kind ?? 'PHOTO';
  const mimeType = opts.mimeType ?? 'image/jpeg';
  const req = await request(app.getHttpServer())
    .post(`${API}/media/uploads`)
    .set(auth(u))
    .send({ childId, kind, mimeType, sizeBytes: bytes.length, fileName: 'IMG_0001.jpg' })
    .expect(201);
  const { asset, upload } = req.body;
  const put = await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: new Uint8Array(bytes) });
  if (put.status !== 200) throw new Error(`PUT to storage failed with ${put.status}`);
  const complete = await request(app.getHttpServer())
    .post(`${API}/media/uploads/${asset.id}/complete`)
    .set(auth(u))
    .expect(opts.expectComplete ?? 200);
  return { assetId: asset.id, complete };
}

export async function waitForReady(app: INestApplication, u: TestUser, assetId: string) {
  return waitFor(async () => {
    const res = await request(app.getHttpServer()).get(`${API}/media/${assetId}`).set(auth(u));
    return ['READY', 'FAILED'].includes(res.body.status) ? res.body : null;
  });
}
