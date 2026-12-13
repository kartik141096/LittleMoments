import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { API, auth, createApp, createChild, makeJpeg, registerUser, TestUser, uploadFile } from './helpers';

const isoDaysAgo = (days: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};
const todayUtc = () => new Date().toISOString().slice(0, 10);

describe('Children, memories, timeline, tags and home (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let alice: TestUser;
  let bob: TestUser;
  let childId: string;

  beforeAll(async () => {
    app = await createApp();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    alice = await registerUser(app, { name: 'Alice' });
    bob = await registerUser(app, { name: 'Bob' });
  });
  afterAll(() => app.close());

  const post = (u: TestUser, path: string, body: object) => request(http).post(`${API}${path}`).set(auth(u)).send(body);

  it('creates, lists, reads and updates child profiles', async () => {
    const created = await post(alice, '/children', { name: '  Millie Tan ', dateOfBirth: '2026-04-01', nickname: 'Mils' }).expect(201);
    childId = created.body.id;
    expect(created.body).toMatchObject({
      name: 'Millie Tan',
      nickname: 'Mils',
      dateOfBirth: '2026-04-01',
      description: null,
      avatarUrl: null,
      avatarThumbnailUrl: null,
      myRole: 'OWNER',
    });
    const list = await request(http).get(`${API}/children`).set(auth(alice)).expect(200);
    expect(list.body.map((c: { id: string }) => c.id)).toEqual([childId]);
    const patched = await request(http).patch(`${API}/children/${childId}`).set(auth(alice)).send({ description: 'Our little sunshine', nickname: null }).expect(200);
    expect(patched.body).toMatchObject({ description: 'Our little sunshine', nickname: null });
    await post(alice, '/children', { name: 'X', dateOfBirth: '2026-02-30' }).expect(400);
    expect((await request(http).get(`${API}/children`).set(auth(bob)).expect(200)).body).toEqual([]);
  });

  it('sets a child avatar via the media upload flow', async () => {
    const { assetId } = await uploadFile(app, alice, childId, await makeJpeg(100, 100));
    const res = await request(http).patch(`${API}/children/${childId}`).set(auth(alice)).send({ avatarAssetId: assetId }).expect(200);
    expect(res.body.avatarUrl).toEqual(expect.any(String));
    const cleared = await request(http).patch(`${API}/children/${childId}`).set(auth(alice)).send({ avatarAssetId: null }).expect(200);
    expect(cleared.body.avatarUrl).toBeNull();
  });

  it('new accounts can create content immediately', async () => {
    const fresh = await registerUser(app);
    const child = await createChild(app, fresh);
    const memory = await post(fresh, `/children/${child}/memories`, { title: 'Hello', occurredAt: '2026-11-01' }).expect(201);
    expect(memory.body.title).toBe('Hello');
  });

  let textMemoryId: string;
  let mediaMemoryId: string;
  let photoId: string;

  it('saves a text-only memory and a media-only memory; rejects an empty one', async () => {
    const text = await post(alice, `/children/${childId}/memories`, {
      title: 'First giggle',
      story: 'She laughed at the cat for a full minute.',
      occurredAt: isoDaysAgo(3),
      tags: ['Firsts', '  #funny  moments', 'firsts'],
      location: { name: 'Home', latitude: 1.3521, longitude: 103.8198 },
    }).expect(201);
    textMemoryId = text.body.id;
    expect(text.body).toMatchObject({
      childId,
      title: 'First giggle',
      story: 'She laughed at the cat for a full minute.',
      visibility: 'PRIVATE',
      cover: null,
      attachments: [],
      counts: { photo: 0, video: 0, audio: 0 },
      location: { name: 'Home', latitude: 1.3521, longitude: 103.8198 },
      author: { id: alice.id, name: 'Alice' },
      canEdit: true,
    });
    expect(text.body.tags.map((t: { slug: string }) => t.slug).sort()).toEqual(['firsts', 'funny-moments']);

    photoId = (await uploadFile(app, alice, childId, await makeJpeg(300, 200))).assetId;
    const media = await post(alice, `/children/${childId}/memories`, { occurredAt: isoDaysAgo(1), attachmentIds: [photoId] }).expect(201);
    mediaMemoryId = media.body.id;
    expect(media.body.title).toBeNull();
    expect(media.body.story).toBeNull();
    expect(media.body.attachments.map((a: { id: string }) => a.id)).toEqual([photoId]);
    expect(media.body.cover.id).toBe(photoId);
    expect(media.body.counts).toEqual({ photo: 1, video: 0, audio: 0 });

    const empty = await post(alice, `/children/${childId}/memories`, { occurredAt: isoDaysAgo(1) }).expect(422);
    expect(empty.body.error).toEqual({
      code: 'MEMORY_EMPTY',
      message: 'Add a title, a few words, or a photo, video or recording to save this memory.',
    });
    expect((await post(alice, `/children/${childId}/memories`, { title: '   ', story: '', occurredAt: isoDaysAgo(1) }).expect(422)).body.error.code).toBe('MEMORY_EMPTY');
    expect((await post(alice, `/children/${childId}/memories`, { title: 'x', occurredAt: '2999-01-01' }).expect(400)).body.error.code).toBe('VALIDATION_FAILED');
    expect((await post(alice, `/children/${childId}/memories`, { title: 'x' }).expect(400)).body.error.details[0].field).toBe('occurredAt');
  });

  it('rejects pending or foreign attachments', async () => {
    const pending = await post(alice, '/media/uploads', { childId, kind: 'PHOTO', mimeType: 'image/jpeg', sizeBytes: 100 }).expect(201);
    const res = await post(alice, `/children/${childId}/memories`, { occurredAt: isoDaysAgo(1), attachmentIds: [pending.body.asset.id] }).expect(422);
    expect(res.body.error.code).toBe('INVALID_ATTACHMENT');
  });

  it('updates a memory, its attachments, cover and tags', async () => {
    const second = (await uploadFile(app, alice, childId, await makeJpeg(200, 300))).assetId;
    const added = await post(alice, `/memories/${mediaMemoryId}/attachments`, { assetIds: [second] }).expect(200);
    expect(added.body.attachments.map((a: { id: string }) => a.id)).toEqual([photoId, second]);

    const patched = await request(http)
      .patch(`${API}/memories/${mediaMemoryId}`)
      .set(auth(alice))
      .send({ title: 'Park picnic', coverAssetId: second, tags: ['Family'] })
      .expect(200);
    expect(patched.body.cover.id).toBe(second);
    expect(patched.body.tags.map((t: { name: string }) => t.name)).toEqual(['Family']);

    const removed = await request(http).delete(`${API}/memories/${mediaMemoryId}/attachments/${second}`).set(auth(alice)).expect(200);
    expect(removed.body.attachments.map((a: { id: string }) => a.id)).toEqual([photoId]);
    expect(removed.body.cover.id).toBe(photoId); // falls back to the first photo

    // Clearing the title of a memory with only a photo is still valid; removing the last thing is not
    await request(http).patch(`${API}/memories/${mediaMemoryId}`).set(auth(alice)).send({ title: null }).expect(200);
    const last = await request(http).delete(`${API}/memories/${mediaMemoryId}/attachments/${photoId}`).set(auth(alice)).expect(422);
    expect(last.body.error.code).toBe('MEMORY_EMPTY');
    const emptied = await request(http).patch(`${API}/memories/${mediaMemoryId}`).set(auth(alice)).send({ attachmentIds: [] }).expect(422);
    expect(emptied.body.error.code).toBe('MEMORY_EMPTY');
  });

  it('timeline: keyset pagination ordered by occurredAt desc, id desc, with filters', async () => {
    const kid = await createChild(app, alice, { name: 'Timeline Kid' });
    const photo = (await uploadFile(app, alice, kid, await makeJpeg(60, 60))).assetId;
    const dates = ['2026-01-05', '2026-03-10', '2026-03-10', '2026-03-10', '2026-06-01', '2026-06-01', '2026-11-30'];
    const ids: { id: string; occurredAt: string }[] = [];
    for (const [i, occurredAt] of dates.entries()) {
      const body: Record<string, unknown> = { title: `Memory ${i}`, occurredAt, tags: i % 2 ? ['Funny'] : [] };
      if (i === 4) body.attachmentIds = [photo];
      ids.push({ id: (await post(alice, `/children/${kid}/memories`, body).expect(201)).body.id, occurredAt });
    }
    const expected = [...ids].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id)).map((m) => m.id);

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res: request.Response = await request(http)
        .get(`${API}/children/${kid}/memories?limit=3${cursor ? `&cursor=${cursor}` : ''}`)
        .set(auth(alice))
        .expect(200);
      seen.push(...res.body.items.map((m: { id: string }) => m.id));
      cursor = res.body.nextCursor;
      pages++;
    } while (cursor);
    expect(pages).toBe(3);
    expect(seen).toEqual(expected);

    const q = async (qs: string) =>
      (await request(http).get(`${API}/children/${kid}/memories?${qs}`).set(auth(alice)).expect(200)).body.items as { id: string; occurredAt: string; excerpt: string | null }[];
    expect((await q('type=photo')).map((m) => m.id)).toEqual([ids[4].id]);
    expect(await q('type=video')).toEqual([]);
    expect((await q('type=text')).length).toBe(6);
    expect((await q('tag=funny')).length).toBe(3);
    expect((await q('tag=FUNNY')).length).toBe(3);
    expect((await q('from=2026-03-10&to=2026-06-01')).map((m) => m.occurredAt)).toEqual(['2026-06-01', '2026-06-01', '2026-03-10', '2026-03-10', '2026-03-10']);
    await request(http).get(`${API}/children/${kid}/memories?cursor=not-a-cursor!`).set(auth(alice)).expect(400);
    await request(http).get(`${API}/children/${kid}/memories?type=gif`).set(auth(alice)).expect(400);

    const months = await request(http).get(`${API}/children/${kid}/memories/months`).set(auth(alice)).expect(200);
    expect(months.body).toEqual([
      { month: '2026-11', count: 1 },
      { month: '2026-06', count: 2 },
      { month: '2026-03', count: 3 },
      { month: '2026-01', count: 1 },
    ]);

    const tags = await request(http).get(`${API}/children/${kid}/tags`).set(auth(alice)).expect(200);
    expect(tags.body.suggested).toContain('Firsts');
    expect(tags.body.custom).toEqual([]); // "Funny" is a suggested tag
    await post(alice, `/children/${kid}/memories`, { title: 'Swimming', occurredAt: '2026-07-01', tags: ['Swim class'] }).expect(201);
    const tags2 = await request(http).get(`${API}/children/${kid}/tags`).set(auth(alice)).expect(200);
    expect(tags2.body.custom).toEqual([{ id: expect.any(String), name: 'Swim class', slug: 'swim-class' }]);
  });

  it('home summary: memory of the day, recent memories, month stats and gentle suggestions', async () => {
    const kid = await createChild(app, alice, { name: 'Home Kid', dateOfBirth: '2024-01-15' });
    const empty = await request(http).get(`${API}/children/${kid}/home`).set(auth(alice)).expect(200);
    expect(empty.body).toMatchObject({ memoryOfTheDay: null, recentMemories: [], totalMemories: 0 });
    expect(empty.body.suggestions.map((s: { id: string }) => s.id)).toContain('first-memory');

    const t = todayUtc();
    const yearAgo = `${Number(t.slice(0, 4)) - 1}${t.slice(4)}`;
    const old = await post(alice, `/children/${kid}/memories`, { title: 'A year ago', occurredAt: yearAgo }).expect(201);
    const photo = (await uploadFile(app, alice, kid, await makeJpeg(60, 60))).assetId;
    await post(alice, `/children/${kid}/memories`, { title: 'Today', occurredAt: t, attachmentIds: [photo] }).expect(201);

    const home = await request(http).get(`${API}/children/${kid}/home`).set(auth(alice)).expect(200);
    expect(home.body.child).toMatchObject({ id: kid, name: 'Home Kid', myRole: 'OWNER' });
    expect(home.body.memoryOfTheDay).toEqual({ memory: expect.objectContaining({ id: old.body.id }), label: 'On this day, 1 year ago' });
    expect(home.body.recentMemories.map((m: { title: string }) => m.title)).toEqual(['Today', 'A year ago']);
    expect(home.body.totalMemories).toBe(2);
    expect(home.body.monthStats).toEqual({ month: t.slice(0, 7), memories: 1, photos: 1, videos: 0, audio: 0, milestones: 0 });
    expect(home.body.suggestions.map((s: { id: string }) => s.id)).not.toContain('add-this-week');
  });

  it("another user gets 404 for everything belonging to someone else's child", async () => {
    const paths = [
      `/children/${childId}`,
      `/children/${childId}/home`,
      `/children/${childId}/memories`,
      `/children/${childId}/memories/months`,
      `/children/${childId}/media`,
      `/children/${childId}/tags`,
      `/memories/${textMemoryId}`,
      `/media/${photoId}`,
    ];
    for (const p of paths) {
      const res = await request(http).get(`${API}${p}`).set(auth(bob)).expect(404);
      expect(res.body.error.code).toMatch(/_NOT_FOUND$/);
    }
    await request(http).patch(`${API}/children/${childId}`).set(auth(bob)).send({ name: 'Hacked' }).expect(404);
    await request(http).delete(`${API}/children/${childId}`).set(auth(bob)).expect(404);
    await request(http).patch(`${API}/memories/${textMemoryId}`).set(auth(bob)).send({ title: 'Hacked' }).expect(404);
    await request(http).delete(`${API}/memories/${textMemoryId}`).set(auth(bob)).expect(404);
    await post(bob, `/memories/${textMemoryId}/attachments`, { assetIds: [photoId] }).expect(404);
    await request(http).delete(`${API}/memories/${textMemoryId}/attachments/${photoId}`).set(auth(bob)).expect(404);
    await post(bob, `/children/${childId}/memories`, { title: 'Sneaky', occurredAt: '2026-11-01' }).expect(404);
    // Nothing changed
    const mine = await request(http).get(`${API}/memories/${textMemoryId}`).set(auth(alice)).expect(200);
    expect(mine.body.title).toBe('First giggle');
  });

  it('deleting a memory hides it but keeps its media asset rows', async () => {
    await request(http).delete(`${API}/memories/${mediaMemoryId}`).set(auth(alice)).expect(204);
    await request(http).get(`${API}/memories/${mediaMemoryId}`).set(auth(alice)).expect(404);
    const list = await request(http).get(`${API}/children/${childId}/memories`).set(auth(alice)).expect(200);
    expect(list.body.items.map((m: { id: string }) => m.id)).not.toContain(mediaMemoryId);

    const asset = await prisma.mediaAsset.findUnique({ where: { id: photoId } });
    expect(asset).not.toBeNull();
    expect(asset!.deletedAt).toBeNull();
    expect(await prisma.memoryAttachment.count({ where: { memoryId: mediaMemoryId } })).toBe(1);
    await request(http).get(`${API}/media/${photoId}`).set(auth(alice)).expect(200);
  });

  it('deleting a child hides the profile and its memories', async () => {
    const kid = await createChild(app, alice, { name: 'Temp' });
    const m = await post(alice, `/children/${kid}/memories`, { title: 'Bye', occurredAt: '2026-11-01' }).expect(201);
    await request(http).delete(`${API}/children/${kid}`).set(auth(alice)).expect(204);
    await request(http).get(`${API}/children/${kid}`).set(auth(alice)).expect(404);
    await request(http).get(`${API}/memories/${m.body.id}`).set(auth(alice)).expect(404);
    expect(await prisma.childProfile.findUnique({ where: { id: kid } })).not.toBeNull();
  });
});
