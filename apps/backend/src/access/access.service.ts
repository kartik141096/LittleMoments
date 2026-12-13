import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Errors } from '../common/api-error';
import {
  canAccessLetter,
  canEditMemory,
  canManageLetters,
  canViewMemory,
  ChildAccess,
  ChildPermission,
  hasPermission,
  resolveChildAccess,
} from './access-rules';

/**
 * The single place authorisation is decided (docs/SECURITY.md). Every service goes through it.
 * Resources the caller cannot see produce 404 so their existence is never disclosed; 403 is
 * reserved for resources the caller can see but lacks a specific permission for.
 */
@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  async getChildAccess(userId: string, childId: string): Promise<ChildAccess | null> {
    const child = await this.prisma.childProfile.findUnique({
      where: { id: childId },
      select: {
        id: true,
        ownerId: true,
        deletedAt: true,
        familyMembers: { where: { userId, revokedAt: null }, take: 1 },
      },
    });
    if (!child) return null;
    return resolveChildAccess(userId, child, child.familyMembers[0] ?? null);
  }

  /** Throws 404 when the child is not visible, 403 when visible but the permission is missing. */
  async assertChild(userId: string, childId: string, permission: ChildPermission = 'child:view'): Promise<ChildAccess> {
    const access = await this.getChildAccess(userId, childId);
    if (!access) throw Errors.childNotFound();
    if (!hasPermission(access, permission)) {
      throw Errors.forbidden(
        permission === 'child:manage'
          ? 'Only the person who created this profile can change it.'
          : "You don't have permission to do that for this child.",
      );
    }
    return access;
  }

  /** Prisma filter restricting memories to those the caller may view (used for lists and counts). */
  memoryVisibilityWhere(userId: string, access: ChildAccess): Prisma.MemoryWhereInput {
    if (access.role === 'OWNER') return {};
    const m = access.member!;
    const or: Prisma.MemoryWhereInput[] = [{ authorId: userId }];
    if (m.canViewShared) or.push({ visibility: 'SHARED', shares: { some: { familyMemberId: m.id } } });
    return { OR: or };
  }

  /** Loads a memory the caller may view (404 otherwise) together with the caller's access. */
  async assertMemory(userId: string, memoryId: string): Promise<{ access: ChildAccess; canEdit: boolean; childId: string }> {
    const memory = await this.prisma.memory.findUnique({
      where: { id: memoryId },
      select: { childId: true, authorId: true, visibility: true, deletedAt: true, shares: { select: { familyMemberId: true } } },
    });
    if (!memory || memory.deletedAt) throw Errors.memoryNotFound();
    const access = await this.getChildAccess(userId, memory.childId);
    const visible = canViewMemory(userId, access, {
      authorId: memory.authorId,
      visibility: memory.visibility,
      sharedWithMemberIds: memory.shares.map((s) => s.familyMemberId),
    });
    if (!visible || !access) throw Errors.memoryNotFound();
    return { access, canEdit: canEditMemory(userId, access, memory), childId: memory.childId };
  }

  async assertCanEditMemory(userId: string, memoryId: string) {
    const result = await this.assertMemory(userId, memoryId);
    if (!result.canEdit) throw Errors.forbidden("You can view this memory, but you can't change it.");
    return result;
  }

  /**
   * Letters for a child: today only the owner may list or write them. Everyone else — strangers
   * and (for now) family members alike — gets 404 so letters' existence is never disclosed.
   */
  async assertCanManageLetters(userId: string, childId: string): Promise<ChildAccess> {
    const access = await this.getChildAccess(userId, childId);
    if (!canManageLetters(access)) throw Errors.childNotFound();
    return access!;
  }

  /**
   * Loads a letter the caller may access (404 otherwise). Whether its CONTENTS may be shown is a
   * separate decision made by `isSealedFor` in letters/letter-unlock.ts.
   */
  async assertLetter(userId: string, letterId: string): Promise<{ access: ChildAccess; canEdit: boolean; childId: string }> {
    const letter = await this.prisma.letter.findUnique({
      where: { id: letterId },
      select: { childId: true, authorId: true, deletedAt: true },
    });
    if (!letter || letter.deletedAt) throw Errors.letterNotFound();
    const access = await this.getChildAccess(userId, letter.childId);
    if (!access || !canAccessLetter(userId, access, letter)) throw Errors.letterNotFound();
    // Editing follows access today (owner/author); Phase 6 may separate the two.
    return { access, canEdit: true, childId: letter.childId };
  }

  /**
   * A media asset is visible to the child's owner, its uploader (if still a member), and anyone who
   * can view a (non-deleted) memory it is attached to.
   */
  async assertMedia(userId: string, assetId: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    if (!asset || asset.deletedAt) throw Errors.mediaNotFound();
    const access = await this.getChildAccess(userId, asset.childId);
    if (!access) throw Errors.mediaNotFound();
    if (access.role === 'OWNER' || asset.uploaderId === userId) return { asset, access };
    const visibleMemory = await this.prisma.memoryAttachment.findFirst({
      where: {
        mediaAssetId: asset.id,
        memory: { deletedAt: null, childId: asset.childId, ...this.memoryVisibilityWhere(userId, access) },
      },
      select: { memoryId: true },
    });
    if (!visibleMemory) throw Errors.mediaNotFound();
    return { asset, access };
  }
}
