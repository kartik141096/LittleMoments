import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  DEFAULT_PAGE_SIZE,
  ErrorCodes,
  MAX_PAGE_SIZE,
  MEMORY_MAX_ATTACHMENTS,
  MEMORY_MAX_TAGS,
  tagDisplayName,
  tagSlug,
  type MemoryDto,
  type MemorySummaryDto,
  type MonthCountDto,
  type Paginated,
} from '@little-moments/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../access/access.service';
import { ChildAccess } from '../access/access-rules';
import { MediaUrlService } from '../storage/media-url.service';
import { MediaService } from '../media/media.service';
import { ApiError, Errors } from '../common/api-error';
import { clampLimit, decodeDateIdCursor, encodeDateIdCursor } from '../common/cursor';
import { addDaysIso, dateToIso, isoToDate } from '../common/dates';
import { AddAttachmentsDto, CreateMemoryDto, MemoryListQueryDto, UpdateMemoryDto } from './dto/memory.dto';
import { memoryInclude, MemoryWithRelations, toMemoryDto, toMemorySummary } from './memory.mapper';

const memoryEmpty = () =>
  new ApiError(
    HttpStatus.UNPROCESSABLE_ENTITY,
    ErrorCodes.MEMORY_EMPTY,
    'Add a title, a few words, or a photo, video or recording to save this memory.',
  );

const invalidAttachment = Errors.invalidAttachment;

