import type { MediaAssetDto } from '@little-moments/shared';
import { createUploadStore, selectGroupItems, type UploadDeps } from '@/stores/uploadStore';
import { ApiError } from '@/api/errors';

const asset = (id: string, status: MediaAssetDto['status'] = 'PENDING'): MediaAssetDto => ({
  id,
  kind: 'PHOTO',
  status,
  mimeType: 'image/jpeg',
  sizeBytes: 1000,
  width: null,
  height: null,
  durationMs: null,
  url: null,
  thumbnailUrl: null,
  createdAt: '2026-12-01T00:00:00Z',
});

const file = { uri: 'file:///photo.jpg', kind: 'PHOTO' as const, mimeType: 'image/jpeg', sizeBytes: 1000 };

const flush = () => new Promise((r) => setTimeout(r, 0));

function makeDeps(overrides: Partial<UploadDeps> = {}) {
  let n = 0;
  const deps: UploadDeps = {
    requestUpload: jest.fn(async () => {
      n += 1;
      return {
        asset: asset(`a${n}`),
        upload: { url: `https://s3.test/a${n}`, method: 'PUT' as const, headers: { 'Content-Type': 'image/jpeg' }, expiresAt: '' },
      };
    }),
    completeUpload: jest.fn(async (id: string) => asset(id, 'UPLOADED')),
    deleteAsset: jest.fn(async () => undefined),
    putFile: jest.fn(async (_uri, _instr, opts) => {
      opts.onProgress(0.25);
      opts.onProgress(0.5);
      opts.onProgress(1);
    }),
    ...overrides,
  };
  return deps;
}

describe('uploadStore', () => {
  it('requests, PUTs with progress and confirms an upload', async () => {
    const progress: number[] = [];
    let resolvePut: () => void = () => undefined;
    const deps = makeDeps({
      putFile: jest.fn(
        (_uri, _instr, opts) =>
          new Promise<void>((resolve) => {
            opts.onProgress(0.4);
            resolvePut = resolve;
          }),
      ),
    });
    const store = createUploadStore(deps);
    store.subscribe((s) => {
      const item = Object.values(s.items)[0];
      if (item) progress.push(item.progress);
    });

    const id = store.getState().add('g1', 'child-1', file);
    await flush();
    expect(store.getState().items[id]).toMatchObject({ status: 'uploading', progress: 0.4, assetId: 'a1' });

    resolvePut();
    await flush();
    await flush();
    const item = store.getState().items[id]!;
    expect(item.status).toBe('uploaded');
    expect(item.progress).toBe(1);
    expect(item.asset?.status).toBe('UPLOADED');
    expect(deps.requestUpload).toHaveBeenCalledWith({
      childId: 'child-1',
      kind: 'PHOTO',
      mimeType: 'image/jpeg',
      sizeBytes: 1000,
      fileName: undefined,
    });
    expect(deps.completeUpload).toHaveBeenCalledWith('a1');
    expect(progress).toContain(0.4);
  });

  it('marks a failed upload with a friendly message and retries it', async () => {
    const putFile = jest
      .fn()
      .mockRejectedValueOnce(new Error('socket closed'))
      .mockResolvedValueOnce(undefined);
    const deps = makeDeps({ putFile });
    const store = createUploadStore(deps);
    const id = store.getState().add('g1', 'child-1', file);
    await flush();
    await flush();
    expect(store.getState().items[id]).toMatchObject({ status: 'failed' });
    expect(store.getState().items[id]!.error).toBeTruthy();

    store.getState().retry(id);
    await flush();
    await flush();
    expect(store.getState().items[id]).toMatchObject({ status: 'uploaded', assetId: 'a2' });
    expect(deps.requestUpload).toHaveBeenCalledTimes(2);
  });

  it('shows a friendly per-file size error', async () => {
    const deps = makeDeps({
      requestUpload: jest.fn(async () => {
        throw new ApiError(413, 'FILE_TOO_LARGE', 'File too large');
      }),
    });
    const store = createUploadStore(deps);
    const id = store.getState().add('g1', 'child-1', file);
    await flush();
    expect(store.getState().items[id]?.status).toBe('failed');
    expect(store.getState().items[id]?.error).toMatch(/file is too large/i);
  });

  it('remove deletes an uploaded but unsaved asset; clearGroup does not', async () => {
    const deps = makeDeps();
    const store = createUploadStore(deps);
    const a = store.getState().add('g1', 'child-1', file);
    const b = store.getState().add('g2', 'child-1', file);
    await flush();
    await flush();
    store.getState().remove(a);
    expect(deps.deleteAsset).toHaveBeenCalledWith(store.getState().items[b] ? 'a1' : expect.any(String));
    expect(store.getState().items[a]).toBeUndefined();

    store.getState().clearGroup('g2');
    expect(store.getState().order).toHaveLength(0);
    expect(deps.deleteAsset).toHaveBeenCalledTimes(1);
  });

  it('groups items per form', () => {
    const deps = makeDeps({ putFile: jest.fn(() => new Promise<void>(() => undefined)) });
    const store = createUploadStore(deps);
    store.getState().add('g1', 'c', file);
    store.getState().add('g2', 'c', file);
    store.getState().add('g1', 'c', file);
    expect(selectGroupItems(store.getState(), 'g1')).toHaveLength(2);
    expect(selectGroupItems(store.getState(), 'g2')).toHaveLength(1);
  });
});
