import { ApiError } from './api-error';
import { clampLimit, decodeDateIdCursor, encodeDateIdCursor } from './cursor';

describe('opaque keyset cursor', () => {
  const c = { occurredAt: '2026-11-30', id: '6f1c2a8e-4b6d-4c1e-9a7f-0b2d3e4f5a6b' };

  it('round-trips and is URL-safe', () => {
    const encoded = encodeDateIdCursor(c);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeDateIdCursor(encoded)).toEqual(c);
  });

  it('drops unexpected fields', () => {
    const encoded = Buffer.from(JSON.stringify({ ...c, extra: 'x' })).toString('base64url');
    expect(decodeDateIdCursor(encoded)).toEqual({ ...c, extra: 'x' });
    expect(Object.keys(decodeDateIdCursor(encodeDateIdCursor(c)))).toEqual(['occurredAt', 'id']);
  });

  it.each([
    ['garbage', 'not a cursor!!'],
    ['bad json', Buffer.from('{oops').toString('base64url')],
    ['bad date', Buffer.from(JSON.stringify({ ...c, occurredAt: '2026-02-30' })).toString('base64url')],
    ['bad id', Buffer.from(JSON.stringify({ ...c, id: "1' OR 1=1" })).toString('base64url')],
    ['array', Buffer.from('[]').toString('base64url')],
  ])('rejects %s with a validation error', (_label, cursor) => {
    try {
      decodeDateIdCursor(cursor);
      throw new Error('expected failure');
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).code).toBe('VALIDATION_FAILED');
    }
  });

  it('clamps page sizes', () => {
    expect(clampLimit(undefined, 20, 50)).toBe(20);
    expect(clampLimit(0, 20, 50)).toBe(20);
    expect(clampLimit(500, 20, 50)).toBe(50);
    expect(clampLimit(7.9, 20, 50)).toBe(7);
  });
});
