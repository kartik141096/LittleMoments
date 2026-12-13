import { INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { STORAGE_PROVIDER, StorageProvider } from '../src/storage/storage.provider';
import { AccountPurgeProcessor } from '../src/users/account-purge.processor';
import { ACCOUNT_QUEUE } from '../src/queue/queues';
import { API, auth, createApp, createChild, makeJpeg, registerUser, TestUser, uploadFile, waitForReady } from './helpers';

describe('Users & account (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(() => app.close());

  it('reads and updates the profile, including an avatar', async () => {
    const u = await registerUser(app, { name: 'Dana' });
    const me = await request(http).get(`${API}/users/me`).set(auth(u)).expect(200);
    expect(me.body).toEqual({ id: u.id, name: 'Dana', avatarUrl: null, createdAt: expect.any(String) });

    const child = await createChild(app, u);
    const { assetId } = await uploadFile(app, u, child, await makeJpeg(120, 120));
    const updated = await request(http).patch(`${API}/users/me`).set(auth(u)).send({ name: 'Dana Ng', avatarAssetId: assetId }).expect(200);
    expect(updated.body.name).toBe('Dana Ng');
    expect((await fetch(updated.body.avatarUrl)).status).toBe(200);
    await request(http).patch(`${API}/users/me`).set(auth(u)).send({ email: 'x@y.z' }).expect(400);
  });

  it('creates preferences lazily and validates updates', async () => {
    const u = await registerUser(app);
    const prefs = await request(http).get(`${API}/users/me/preferences`).set(auth(u)).expect(200);
    expect(prefs.body).toEqual({
      pushEnabled: false,
      reminderFrequency: 'monthly',
      quietHoursStart: null,
      quietHoursEnd: null,
      timezone: 'UTC',
      aiEnabled: false,
    });
    const updated = await request(http)
      .patch(`${API}/users/me/preferences`)
      .set(auth(u))
      .send({ timezone: 'Asia/Singapore', reminderFrequency: 'weekly', quietHoursStart: '21:00', quietHoursEnd: '07:30' })
      .expect(200);
    expect(updated.body).toMatchObject({ timezone: 'Asia/Singapore', reminderFrequency: 'weekly', quietHoursStart: '21:00' });
    await request(http).patch(`${API}/users/me/preferences`).set(auth(u)).send({ timezone: 'Mars/Olympus' }).expect(400);
    await request(http).patch(`${API}/users/me/preferences`).set(auth(u)).send({ quietHoursStart: '25:00' }).expect(400);
    await request(http).patch(`${API}/users/me/preferences`).set(auth(u)).send({ reminderFrequency: 'hourly' }).expect(400);
    await request(http).patch(`${API}/users/me/preferences`).set(auth(u)).send({ emailEnabled: false }).expect(400);
  });

  it('reports storage usage from verified uploads', async () => {
    const u = await registerUser(app);
    const child = await createChild(app, u);
    const jpeg = await makeJpeg(90, 90);
    await uploadFile(app, u, child, jpeg);
    await request(http).post(`${API}/media/uploads`).set(auth(u)).send({ childId: child, kind: 'PHOTO', mimeType: 'image/jpeg', sizeBytes: 5000 }).expect(201); // pending: not counted
    const res = await request(http).get(`${API}/users/me/storage`).set(auth(u)).expect(200);
    expect(res.body).toEqual({
      usedBytes: jpeg.length,
    });
  });

  it('changing the password revokes other sessions but keeps this one', async () => {
    const u = await registerUser(app);
    const other = (await request(http).post(`${API}/auth/login`).send({ email: u.email, password: u.password }).expect(200)).body.tokens;
    const wrong = await request(http).post(`${API}/users/me/password`).set(auth(u)).send({ currentPassword: 'nope-nope-nope', newPassword: 'a-new-password-123' }).expect(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    await request(http).post(`${API}/users/me/password`).set(auth(u)).send({ currentPassword: u.password, newPassword: 'a-new-password-123' }).expect(204);
    await request(http).get(`${API}/users/me`).set(auth(other)).expect(401);
    await request(http).get(`${API}/users/me`).set(auth(u)).expect(200);
    await request(http).post(`${API}/auth/login`).send({ email: u.email, password: 'a-new-password-123' }).expect(200);
  });

  it('account deletion revokes sessions, soft-deletes content and schedules a purge that removes everything', async () => {
    const u: TestUser = await registerUser(app, { name: 'Eve' });
    const second = (await request(http).post(`${API}/auth/login`).send({ email: u.email, password: u.password }).expect(200)).body.tokens;
    const child = await createChild(app, u);
    const { assetId } = await uploadFile(app, u, child, await makeJpeg(80, 80));
    await waitForReady(app, u, assetId);
    const memory = await request(http)
      .post(`${API}/children/${child}/memories`)
      .set(auth(u))
      .send({ title: 'Goodbye', occurredAt: '2026-11-01', attachmentIds: [assetId] })
      .expect(201);

    await request(http).delete(`${API}/users/me`).set(auth(u)).send({ password: 'wrong-password-here' }).expect(401);
    await request(http).delete(`${API}/users/me`).set(auth(u)).send({ password: u.password }).expect(204);

    // All sessions revoked, sign-in no longer possible
    await request(http).get(`${API}/users/me`).set(auth(u)).expect(401);
    await request(http).get(`${API}/users/me`).set(auth(second)).expect(401);
    await request(http).post(`${API}/auth/refresh`).send({ refreshToken: u.refreshToken }).expect(401);
    await request(http).post(`${API}/auth/login`).send({ email: u.email, password: u.password }).expect(401);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(user.status).toBe('PENDING_DELETION');
    expect((await prisma.childProfile.findUniqueOrThrow({ where: { id: child } })).deletedAt).not.toBeNull();
    expect((await prisma.memory.findUniqueOrThrow({ where: { id: memory.body.id } })).deletedAt).not.toBeNull();
    const asset = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: assetId } });
    expect(asset.deletedAt).not.toBeNull();

    // Purge is scheduled 14 days out
    const queue = app.get<Queue>(getQueueToken(ACCOUNT_QUEUE));
    const job = await queue.getJob(`purge-${u.id}`);
    expect(job).toBeDefined();
    expect(job!.opts.delay).toBe(14 * 86_400_000);
    await job!.remove();

    // Run the purge now (instead of waiting 14 days): storage objects and rows are gone
    const storage = app.get<StorageProvider>(STORAGE_PROVIDER);
    expect(await storage.head(asset.storageKey)).not.toBeNull();
    await expect(app.get(AccountPurgeProcessor).purge(u.id)).resolves.toBe('purged');
    expect(await storage.head(asset.storageKey)).toBeNull();
    expect(await storage.head(asset.thumbnailKey!)).toBeNull();
    expect(await prisma.user.findUnique({ where: { id: u.id } })).toBeNull();
    expect(await prisma.childProfile.findUnique({ where: { id: child } })).toBeNull();
    expect(await prisma.memory.findUnique({ where: { id: memory.body.id } })).toBeNull();
    expect(await prisma.mediaAsset.findUnique({ where: { id: assetId } })).toBeNull();
    expect(await prisma.session.count({ where: { userId: u.id } })).toBe(0);
    await expect(app.get(AccountPurgeProcessor).purge(u.id)).resolves.toBe('already-purged');
  });
});
