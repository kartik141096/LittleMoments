import { Injectable } from '@nestjs/common';
import { todayIsoDate, type LetterDto, type LetterSummaryDto } from '@little-moments/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../access/access.service';
import { ChildAccess } from '../access/access-rules';
import { MediaUrlService } from '../storage/media-url.service';
import { MediaService } from '../media/media.service';
import { Errors } from '../common/api-error';
import { addDaysIso, dateToIso, isoToDate } from '../common/dates';
import { CreateLetterDto, UpdateLetterDto } from './dto/letter.dto';
import { letterInclude, letterSummaryInclude, LetterSummaryRow, LetterWithRelations, toLetterDto, toLetterSummary } from './letter.mapper';
import { nextSealedAt, resolveUnlock, StoredUnlock } from './letter-unlock';

/** Letters are few per child; the list is unpaginated but capped. */
export const LETTER_LIST_CAP = 500;

/**
 * Letters to the child (Phase 5). Never log letter content: only ids appear in logs/errors.
 * "Today" is the server's calendar date (`todayIsoDate()`, server timezone).
 */
@Injectable()
export class LettersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly urls: MediaUrlService,
    private readonly media: MediaService,
  ) {}

  async list(userId: string, childId: string): Promise<LetterSummaryDto[]> {
    const access = await this.access.assertCanManageLetters(userId, childId);
    const rows = (await this.prisma.letter.findMany({
      where: { childId, deletedAt: null },
      include: letterSummaryInclude,
      orderBy: [{ writtenAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      take: LETTER_LIST_CAP,
    })) as LetterSummaryRow[];
    const today = todayIsoDate();
    return rows.map((l) => toLetterSummary(l, { userId, access }, today));
  }

  async get(userId: string, letterId: string): Promise<LetterDto> {
    const { access, canEdit } = await this.access.assertLetter(userId, letterId);
    return this.load(userId, access, letterId, canEdit);
  }

  async create(userId: string, childId: string, dto: CreateLetterDto): Promise<LetterDto> {
    const access = await this.access.assertCanManageLetters(userId, childId);
    const today = todayIsoDate();
    const writtenAt = dto.writtenAt ?? today;
    this.assertWrittenAt(writtenAt, today);
    const child = await this.prisma.childProfile.findUniqueOrThrow({ where: { id: childId }, select: { dateOfBirth: true } });
    const unlock = resolveUnlock(dto.unlock ?? { type: 'NONE' }, dateToIso(child.dateOfBirth), today);
    const attachmentIds = dto.attachmentIds ?? [];
    await this.media.assertAttachable(userId, childId, attachmentIds);

    const letter = await this.prisma.letter.create({
      data: {
        childId,
        authorId: userId,
        title: dto.title,
        content: dto.content,
        category: dto.category ?? null,
        writtenAt: isoToDate(writtenAt),
        ...this.unlockColumns(unlock),
        sealedAt: nextSealedAt(null, unlock.unlockType, new Date()),
        attachments: { create: attachmentIds.map((mediaAssetId, position) => ({ mediaAssetId, position })) },
      },
      select: { id: true },
    });
    return this.load(userId, access, letter.id, true);
  }

  async update(userId: string, letterId: string, dto: UpdateLetterDto): Promise<LetterDto> {
    const { access, canEdit, childId } = await this.access.assertLetter(userId, letterId);
    if (!canEdit) throw Errors.forbidden("You can read this letter, but you can't change it.");
    const current = await this.prisma.letter.findUniqueOrThrow({
      where: { id: letterId },
      select: {
        unlockType: true,
        sealedAt: true,
        attachments: { select: { mediaAssetId: true } },
        child: { select: { dateOfBirth: true } },
      },
    });
    const today = todayIsoDate();
    if (dto.writtenAt) this.assertWrittenAt(dto.writtenAt, today);
    const unlock = dto.unlock ? resolveUnlock(dto.unlock, dateToIso(current.child.dateOfBirth), today) : null;

    const currentIds = current.attachments.map((a) => a.mediaAssetId);
    const finalIds = dto.attachmentIds ?? currentIds;
    const added = finalIds.filter((id) => !currentIds.includes(id));
    const removed = currentIds.filter((id) => !finalIds.includes(id));
    await this.media.assertAttachable(userId, childId, added);

    await this.prisma.$transaction(async (tx) => {
      if (dto.attachmentIds) {
        await tx.letterAttachment.deleteMany({ where: { letterId } });
        await tx.letterAttachment.createMany({
          data: finalIds.map((mediaAssetId, position) => ({ letterId, mediaAssetId, position })),
        });
        // Detached files get a fresh 24h grace period before the cleanup job considers them.
        if (removed.length) await tx.mediaAsset.updateMany({ where: { id: { in: removed } }, data: { updatedAt: new Date() } });
      }
      await tx.letter.update({
        where: { id: letterId },
        data: {
          title: dto.title,
          content: dto.content,
          category: dto.category !== undefined ? dto.category : undefined,
          writtenAt: dto.writtenAt ? isoToDate(dto.writtenAt) : undefined,
          ...(unlock
            ? { ...this.unlockColumns(unlock), sealedAt: nextSealedAt(current, unlock.unlockType, new Date()) }
            : {}),
          updatedAt: new Date(), // attachment-only edits still count as an edit
        },
      });
    });
    return this.load(userId, access, letterId, canEdit);
  }

  /** Soft delete. Attachment links and media assets are kept (recoverable); nothing is purged here. */
  async remove(userId: string, letterId: string): Promise<void> {
    const { canEdit } = await this.access.assertLetter(userId, letterId);
    if (!canEdit) throw Errors.forbidden("You can read this letter, but you can't delete it.");
    await this.prisma.letter.update({ where: { id: letterId }, data: { deletedAt: new Date() } });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private async load(userId: string, access: ChildAccess, letterId: string, canEdit: boolean): Promise<LetterDto> {
    const l = (await this.prisma.letter.findUniqueOrThrow({ where: { id: letterId }, include: letterInclude })) as LetterWithRelations;
    return toLetterDto(l, this.urls, { userId, access }, todayIsoDate(), canEdit);
  }

  private unlockColumns(u: StoredUnlock) {
    return { unlockType: u.unlockType, unlockAge: u.unlockAge, unlockDate: u.unlockDate ? isoToDate(u.unlockDate) : null };
  }

  /** Same rule as memories: "tomorrow" absorbs time-zone differences; anything later is a mistake. */
  private assertWrittenAt(iso: string, today: string): void {
    if (iso > addDaysIso(today, 1)) throw Errors.validation('writtenAt', "A letter's date can't be in the future.");
    if (iso < '1900-01-01') throw Errors.validation('writtenAt', 'Please choose a valid date.');
  }
}
