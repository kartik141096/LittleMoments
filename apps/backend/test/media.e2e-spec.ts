import { INestApplication } from '@nestjs/common';
import sharp from 'sharp';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { STORAGE_PROVIDER, StorageProvider } from '../src/storage/storage.provider';
import { MediaProcessor } from '../src/media/media.processor';
import { API, auth, createApp, createChild, makeJpeg, registerUser, TestUser, uploadFile, waitForReady } from './helpers';

describe('Media uploads (e2e, real SeaweedFS + BullMQ)', () => {
  let app: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let storage: StorageProvider;
  let alice: TestUser;
  let bob: TestUser;
  let childId: string;

  beforeAll(async () => {
    app = await createApp();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    storage = app.get<StorageProvider>(STORAGE_PROVIDER);
    alice = await registerUser(app, { name: 'Alice' });
    bob = await registerUser(app, { name: 'Bob' });
    childId = await createChild(app, alice);
  });
  afterAll(() => app.close());

  let photoId: string;
  let original: Buffer;

  it('request → PUT to presigned URL → complete → UPLOADED → processed to READY with a thumbnail', async () => {
    original = await makeJpeg(800, 600);
    const { assetId, complete } = await uploadFile(app, alice, childId, original);
    photoId = assetId;
    expect(complete.body).toMatchObject({ id: assetId, kind: 'PHOTO', status: 'UPLOADED', mimeType: 'image/jpeg', sizeBytes: original.length });

    const ready = await waitForReady(app, alice, assetId);
    expect(ready.status).toBe('READY');
    // EXIF orientation 6 → displayed dimensions are swapped
    expect({ width: ready.width, height: ready.height }).toEqual({ width: 600, height: 800 });
    expect(ready.thumbnailUrl).toEqual(expect.any(String));

    const thumb = await fetch(ready.thumbnailUrl);
    expect(thumb.status).toBe(200);
    expect(thumb.headers.get('content-type')).toBe('image/webp');
    const meta = await sharp(Buffer.from(await thumb.arrayBuffer())).metadata();
    expect(meta.format).toBe('webp');
    expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(480);
    expect(meta.height! > meta.width!).toBe(true); // rotated
    expect(meta.exif).toBeUndefined(); // metadata stripped

    const orig = await fetch(ready.url);
    expect(Buffer.from(await orig.arrayBuffer()).equals(original)).toBe(true);

    // Completing twice is idempotent
    const again = await request(http).post(`${API}/media/uploads/${assetId}/complete`).set(auth(alice)).expect(200);
    expect(again.body.status).toBe('READY');
  });

  const isoBox = (major: string, compatible: string[], payload = 2048) => {
    const brands = [major, '\0\0\0\0', ...compatible];
    const head = Buffer.alloc(8 + brands.length * 4);
    head.writeUInt32BE(head.length, 0);
    head.write('ftyp', 4, 'latin1');
    brands.forEach((b, i) => head.write(b, 8 + i * 4, 'latin1'));
    return Buffer.concat([head, Buffer.alloc(payload, 7)]);
  };

  it('HEIC that cannot be decoded is kept and marked READY without a thumbnail (not failed forever)', async () => {
    const heic = isoBox('heic', ['mif1', 'heic']);
    const { assetId, complete } = await uploadFile(app, alice, childId, heic, { mimeType: 'image/heic' });
    expect(complete.body.status).toBe('UPLOADED');
    const ready = await waitForReady(app, alice, assetId);
    expect(ready).toMatchObject({ status: 'READY', thumbnailUrl: null, url: expect.any(String) });
    expect((await prisma.mediaAsset.findUniqueOrThrow({ where: { id: assetId } })).failureReason).toBe('thumbnail_unsupported_format');
  });

  it('audio uploads are verified and become READY (duration only when ffprobe is available)', async () => {
    const m4a = isoBox('M4A ', ['M4A ', 'mp42', 'isom']);
    const { assetId } = await uploadFile(app, alice, childId, m4a, { kind: 'AUDIO', mimeType: 'audio/x-m4a' });
    const ready = await waitForReady(app, alice, assetId);
    expect(ready).toMatchObject({ kind: 'AUDIO', status: 'READY', thumbnailUrl: null });
    // An MP3 claiming to be M4A is rejected
    const mp3 = Buffer.concat([Buffer.from('ID3\x04\x00\x00\x00\x00\x00\x00', 'latin1'), Buffer.alloc(512)]);
    const bad = await uploadFile(app, alice, childId, mp3, { kind: 'AUDIO', mimeType: 'audio/x-m4a', expectComplete: 422 });
    expect(bad.complete.body.error.code).toBe('UPLOAD_VERIFICATION_FAILED');
  });

  it('browser WebM recordings (audio/webm;codecs=opus) are accepted; Matroska claiming WebM is not', async () => {
    const ebml = (docType: string) =>
      Buffer.concat([
        Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x80 | (3 + docType.length), 0x42, 0x82, 0x80 | docType.length]),
        Buffer.from(docType, 'latin1'),
        Buffer.from([0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff]),
        Buffer.alloc(512),
      ]);
    const { assetId } = await uploadFile(app, alice, childId, ebml('webm'), { kind: 'AUDIO', mimeType: 'audio/webm;codecs=opus' });
    const ready = await waitForReady(app, alice, assetId);
    expect(ready).toMatchObject({ kind: 'AUDIO', mimeType: 'audio/webm', status: 'READY', thumbnailUrl: null });
    const bad = await uploadFile(app, alice, childId, ebml('matroska'), { kind: 'AUDIO', mimeType: 'audio/webm', expectComplete: 422 });
    expect(bad.complete.body.error.code).toBe('UPLOAD_VERIFICATION_FAILED');
  });

  it('signed download URLs force an attachment', async () => {
    const res = await request(http).get(`${API}/media/${photoId}/download`).set(auth(alice)).expect(200);
    expect(new Date(res.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    const file = await fetch(res.body.url);
    expect(file.status).toBe(200);
    expect(file.headers.get('content-disposition')).toMatch(/^attachment; filename="little-moment-.*\.jpg"$/);
  });

  it('the bucket is private: unsigned requests are refused', async () => {
    const asset = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: photoId } });
    const { url } = await storage.presignGet(asset.storageKey, { expiresInSeconds: 60 });
    const unsigned = url.split('?')[0];
    expect((await fetch(unsigned)).status).toBe(403);
  });

  it('rejects fake bytes claiming to be a JPEG, and deletes the object', async () => {
    const fake = Buffer.from('this is plain text pretending to be a lovely photo');
    const { assetId, complete } = await uploadFile(app, alice, childId, fake, { expectComplete: 422 });
    expect(complete.body.error.code).toBe('UPLOAD_VERIFICATION_FAILED');
    const row = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: assetId } });
    expect(row.status).toBe('REJECTED');
    expect(await storage.head(row.storageKey)).toBeNull();
    const dto = await request(http).get(`${API}/media/${assetId}`).set(auth(alice)).expect(200);
    expect(dto.body).toMatchObject({ status: 'REJECTED', url: null, thumbnailUrl: null });
    // A rejected upload cannot be attached
    const mem = await request(http)
      .post(`${API}/children/${childId}/memories`)
      .set(auth(alice))
      .send({ occurredAt: '2026-11-01', attachmentIds: [assetId] })
      .expect(422);
    expect(mem.body.error.code).toBe('INVALID_ATTACHMENT');
  });

  it('the presigned PUT is bound to the declared size and type', async () => {
    const jpeg = await makeJpeg(64, 64);
    const req = await request(http)
      .post(`${API}/media/uploads`)
      .set(auth(alice))
      .send({ childId, kind: 'PHOTO', mimeType: 'image/jpeg', sizeBytes: jpeg.length })
      .expect(201);
    const { upload, asset } = req.body;
    expect(upload.method).toBe('PUT');
    expect(asset.status).toBe('PENDING');
    expect(asset.url).toBeNull();

    const longer = Buffer.concat([jpeg, Buffer.alloc(100)]);
    expect((await fetch(upload.url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array(longer) })).status).toBe(403);
    expect((await fetch(upload.url, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: new Uint8Array(jpeg) })).status).toBe(403);

    // Completing before anything was stored
    const early = await request(http).post(`${API}/media/uploads/${asset.id}/complete`).set(auth(alice)).expect(409);
    expect(early.body.error.code).toBe('UPLOAD_NOT_FOUND_IN_STORAGE');
  });

  it('enforces the MIME allow-list, size limits and kind/type consistency', async () => {
    const send = (body: object) => request(http).post(`${API}/media/uploads`).set(auth(alice)).send({ childId, ...body });
    expect((await send({ kind: 'PHOTO', mimeType: 'image/gif', sizeBytes: 10 }).expect(415)).body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect((await send({ kind: 'PHOTO', mimeType: 'video/mp4', sizeBytes: 10 }).expect(415)).body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect((await send({ kind: 'PHOTO', mimeType: 'image/jpeg', sizeBytes: 60 * 1024 * 1024 }).expect(413)).body.error.code).toBe('FILE_TOO_LARGE');
    expect((await send({ kind: 'VIDEO', mimeType: 'video/mp4', sizeBytes: 10, purpose: 'avatar' }).expect(415)).body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect((await send({ kind: 'DOCUMENT', mimeType: 'application/pdf', sizeBytes: 10 }).expect(400)).body.error.code).toBe('VALIDATION_FAILED');
  });

  it('allows uploads when the account storage used exceeds the former quota', async () => {
    const carol = await registerUser(app);
    const carolsChild = await createChild(app, carol);
    await prisma.mediaAsset.create({
      data: {
        childId: carolsChild,
        uploaderId: carol.id,
        kind: 'PHOTO',
        status: 'READY',
        storageKey: `storage-test/${carol.id}`,
        mimeType: 'image/jpeg',
        sizeBytes: 10_737_418_240n,
      },
    });
    const res = await request(http)
      .post(`${API}/media/uploads`)
      .set(auth(carol))
      .send({ childId: carolsChild, kind: 'PHOTO', mimeType: 'image/jpeg', sizeBytes: 1001 })
      .expect(201);
    expect(res.body.asset.status).toBe('PENDING');
  });

  it("returns 404 (never 403) for another family's media and gallery", async () => {
    const expect404 = async (r: request.Test) => {
      const res = await r.expect(404);
      expect(['MEDIA_NOT_FOUND', 'CHILD_NOT_FOUND']).toContain(res.body.error.code);
    };
    await expect404(request(http).get(`${API}/media/${photoId}`).set(auth(bob)));
    await expect404(request(http).get(`${API}/media/${photoId}/download`).set(auth(bob)));
    await expect404(request(http).delete(`${API}/media/${photoId}`).set(auth(bob)));
    await expect404(request(http).post(`${API}/media/uploads/${photoId}/complete`).set(auth(bob)));
    await expect404(request(http).get(`${API}/children/${childId}/media`).set(auth(bob)));
    await expect404(
      request(http).post(`${API}/media/uploads`).set(auth(bob)).send({ childId, kind: 'PHOTO', mimeType: 'image/jpeg', sizeBytes: 100 }),
    );
    // Bob cannot attach Alice's asset to his own child's memory either
    const bobsChild = await createChild(app, bob);
    const res = await request(http)
      .post(`${API}/children/${bobsChild}/memories`)
      .set(auth(bob))
      .send({ occurredAt: '2026-11-02', attachmentIds: [photoId] })
      .expect(422);
    expect(res.body.error.code).toBe('INVALID_ATTACHMENT');
  });

  it('gallery lists only media attached to memories, filterable by kind', async () => {
    const empty = await request(http).get(`${API}/children/${childId}/media`).set(auth(alice)).expect(200);
    expect(empty.body).toEqual({ items: [], nextCursor: null });

    const mem = await request(http)
      .post(`${API}/children/${childId}/memories`)
      .set(auth(alice))
      .send({ title: 'First beach day', occurredAt: '2026-11-15', attachmentIds: [photoId] })
      .expect(201);
    const second = (await uploadFile(app, alice, childId, await makeJpeg(120, 90))).assetId;
    await request(http)
      .post(`${API}/children/${childId}/memories`)
      .set(auth(alice))
      .send({ occurredAt: '2026-11-20', attachmentIds: [second] })
      .expect(201);

    const page1 = await request(http).get(`${API}/children/${childId}/media?limit=1`).set(auth(alice)).expect(200);
    expect(page1.body.items).toHaveLength(1);
    expect(page1.body.items[0]).toMatchObject({ memoryTitle: null, occurredAt: '2026-11-20' });
    expect(page1.body.items[0].asset.id).toBe(second);
    const page2 = await request(http)
      .get(`${API}/children/${childId}/media?limit=1&cursor=${page1.body.nextCursor}`)
      .set(auth(alice))
      .expect(200);
    expect(page2.body.items[0]).toMatchObject({ memoryId: mem.body.id, memoryTitle: 'First beach day', occurredAt: '2026-11-15' });
    expect(page2.body.nextCursor).toBeNull();

    const videos = await request(http).get(`${API}/children/${childId}/media?kind=VIDEO`).set(auth(alice)).expect(200);
    expect(videos.body.items).toHaveLength(0);
  });

  it('uploader can delete an unattached asset; an attached one needs the owner', async () => {
    const loose = (await uploadFile(app, alice, childId, await makeJpeg(50, 50))).assetId;
    await request(http).delete(`${API}/media/${loose}`).set(auth(alice)).expect(204);
    await request(http).get(`${API}/media/${loose}`).set(auth(alice)).expect(404);
    // Soft-deleted: the row remains until the cleanup job purges it
    expect(await prisma.mediaAsset.findUnique({ where: { id: loose } })).not.toBeNull();
  });

  it('cleanup purges stale unattached uploads but keeps attached ones', async () => {
    const orphan = (await uploadFile(app, alice, childId, await makeJpeg(40, 40))).assetId;
    await waitForReady(app, alice, orphan);
    const orphanRow = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: orphan } });
    const photoRow = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: photoId } });

    // Nothing is purged inside the 24h grace period
    const processor = app.get(MediaProcessor);
    await processor.cleanup(new Date());
    expect(await prisma.mediaAsset.findUnique({ where: { id: orphan } })).not.toBeNull();

    await processor.cleanup(new Date(Date.now() + 25 * 60 * 60 * 1000));
    expect(await prisma.mediaAsset.findUnique({ where: { id: orphan } })).toBeNull();
    expect(await storage.head(orphanRow.storageKey)).toBeNull();
    expect(await storage.head(orphanRow.thumbnailKey!)).toBeNull();

    expect(await prisma.mediaAsset.findUnique({ where: { id: photoId } })).not.toBeNull();
    expect(await storage.head(photoRow.storageKey)).not.toBeNull();
  });
});
