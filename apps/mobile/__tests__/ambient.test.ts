import type { MemorySummaryDto, MediaAssetDto } from '@little-moments/shared';
import { pickAmbientPhoto, useAmbientStore } from '@/stores/ambientStore';

const asset = (over: Partial<MediaAssetDto>): MediaAssetDto => ({
  id: 'a1', kind: 'PHOTO', status: 'READY', mimeType: 'image/jpeg', sizeBytes: 1, width: 1, height: 1,
  durationMs: null, url: 'https://s/original', thumbnailUrl: 'https://s/thumb', createdAt: '2026-12-01T00:00:00Z', ...over,
});
const memory = (cover: MediaAssetDto | null, id = 'm'): MemorySummaryDto => ({
  id, childId: 'c', title: null, excerpt: null, occurredAt: '2026-12-01', visibility: 'PRIVATE', cover, tags: [],
  counts: { photo: 0, video: 0, audio: 0 }, createdAt: '2026-12-01T00:00:00Z',
});

describe('ambient backdrop photo', () => {
  it('uses the newest memory with a visual cover, preferring the thumbnail', () => {
    const picked = pickAmbientPhoto([memory(null, 'text'), memory(asset({ id: 'x', kind: 'AUDIO' })), memory(asset({ id: 'p1' }))]);
    expect(picked).toEqual({ uri: 'https://s/thumb', cacheKey: 'ambient-p1' });
  });

  it('returns null when there is nothing visual', () => {
    expect(pickAmbientPhoto([memory(null)])).toBeNull();
    expect(pickAmbientPhoto(undefined)).toBeNull();
  });

  it('is cleared on demand (e.g. sign-out)', () => {
    useAmbientStore.getState().setPhoto({ uri: 'u', cacheKey: 'k' });
    useAmbientStore.getState().setPhoto(null);
    expect(useAmbientStore.getState().photo).toBeNull();
  });
});