@Injectable()
export class MemoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly urls: MediaUrlService,
    private readonly media: MediaService,
  ) {}

  // ── Reading ────────────────────────────────────────────────────────────────

  /** Base filter for memories of a child the caller may view. */
  visibleWhere(userId: string, access: ChildAccess): Prisma.MemoryWhereInput {
    return { childId: access.childId, deletedAt: null, ...this.access.memoryVisibilityWhere(userId, access) };
  }

  async list(userId: string, childId: string, q: MemoryListQueryDto): Promise<Paginated<MemorySummaryDto>> {
    const access = await this.access.assertChild(userId, childId, 'child:view');
    const limit = clampLimit(q.limit, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
    const and: Prisma.MemoryWhereInput[] = [this.visibleWhere(userId, access)];

    if (q.type === 'text') and.push({ attachments: { none: {} } });
    else if (q.type) {
      const kind = q.type.toUpperCase() as 'PHOTO' | 'VIDEO' | 'AUDIO';
      and.push({ attachments: { some: { mediaAsset: { kind, deletedAt: null, status: { notIn: ['PENDING', 'REJECTED'] } } } } });
    }
    if (q.tag) {
      const slug = tagSlug(q.tag);
      if (!slug) return { items: [], nextCursor: null };
      and.push({ tags: { some: { tag: { slug } } } });
    }
    if (q.from) and.push({ occurredAt: { gte: isoToDate(q.from) } });
    if (q.to) and.push({ occurredAt: { lte: isoToDate(q.to) } });
    if (q.cursor) {
      const c = decodeDateIdCursor(q.cursor);
      const day = isoToDate(c.occurredAt);
      and.push({ OR: [{ occurredAt: { lt: day } }, { occurredAt: day, id: { lt: c.id } }] });
    }

    const rows = (await this.prisma.memory.findMany({
      where: { AND: and },
      include: memoryInclude,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })) as MemoryWithRelations[];
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: await Promise.all(page.map((m) => toMemorySummary(m, this.urls))),
      nextCursor: rows.length > limit && last ? encodeDateIdCursor({ occurredAt: dateToIso(last.occurredAt), id: last.id }) : null,
    };
  }

  async months(userId: string, childId: string): Promise<MonthCountDto[]> {
    const access = await this.access.assertChild(userId, childId, 'child:view');
    const days = await this.prisma.memory.groupBy({
      by: ['occurredAt'],
      where: this.visibleWhere(userId, access),
      _count: { _all: true },
    });
    const months = new Map<string, number>();
    for (const d of days) {
      const key = dateToIso(d.occurredAt).slice(0, 7);
      months.set(key, (months.get(key) ?? 0) + d._count._all);
    }
    return [...months.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, count]) => ({ month, count }));
  }

  async get(userId: string, memoryId: string): Promise<MemoryDto> {
    const { canEdit } = await this.access.assertMemory(userId, memoryId);
    return this.load(memoryId, canEdit);
  }

  private async load(memoryId: string, canEdit: boolean): Promise<MemoryDto> {
    const m = (await this.prisma.memory.findUniqueOrThrow({ where: { id: memoryId }, include: memoryInclude })) as MemoryWithRelations;
    return toMemoryDto(m, this.urls, canEdit);
  }

  // ── Writing ────────────────────────────────────────────────────────────────

  async create(userId: string, childId: string, dto: CreateMemoryDto): Promise<MemoryDto> {
    await this.access.assertChild(userId, childId, 'memory:create');
    const attachmentIds = dto.attachmentIds ?? [];
    if (!dto.title && !dto.story && attachmentIds.length === 0) throw memoryEmpty();
    this.assertNotFuture(dto.occurredAt);
    await this.assertUsableAssets(userId, childId, attachmentIds);

    const memory = await this.prisma.$transaction(async (tx) => {
      const tagIds = await this.resolveTags(tx, childId, dto.tags ?? []);
      return tx.memory.create({
        data: {
          childId,
          authorId: userId,
          title: dto.title ?? null,
          story: dto.story ?? null,
          occurredAt: isoToDate(dto.occurredAt),
          visibility: dto.visibility ?? 'PRIVATE',
          locationName: dto.location?.name ?? null,
          latitude: dto.location?.latitude ?? null,
          longitude: dto.location?.longitude ?? null,
          attachments: { create: attachmentIds.map((mediaAssetId, position) => ({ mediaAssetId, position })) },
          tags: { create: tagIds.map((tagId) => ({ tagId })) },
        },
      });
    });
    return this.load(memory.id, true);
  }

  async update(userId: string, memoryId: string, dto: UpdateMemoryDto): Promise<MemoryDto> {
    const { childId, canEdit } = await this.access.assertCanEditMemory(userId, memoryId);
    const current = (await this.prisma.memory.findUniqueOrThrow({ where: { id: memoryId }, include: memoryInclude })) as MemoryWithRelations;
    if (dto.occurredAt) this.assertNotFuture(dto.occurredAt);

    const currentIds = current.attachments.map((a) => a.mediaAsset.id);
    const finalIds = dto.attachmentIds ?? currentIds;
    const added = finalIds.filter((id) => !currentIds.includes(id));
    const removed = currentIds.filter((id) => !finalIds.includes(id));
    await this.assertUsableAssets(userId, childId, added);

    const title = dto.title !== undefined ? dto.title : current.title;
    const story = dto.story !== undefined ? dto.story : current.story;
    if (!title && !story && finalIds.length === 0) throw memoryEmpty();

    let coverAssetId = dto.coverAssetId !== undefined ? dto.coverAssetId : current.coverAssetId;
    if (dto.coverAssetId) {
      const candidate = await this.prisma.mediaAsset.findFirst({
        where: { id: dto.coverAssetId, kind: { in: ['PHOTO', 'VIDEO'] }, deletedAt: null },
        select: { id: true },
      });
      if (!candidate || !finalIds.includes(candidate.id)) {
        throw invalidAttachment('The cover needs to be one of the photos or videos in this memory.');
      }
    }
    if (coverAssetId && !finalIds.includes(coverAssetId)) coverAssetId = null;

    await this.prisma.$transaction(async (tx) => {
      if (dto.attachmentIds) {
        await tx.memoryAttachment.deleteMany({ where: { memoryId } });
        await tx.memoryAttachment.createMany({
          data: finalIds.map((mediaAssetId, position) => ({ memoryId, mediaAssetId, position })),
        });
        // Detached files get a fresh 24h grace period before the cleanup job considers them.
        if (removed.length) await tx.mediaAsset.updateMany({ where: { id: { in: removed } }, data: { updatedAt: new Date() } });
      }
      if (dto.tags) {
        const tagIds = await this.resolveTags(tx, childId, dto.tags);
        await tx.memoryTag.deleteMany({ where: { memoryId } });
        await tx.memoryTag.createMany({ data: tagIds.map((tagId) => ({ memoryId, tagId })) });
      }
      await tx.memory.update({
        where: { id: memoryId },
        data: {
          title,
          story,
          coverAssetId,
          occurredAt: dto.occurredAt ? isoToDate(dto.occurredAt) : undefined,
          visibility: dto.visibility,
          ...(dto.location !== undefined
            ? {
                locationName: dto.location?.name ?? null,
                latitude: dto.location?.latitude ?? null,
                longitude: dto.location?.longitude ?? null,
              }
            : {}),
        },
      });
    });
    return this.load(memoryId, canEdit);
  }

  /** Soft delete. Attachment rows and media assets are kept (recoverable); nothing is purged here. */
  async remove(userId: string, memoryId: string): Promise<void> {
    await this.access.assertCanEditMemory(userId, memoryId);
    await this.prisma.memory.update({ where: { id: memoryId }, data: { deletedAt: new Date() } });
  }

  async addAttachments(userId: string, memoryId: string, dto: AddAttachmentsDto): Promise<MemoryDto> {
    const { childId, canEdit } = await this.access.assertCanEditMemory(userId, memoryId);
    const existing = await this.prisma.memoryAttachment.findMany({
      where: { memoryId },
      select: { mediaAssetId: true, position: true },
    });
    const newIds = dto.assetIds.filter((id) => !existing.some((e) => e.mediaAssetId === id));
    if (existing.length + newIds.length > MEMORY_MAX_ATTACHMENTS) {
      throw Errors.validation('assetIds', `A memory can hold up to ${MEMORY_MAX_ATTACHMENTS} files.`);
    }
    await this.assertUsableAssets(userId, childId, newIds);
    const start = existing.reduce((max, e) => Math.max(max, e.position + 1), 0);
    await this.prisma.$transaction([
      this.prisma.memoryAttachment.createMany({
        data: newIds.map((mediaAssetId, i) => ({ memoryId, mediaAssetId, position: start + i })),
      }),
      this.prisma.memory.update({ where: { id: memoryId }, data: { updatedAt: new Date() } }),
    ]);
    return this.load(memoryId, canEdit);
  }

  async removeAttachment(userId: string, memoryId: string, assetId: string): Promise<MemoryDto> {
    const { canEdit } = await this.access.assertCanEditMemory(userId, memoryId);
    const memory = await this.prisma.memory.findUniqueOrThrow({
      where: { id: memoryId },
      select: { title: true, story: true, coverAssetId: true, attachments: { select: { mediaAssetId: true } } },
    });
    if (!memory.attachments.some((a) => a.mediaAssetId === assetId)) throw Errors.mediaNotFound();
    if (!memory.title && !memory.story && memory.attachments.length === 1) {
      throw new ApiError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.MEMORY_EMPTY,
        'This is the only thing in this memory. Add a title or a few words first, or delete the memory instead.',
      );
    }
    await this.prisma.$transaction([
      this.prisma.memoryAttachment.delete({ where: { memoryId_mediaAssetId: { memoryId, mediaAssetId: assetId } } }),
      this.prisma.memory.update({
        where: { id: memoryId },
        data: { coverAssetId: memory.coverAssetId === assetId ? null : undefined, updatedAt: new Date() },
      }),
      this.prisma.mediaAsset.update({ where: { id: assetId }, data: { updatedAt: new Date() } }),
    ]);
    return this.load(memoryId, canEdit);
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /** New attachments must be the caller's own verified uploads for this child (shared rule). */
  private assertUsableAssets(userId: string, childId: string, ids: string[]): Promise<void> {
    return this.media.assertAttachable(userId, childId, ids);
  }

  /** Allows "tomorrow" to absorb time-zone differences; anything later is a mistake. */
  private assertNotFuture(iso: string): void {
    const tomorrow = addDaysIso(new Date().toISOString().slice(0, 10), 1);
    if (iso > tomorrow) throw Errors.validation('occurredAt', "A memory's date can't be in the future.");
    if (iso < '1900-01-01') throw Errors.validation('occurredAt', 'Please choose a valid date.');
  }

  private async resolveTags(tx: Prisma.TransactionClient, childId: string, raw: string[]): Promise<string[]> {
    const bySlug = new Map<string, string>();
    for (const r of raw) {
      const slug = tagSlug(r);
      const name = tagDisplayName(r);
      if (slug && name && !bySlug.has(slug)) bySlug.set(slug, name);
    }
    if (bySlug.size > MEMORY_MAX_TAGS) throw Errors.validation('tags', `You can add up to ${MEMORY_MAX_TAGS} tags.`);
    const ids: string[] = [];
    for (const [slug, name] of bySlug) {
      const tag = await tx.tag.upsert({
        where: { childId_slug: { childId, slug } },
        create: { childId, slug, name },
        update: {},
        select: { id: true },
      });
      ids.push(tag.id);
    }
    return ids;
  }
}
