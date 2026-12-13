import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { todayIsoDate, type LetterDto, type LetterSummaryDto } from '@little-moments/shared';
import { PrismaService } from '../src/prisma/prisma.service';
import { STORAGE_PROVIDER, StorageProvider } from '../src/storage/storage.provider';
import { MediaProcessor } from '../src/media/media.processor';
import { AccountPurgeProcessor } from '../src/users/account-purge.processor';
import { addDaysIso } from '../src/common/dates';
import { API, auth, createApp, createChild, makeJpeg, registerUser, TestUser, uploadFile, waitForReady } from './helpers';

describe('Letters (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let storage: StorageProvider;
  let alice: TestUser;
  let bob: TestUser;
  let childId: string;
  let otherChildId: string;
  const today = todayIsoDate();
  const nextYear = addDaysIso(today, 365);

  const post = (u: TestUser, path: string, body: object) => request(http).post(`${API}${path}`).set(auth(u)).send(body);
  const patch = (u: TestUser, path: string, body: object) => request(http).patch(`${API}${path}`).set(auth(u)).send(body);
  const get = (u: TestUser, path: string) => request(http).get(`${API}${path}`).set(auth(u));
  const list = async (u: TestUser, child = childId) => (await get(u, `/children/${child}/letters`).expect(200)).body as LetterSummaryDto[];

  beforeAll(async () => {
    app = await createApp();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    storage = app.get<StorageProvider>(STORAGE_PROVIDER);
    alice = await registerUser(app, { name: 'Alice' });
    bob = await registerUser(app, { name: 'Bob' });
    childId = await createChild(app, alice, { name: 'Millie', dateOfBirth: '2020-03-10' }); // 6 years old
    otherChildId = await createChild(app, alice, { name: 'Leo', dateOfBirth: '2025-01-01' });
  });
  afterAll(() => app.close());

  let openId: string;
  let sealedId: string;

  it('creates an open letter (defaults: written today, not sealed)', async () => {
    const res = await post(alice, `/children/${childId}/letters`, {
      title: '  The day you were born  ',
      content: 'Dear Millie,\n\nYou arrived on a rainy Tuesday.',
      category: '  Birthday ',
    }).expect(201);
    const l = res.body as LetterDto;
    openId = l.id;
    expect(l).toMatchObject({
      childId,
      title: 'The day you were born',
      category: 'Birthday',
      writtenAt: today,
      sealed: false,
      unlock: { type: 'NONE', date: null, age: null, opensOn: null },
      content: 'Dear Millie,\n\nYou arrived on a rainy Tuesday.',
      attachments: [],
      attachmentCount: 0,
      author: { id: alice.id, name: 'Alice' },
      canEdit: true,
    });
    const row = await prisma.letter.findUniqueOrThrow({ where: { id: openId } });
    expect(row.sealedAt).toBeNull();
  });

  it('creates a DATE-sealed letter: the list hides the excerpt; the owner can still read it', async () => {
    const res = await post(alice, `/children/${childId}/letters`, {
      title: 'Open this next year',
      content: 'A secret for future you.',
      writtenAt: addDaysIso(today, -3),
      unlock: { type: 'DATE', date: nextYear },
    }).expect(201);
    sealedId = res.body.id;
    expect(res.body.sealed).toBe(true);
    expect(res.body.unlock).toEqual({ type: 'DATE', date: nextYear, age: null, opensOn: nextYear });
    expect((await prisma.letter.findUniqueOrThrow({ where: { id: sealedId } })).sealedAt).not.toBeNull();

    const items = await list(alice);
    const sealed = items.find((i) => i.id === sealedId)!;
    expect(sealed).toMatchObject({ sealed: true, excerpt: null, unlock: { opensOn: nextYear } });
    expect(JSON.stringify(sealed)).not.toContain('secret');
    const open = items.find((i) => i.id === openId)!;
    expect(open).toMatchObject({ sealed: false, excerpt: 'Dear Millie, You arrived on a rainy Tuesday.' });
    // writtenAt desc
    expect(items.map((i) => i.id)).toEqual([openId, sealedId]);

    const full = await get(alice, `/letters/${sealedId}`).expect(200);
    expect(full.body).toMatchObject({ sealed: true, content: 'A secret for future you.' });
  });

  it('AGE-sealed letters resolve to that birthday (and follow DOB edits)', async () => {
    const res = await post(alice, `/children/${childId}/letters`, {
      title: 'For your 18th',
      content: 'You are grown up now.',
      unlock: { type: 'AGE', age: 18 },
    }).expect(201);
    expect(res.body.unlock).toEqual({ type: 'AGE', date: null, age: 18, opensOn: '2038-03-10' });
    expect(res.body.sealed).toBe(true);
    expect(dateCol((await prisma.letter.findUniqueOrThrow({ where: { id: res.body.id } })).unlockDate)).toBe('2038-03-10');

    // Correcting the DOB moves the opening date (read time and indexed column)
    await patch(alice, `/children/${childId}`, { dateOfBirth: '2020-03-12' }).expect(200);
    expect((await get(alice, `/letters/${res.body.id}`).expect(200)).body.unlock.opensOn).toBe('2038-03-12');
    expect(dateCol((await prisma.letter.findUniqueOrThrow({ where: { id: res.body.id } })).unlockDate)).toBe('2038-03-12');
    await patch(alice, `/children/${childId}`, { dateOfBirth: '2020-03-10' }).expect(200);
  });

  it('rejects invalid unlocks with 422 INVALID_UNLOCK', async () => {
    const base = { title: 'Nope', content: 'Nope.' };
    for (const unlock of [
      { type: 'DATE', date: today },
      { type: 'DATE', date: addDaysIso(today, -1) },
      { type: 'DATE', date: '2030-02-30' },
      { type: 'DATE', date: addDaysIso(today, 365 * 101) },
      { type: 'DATE' },
      { type: 'AGE', age: 6 }, // already 6
      { type: 'AGE', age: 2 },
      { type: 'AGE', age: 101 },
      { type: 'AGE', age: 7.5 },
      { type: 'AGE', age: '18' },
    ]) {
      const res = await post(alice, `/children/${childId}/letters`, { ...base, unlock }).expect(422);
      expect(res.body.error.code).toBe('INVALID_UNLOCK');
    }
    // Shape errors are ordinary validation errors
    await post(alice, `/children/${childId}/letters`, { ...base, unlock: { type: 'SOMEDAY' } }).expect(400);
    await post(alice, `/children/${childId}/letters`, { ...base, unlock: { type: 'DATE', date: nextYear, extra: 1 } }).expect(400);
    // And on PATCH
    const res = await patch(alice, `/letters/${openId}`, { unlock: { type: 'AGE', age: 3 } }).expect(422);
    expect(res.body.error.code).toBe('INVALID_UNLOCK');
    expect(await prisma.letter.count({ where: { title: 'Nope' } })).toBe(0);
  });

  it('validates title, content, writtenAt and category', async () => {
    await post(alice, `/children/${childId}/letters`, { title: '   ', content: 'x' }).expect(400);
    await post(alice, `/children/${childId}/letters`, { title: 'x', content: '   ' }).expect(400);
    await post(alice, `/children/${childId}/letters`, { content: 'x' }).expect(400);
    await post(alice, `/children/${childId}/letters`, { title: 'x'.repeat(141), content: 'x' }).expect(400);
    await post(alice, `/children/${childId}/letters`, { title: 'x', content: 'x'.repeat(50_001) }).expect(400);
    await post(alice, `/children/${childId}/letters`, { title: 'x', content: 'x', writtenAt: addDaysIso(today, 5) }).expect(400);
    await post(alice, `/children/${childId}/letters`, { title: 'x', content: 'x', writtenAt: '2026-13-01' }).expect(400);
    await post(alice, `/children/${childId}/letters`, { title: 'x', content: 'x', category: 'c'.repeat(41) }).expect(400);
    await patch(alice, `/letters/${openId}`, { title: null }).expect(400);
    const blankCategory = await patch(alice, `/letters/${openId}`, { category: '   ' }).expect(200);
    expect(blankCategory.body.category).toBeNull();
  });

  it("another user gets 404 for the list, get, patch and delete — never 403", async () => {
    let res = await get(bob, `/children/${childId}/letters`).expect(404);
    expect(res.body.error.code).toBe('CHILD_NOT_FOUND');
    await post(bob, `/children/${childId}/letters`, { title: 'x', content: 'x' }).expect(404);
    res = await get(bob, `/letters/${sealedId}`).expect(404);
    expect(res.body.error.code).toBe('LETTER_NOT_FOUND');
    await patch(bob, `/letters/${sealedId}`, { title: 'Mine now' }).expect(404);
    await request(http).delete(`${API}/letters/${sealedId}`).set(auth(bob)).expect(404);
    await get(alice, `/letters/00000000-0000-4000-8000-000000000000`).expect(404);
    expect((await prisma.letter.findUniqueOrThrow({ where: { id: sealedId } })).title).toBe('Open this next year');
  });

  let photoId: string;
  let withPhotoId: string;

  it('attaches real uploaded media; rejects another child’s or another user’s asset', async () => {
    photoId = (await uploadFile(app, alice, childId, await makeJpeg(120, 90))).assetId;
    await waitForReady(app, alice, photoId);
    const res = await post(alice, `/children/${childId}/letters`, {
      title: 'With a photo',
      content: 'Look at you!',
      attachmentIds: [photoId],
      unlock: { type: 'DATE', date: nextYear },
    }).expect(201);
    withPhotoId = res.body.id;
    expect(res.body.attachmentCount).toBe(1);
    expect(res.body.attachments).toHaveLength(1);
    expect(res.body.attachments[0]).toMatchObject({ id: photoId, kind: 'PHOTO' });
    expect(res.body.attachments[0].url).toMatch(/^https?:\/\//);
    const signed = await fetch(res.body.attachments[0].url);
    expect(signed.status).toBe(200);
    expect((await list(alice)).find((l) => l.id === withPhotoId)!.attachmentCount).toBe(1);

    const otherChildAsset = (await uploadFile(app, alice, otherChildId, await makeJpeg(40, 40))).assetId;
    let bad = await post(alice, `/children/${childId}/letters`, { title: 'x', content: 'x', attachmentIds: [otherChildAsset] }).expect(422);
    expect(bad.body.error.code).toBe('INVALID_ATTACHMENT');

    const bobsChild = await createChild(app, bob);
    const bobsAsset = (await uploadFile(app, bob, bobsChild, await makeJpeg(40, 40))).assetId;
    bad = await patch(alice, `/letters/${openId}`, { attachmentIds: [bobsAsset] }).expect(422);
    expect(bad.body.error.code).toBe('INVALID_ATTACHMENT');
    await post(alice, `/children/${childId}/letters`, { title: 'x', content: 'x', attachmentIds: [photoId, photoId] }).expect(400);
    await post(alice, `/children/${childId}/letters`, {
      title: 'x',
      content: 'x',
      attachmentIds: Array.from({ length: 11 }, () => '00000000-0000-4000-8000-000000000000'),
    }).expect(400);
  });

  it('editing the unlock back to NONE opens the letter (sealedAt cleared); changing only the date keeps sealedAt', async () => {
    const before = await prisma.letter.findUniqueOrThrow({ where: { id: sealedId } });
    const moved = await patch(alice, `/letters/${sealedId}`, { unlock: { type: 'AGE', age: 30 } }).expect(200);
    expect(moved.body.unlock.opensOn).toBe('2050-03-10');
    const after = await prisma.letter.findUniqueOrThrow({ where: { id: sealedId } });
    expect(after.sealedAt!.toISOString()).toBe(before.sealedAt!.toISOString());

    const opened = await patch(alice, `/letters/${sealedId}`, { unlock: { type: 'NONE' }, title: 'Open now' }).expect(200);
    expect(opened.body).toMatchObject({ sealed: false, title: 'Open now', unlock: { type: 'NONE', opensOn: null } });
    const row = await prisma.letter.findUniqueOrThrow({ where: { id: sealedId } });
    expect(row).toMatchObject({ unlockType: 'NONE', unlockAge: null, unlockDate: null, sealedAt: null });
    const summary = (await list(alice)).find((l) => l.id === sealedId)!;
    expect(summary).toMatchObject({ sealed: false, excerpt: 'A secret for future you.' });
  });

  it('PATCH attachmentIds replaces the ordered list', async () => {
    const second = (await uploadFile(app, alice, childId, await makeJpeg(60, 60))).assetId;
    const res = await patch(alice, `/letters/${withPhotoId}`, { attachmentIds: [second, photoId] }).expect(200);
    expect(res.body.attachments.map((a: { id: string }) => a.id)).toEqual([second, photoId]);
    const cleared = await patch(alice, `/letters/${withPhotoId}`, { attachmentIds: [photoId] }).expect(200);
    expect(cleared.body.attachments.map((a: { id: string }) => a.id)).toEqual([photoId]);
  });

  it('cleanup keeps letter-attached media (and media of soft-deleted letters), purges media removed from a letter', async () => {
    const detached = (await prisma.mediaAsset.findMany({
      where: { childId, letterAttachments: { none: {} }, attachments: { none: {} } },
    }));
    expect(detached.length).toBeGreaterThan(0); // the "second" photo, removed above
    const photo = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: photoId } });
    expect(await prisma.memoryAttachment.count({ where: { mediaAssetId: photoId } })).toBe(0); // letter-only

    await app.get(MediaProcessor).cleanup(new Date(Date.now() + 25 * 60 * 60 * 1000));
    expect(await prisma.mediaAsset.findUnique({ where: { id: photoId } })).not.toBeNull();
    expect(await storage.head(photo.storageKey)).not.toBeNull();
    for (const d of detached) expect(await prisma.mediaAsset.findUnique({ where: { id: d.id } })).toBeNull();

    // Still readable through the letter afterwards
    const res = await get(alice, `/letters/${withPhotoId}`).expect(200);
    expect(res.body.attachments[0].id).toBe(photoId);
  });

  it('delete is a soft delete: 404 afterwards, media asset row kept', async () => {
    await request(http).delete(`${API}/letters/${withPhotoId}`).set(auth(alice)).expect(204);
    await get(alice, `/letters/${withPhotoId}`).expect(404);
    await patch(alice, `/letters/${withPhotoId}`, { title: 'x' }).expect(404);
    await request(http).delete(`${API}/letters/${withPhotoId}`).set(auth(alice)).expect(404);
    expect((await list(alice)).some((l) => l.id === withPhotoId)).toBe(false);
    const row = await prisma.letter.findUniqueOrThrow({ where: { id: withPhotoId } });
    expect(row.deletedAt).not.toBeNull();
    expect(await prisma.mediaAsset.findUnique({ where: { id: photoId } })).not.toBeNull();

    await app.get(MediaProcessor).cleanup(new Date(Date.now() + 25 * 60 * 60 * 1000));
    expect(await prisma.mediaAsset.findUnique({ where: { id: photoId } })).not.toBeNull();
  });

  it('account purge succeeds for an account with (sealed, attached) letters', async () => {
    const u = await registerUser(app, { name: 'Fay' });
    const child = await createChild(app, u, { dateOfBirth: '2022-05-05' });
    const { assetId } = await uploadFile(app, u, child, await makeJpeg(50, 50));
    await waitForReady(app, u, assetId);
    const letter = await post(u, `/children/${child}/letters`, {
      title: 'Sealed',
      content: 'For later.',
      attachmentIds: [assetId],
      unlock: { type: 'AGE', age: 16 },
    }).expect(201);
    await post(u, `/children/${child}/letters`, { title: 'Open', content: 'For now.' }).expect(201);
    const asset = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: assetId } });

    await request(http).delete(`${API}/users/me`).set(auth(u)).send({ password: u.password }).expect(204);
    expect((await prisma.letter.findUniqueOrThrow({ where: { id: letter.body.id } })).deletedAt).not.toBeNull();

    await expect(app.get(AccountPurgeProcessor).purge(u.id)).resolves.toBe('purged');
    expect(await prisma.user.findUnique({ where: { id: u.id } })).toBeNull();
    expect(await prisma.childProfile.findUnique({ where: { id: child } })).toBeNull();
    expect(await prisma.letter.count({ where: { childId: child } })).toBe(0);
    expect(await prisma.letterAttachment.count({ where: { mediaAssetId: assetId } })).toBe(0);
    expect(await prisma.mediaAsset.findUnique({ where: { id: assetId } })).toBeNull();
    expect(await storage.head(asset.storageKey)).toBeNull();
  });
});

function dateCol(d: Date | null): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}
