import { DEFAULT_MAX_UPLOAD_BYTES } from '@little-moments/shared';
import { extensionOf, formatBytes, formatDuration, kindForMime, resolveMimeType, validateMediaFile } from '@/utils/media';

describe('resolveMimeType', () => {
  it('trusts an allowed picker mime type', () => {
    expect(resolveMimeType({ mimeType: 'image/heic', fileName: 'IMG_1.HEIC' })).toBe('image/heic');
  });
  it('normalises aliases', () => {
    expect(resolveMimeType({ mimeType: 'image/jpg' })).toBe('image/jpeg');
    expect(resolveMimeType({ mimeType: 'audio/mp4a-latm' })).toBe('audio/mp4');
  });
  it('falls back to the file extension', () => {
    expect(resolveMimeType({ mimeType: null, uri: 'file:///x/recording-1.m4a' })).toBe('audio/mp4');
    expect(resolveMimeType({ mimeType: 'application/octet-stream', fileName: 'clip.MOV' })).toBe('video/quicktime');
  });
  it('returns the raw value when nothing better is known', () => {
    expect(resolveMimeType({ mimeType: 'image/gif', fileName: 'a.gif' })).toBe('image/gif');
    expect(resolveMimeType({})).toBeNull();
  });
});

describe('validateMediaFile', () => {
  it('accepts allowed types within limits', () => {
    expect(validateMediaFile({ mimeType: 'video/mp4', sizeBytes: 5_000_000 })).toEqual({
      ok: true,
      kind: 'VIDEO',
      mimeType: 'video/mp4',
      sizeBytes: 5_000_000,
    });
  });
  it('rejects unsupported types with a friendly message', () => {
    const r = validateMediaFile({ mimeType: 'image/gif', sizeBytes: 10 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/isn’t supported/);
  });
  it('rejects files over the limit and names the limit', () => {
    const r = validateMediaFile({ mimeType: 'image/jpeg', sizeBytes: DEFAULT_MAX_UPLOAD_BYTES.PHOTO + 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/up to 50 MB/);
  });
  it('rejects empty/unknown sizes', () => {
    expect(validateMediaFile({ mimeType: 'image/jpeg', sizeBytes: 0 }).ok).toBe(false);
    expect(validateMediaFile({ mimeType: 'image/jpeg', sizeBytes: undefined }).ok).toBe(false);
  });
  it('checks the expected kind', () => {
    expect(validateMediaFile({ mimeType: 'image/png', sizeBytes: 10, expectedKind: 'AUDIO' }).ok).toBe(false);
  });
});

describe('helpers', () => {
  it('kindForMime', () => {
    expect(kindForMime('audio/mpeg')).toBe('AUDIO');
    expect(kindForMime('text/plain')).toBeNull();
  });
  it('extensionOf', () => {
    expect(extensionOf('file:///a/b/c.JPG?x=1')).toBe('jpg');
    expect(extensionOf('noext')).toBeNull();
  });
  it('formatBytes / formatDuration', () => {
    expect(formatBytes(1024 * 1024 * 50)).toBe('50 MB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatDuration(65_000)).toBe('1:05');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
  });
});
