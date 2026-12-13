// Pure decision logic for refresh-token rotation with reuse detection (unit-tested).

export interface RefreshSessionState {
  revokedAt: Date | null;
  rotatedAt: Date | null;
  expiresAt: Date;
  userActive: boolean;
}

export type RefreshDecision =
  | { action: 'rotate' }
  /** A token that was already exchanged is being presented again: assume theft, revoke the family. */
  | { action: 'revoke-family'; reason: 'reuse' }
  | { action: 'reject'; reason: 'unknown' | 'revoked' | 'expired' | 'inactive-user' };

export function decideRefresh(session: RefreshSessionState | null, now: Date): RefreshDecision {
  if (!session) return { action: 'reject', reason: 'unknown' };
  if (session.revokedAt) return { action: 'reject', reason: 'revoked' };
  if (session.rotatedAt) return { action: 'revoke-family', reason: 'reuse' };
  if (session.expiresAt.getTime() <= now.getTime()) return { action: 'reject', reason: 'expired' };
  if (!session.userActive) return { action: 'reject', reason: 'inactive-user' };
  return { action: 'rotate' };
}

/** A session row authorises access tokens while it is neither revoked nor expired (rotation alone is fine). */
export function sessionAllowsAccess(
  session: { revokedAt: Date | null; expiresAt: Date; userId: string } | null,
  tokenUserId: string,
  userActive: boolean,
  now: Date,
): boolean {
  return !!session && !session.revokedAt && session.userId === tokenUserId && userActive && session.expiresAt > now;
}
