// Pure authorisation rules from docs/SECURITY.md (unit-tested). AccessService feeds them data.
import type { ChildRole } from '@little-moments/shared';

export type ChildPermission =
  | 'child:view'
  | 'child:manage' // edit/delete profile — owner only
  | 'memory:view-shared'
  | 'memory:create'
  | 'memory:edit-own';

export interface MemberFlags {
  id: string;
  role: 'CONTRIBUTOR' | 'VIEWER';
  canViewShared: boolean;
  canUpload: boolean;
  canEditOwn: boolean;
  canViewAlbums: boolean;
  revokedAt: Date | null;
}

export interface ChildAccess {
  childId: string;
  ownerId: string;
  role: ChildRole;
  /** Present for family members (never for the owner). */
  member: MemberFlags | null;
}

/** Owner → OWNER; active membership → its role; anything else → no access (null). */
export function resolveChildAccess(
  userId: string,
  child: { id: string; ownerId: string; deletedAt: Date | null } | null,
  member: MemberFlags | null,
): ChildAccess | null {
  if (!child || child.deletedAt) return null;
  if (child.ownerId === userId) return { childId: child.id, ownerId: child.ownerId, role: 'OWNER', member: null };
  if (member && !member.revokedAt) return { childId: child.id, ownerId: child.ownerId, role: member.role, member };
  return null;
}

export function hasPermission(access: ChildAccess, permission: ChildPermission): boolean {
  if (access.role === 'OWNER') return true;
  const m = access.member;
  if (!m || m.revokedAt) return false;
  switch (permission) {
    case 'child:view':
      return true;
    case 'child:manage':
      return false;
    case 'memory:view-shared':
      return m.canViewShared;
    case 'memory:create':
      return m.canUpload;
    case 'memory:edit-own':
      return m.canEditOwn;
  }
}

export interface MemoryForAccess {
  authorId: string;
  visibility: 'PRIVATE' | 'SHARED';
  /** Family-member ids this memory is shared with. */
  sharedWithMemberIds: string[];
}

export function canViewMemory(userId: string, access: ChildAccess | null, memory: MemoryForAccess): boolean {
  if (!access) return false;
  if (access.role === 'OWNER') return true;
  const m = access.member;
  if (!m || m.revokedAt) return false;
  if (memory.authorId === userId) return true; // author, still an active member
  return memory.visibility === 'SHARED' && m.canViewShared && memory.sharedWithMemberIds.includes(m.id);
}

export function canEditMemory(userId: string, access: ChildAccess | null, memory: { authorId: string }): boolean {
  if (!access) return false;
  if (access.role === 'OWNER') return true;
  return memory.authorId === userId && hasPermission(access, 'memory:edit-own');
}

// ── Letters (Phase 5) ────────────────────────────────────────────────────────
// For now letters are private to the child's owner (and the letter's author, who today is always
// the owner). Phase 6 family sharing extends these two functions — and must keep the sealed-letter
// rule in letters/letter-unlock.ts#isSealedFor (docs/SECURITY.md).

/** May the caller list letters for the child and write new ones? */
export function canManageLetters(access: ChildAccess | null): boolean {
  return !!access && access.role === 'OWNER';
}

/** May the caller see (and edit/delete) this particular letter? */
export function canAccessLetter(userId: string, access: ChildAccess | null, letter: { authorId: string }): boolean {
  if (!access) return false;
  if (access.role === 'OWNER') return true;
  return letter.authorId === userId && !!access.member && !access.member.revokedAt;
}
