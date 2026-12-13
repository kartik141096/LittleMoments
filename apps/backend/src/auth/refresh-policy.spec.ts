import { decideRefresh, sessionAllowsAccess } from './refresh-policy';

const now = new Date('2026-12-01T10:00:00Z');
const future = new Date('2026-12-30T10:00:00Z');
const past = new Date('2026-11-01T10:00:00Z');
const live = { revokedAt: null, rotatedAt: null, expiresAt: future, userActive: true };

describe('refresh token rotation policy', () => {
  it('rotates a live, unused token', () => {
    expect(decideRefresh(live, now)).toEqual({ action: 'rotate' });
  });

  it('rejects unknown tokens', () => {
    expect(decideRefresh(null, now)).toEqual({ action: 'reject', reason: 'unknown' });
  });

  it('treats a token that was already rotated as reuse and revokes the family', () => {
    expect(decideRefresh({ ...live, rotatedAt: past }, now)).toEqual({ action: 'revoke-family', reason: 'reuse' });
  });

  it('rejects revoked tokens without further action (even if also rotated)', () => {
    expect(decideRefresh({ ...live, revokedAt: past }, now)).toEqual({ action: 'reject', reason: 'revoked' });
    expect(decideRefresh({ ...live, revokedAt: past, rotatedAt: past }, now)).toEqual({ action: 'reject', reason: 'revoked' });
  });

  it('rejects expired tokens and inactive users', () => {
    expect(decideRefresh({ ...live, expiresAt: past }, now)).toEqual({ action: 'reject', reason: 'expired' });
    expect(decideRefresh({ ...live, expiresAt: now }, now)).toEqual({ action: 'reject', reason: 'expired' });
    expect(decideRefresh({ ...live, userActive: false }, now)).toEqual({ action: 'reject', reason: 'inactive-user' });
  });
});

describe('access-token session check', () => {
  const session = { revokedAt: null, expiresAt: future, userId: 'u1' };
  it('allows live sessions of the same user', () => {
    expect(sessionAllowsAccess(session, 'u1', true, now)).toBe(true);
  });
  it('denies revoked, expired, mismatched or inactive', () => {
    expect(sessionAllowsAccess(null, 'u1', true, now)).toBe(false);
    expect(sessionAllowsAccess({ ...session, revokedAt: past }, 'u1', true, now)).toBe(false);
    expect(sessionAllowsAccess({ ...session, expiresAt: past }, 'u1', true, now)).toBe(false);
    expect(sessionAllowsAccess(session, 'u2', true, now)).toBe(false);
    expect(sessionAllowsAccess(session, 'u1', false, now)).toBe(false);
  });
});
