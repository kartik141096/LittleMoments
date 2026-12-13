import { canAccessLetter, canEditMemory, canManageLetters, canViewMemory, hasPermission, MemberFlags, resolveChildAccess } from './access-rules';

const OWNER = 'owner-1';
const MEMBER = 'member-1';
const STRANGER = 'stranger-1';
const child = { id: 'child-1', ownerId: OWNER, deletedAt: null };
const flags = (overrides: Partial<MemberFlags> = {}): MemberFlags => ({
  id: 'fm-1',
  role: 'VIEWER',
  canViewShared: true,
  canUpload: false,
  canEditOwn: false,
  canViewAlbums: false,
  revokedAt: null,
  ...overrides,
});

describe('resolveChildAccess', () => {
  it('gives the owner OWNER', () => {
    expect(resolveChildAccess(OWNER, child, null)?.role).toBe('OWNER');
  });
  it('gives active members their role', () => {
    expect(resolveChildAccess(MEMBER, child, flags({ role: 'CONTRIBUTOR' }))?.role).toBe('CONTRIBUTOR');
  });
  it('denies strangers, revoked members and deleted children', () => {
    expect(resolveChildAccess(STRANGER, child, null)).toBeNull();
    expect(resolveChildAccess(MEMBER, child, flags({ revokedAt: new Date() }))).toBeNull();
    expect(resolveChildAccess(OWNER, { ...child, deletedAt: new Date() }, null)).toBeNull();
    expect(resolveChildAccess(OWNER, null, null)).toBeNull();
  });
});

describe('hasPermission', () => {
  const owner = resolveChildAccess(OWNER, child, null)!;
  it('owner has every permission', () => {
    for (const p of ['child:view', 'child:manage', 'memory:view-shared', 'memory:create', 'memory:edit-own'] as const) {
      expect(hasPermission(owner, p)).toBe(true);
    }
  });
  it('members follow their flags and can never manage the child', () => {
    const viewer = resolveChildAccess(MEMBER, child, flags())!;
    expect(hasPermission(viewer, 'child:view')).toBe(true);
    expect(hasPermission(viewer, 'memory:view-shared')).toBe(true);
    expect(hasPermission(viewer, 'memory:create')).toBe(false);
    expect(hasPermission(viewer, 'memory:edit-own')).toBe(false);
    expect(hasPermission(viewer, 'child:manage')).toBe(false);
    const contributor = resolveChildAccess(MEMBER, child, flags({ role: 'CONTRIBUTOR', canUpload: true, canEditOwn: true, canViewShared: false }))!;
    expect(hasPermission(contributor, 'memory:create')).toBe(true);
    expect(hasPermission(contributor, 'memory:edit-own')).toBe(true);
    expect(hasPermission(contributor, 'memory:view-shared')).toBe(false);
  });
});

describe('canViewMemory / canEditMemory', () => {
  const owner = resolveChildAccess(OWNER, child, null);
  const viewer = resolveChildAccess(MEMBER, child, flags());
  const privateByOwner = { authorId: OWNER, visibility: 'PRIVATE' as const, sharedWithMemberIds: ['fm-1'] };
  const sharedWithViewer = { authorId: OWNER, visibility: 'SHARED' as const, sharedWithMemberIds: ['fm-1'] };
  const sharedWithOthers = { authorId: OWNER, visibility: 'SHARED' as const, sharedWithMemberIds: ['fm-2'] };

  it('owner sees everything', () => {
    expect(canViewMemory(OWNER, owner, privateByOwner)).toBe(true);
    expect(canViewMemory(OWNER, owner, { ...privateByOwner, authorId: MEMBER })).toBe(true);
  });

  it('private memories are never visible to family members, even if a share row exists', () => {
    expect(canViewMemory(MEMBER, viewer, privateByOwner)).toBe(false);
  });

  it('shared memories are visible only to members they are shared with, who can view shared', () => {
    expect(canViewMemory(MEMBER, viewer, sharedWithViewer)).toBe(true);
    expect(canViewMemory(MEMBER, viewer, sharedWithOthers)).toBe(false);
    const noShared = resolveChildAccess(MEMBER, child, flags({ canViewShared: false }));
    expect(canViewMemory(MEMBER, noShared, sharedWithViewer)).toBe(false);
  });

  it('active authors see their own memories; strangers see nothing', () => {
    expect(canViewMemory(MEMBER, viewer, { ...privateByOwner, authorId: MEMBER })).toBe(true);
    expect(canViewMemory(STRANGER, null, sharedWithViewer)).toBe(false);
  });

  it('only the owner, or an author allowed to edit their own, can edit', () => {
    expect(canEditMemory(OWNER, owner, { authorId: MEMBER })).toBe(true);
    expect(canEditMemory(MEMBER, viewer, { authorId: MEMBER })).toBe(false);
    const editor = resolveChildAccess(MEMBER, child, flags({ role: 'CONTRIBUTOR', canEditOwn: true }));
    expect(canEditMemory(MEMBER, editor, { authorId: MEMBER })).toBe(true);
    expect(canEditMemory(MEMBER, editor, { authorId: OWNER })).toBe(false);
    expect(canEditMemory(STRANGER, null, { authorId: STRANGER })).toBe(false);
  });
});

describe('letters (owner-only for now)', () => {
  const ownerAccess = resolveChildAccess(OWNER, child, null);
  const memberAccess = resolveChildAccess(MEMBER, child, flags({ role: 'CONTRIBUTOR', canUpload: true, canEditOwn: true }));
  it('only the owner manages letters', () => {
    expect(canManageLetters(ownerAccess)).toBe(true);
    expect(canManageLetters(memberAccess)).toBe(false);
    expect(canManageLetters(null)).toBe(false);
  });
  it("the owner sees every letter; a member only their own; strangers none", () => {
    expect(canAccessLetter(OWNER, ownerAccess, { authorId: MEMBER })).toBe(true);
    expect(canAccessLetter(MEMBER, memberAccess, { authorId: OWNER })).toBe(false);
    expect(canAccessLetter(MEMBER, memberAccess, { authorId: MEMBER })).toBe(true);
    expect(canAccessLetter(STRANGER, null, { authorId: STRANGER })).toBe(false);
  });
});
