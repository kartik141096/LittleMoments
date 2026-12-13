import { Injectable } from '@nestjs/common';
import { ChildProfile } from '@prisma/client';
import {
  birthdayAtAge,
  calculateAge,
  isMonthiversary,
  type ChildDto,
  type ChildRole,
  type HomeSuggestion,
  type HomeSummaryDto,
} from '@little-moments/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../access/access.service';
import { MediaUrlService } from '../storage/media-url.service';
import { MediaService } from '../media/media.service';
import { MemoriesService } from '../memories/memories.service';
import { memoryInclude, MemoryWithRelations, toMemorySummary } from '../memories/memory.mapper';
import { addDaysIso, dateToIso, isoToDate, todayIn } from '../common/dates';
import { Errors } from '../common/api-error';
import { CreateChildDto, UpdateChildDto } from './dto/child.dto';
import { selectMemoryOfTheDay } from './memory-of-the-day';

const RECENT_COUNT = 6;

@Injectable()
export class ChildrenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly urls: MediaUrlService,
    private readonly media: MediaService,
    private readonly memories: MemoriesService,
  ) {}

  private async toDto(child: ChildProfile, role: ChildRole): Promise<ChildDto> {
    const avatar = await this.urls.avatarUrls(child.avatarKey);
    return {
      id: child.id,
      name: child.name,
      nickname: child.nickname,
      dateOfBirth: dateToIso(child.dateOfBirth),
      description: child.description,
      avatarUrl: avatar.avatarUrl,
      avatarThumbnailUrl: avatar.avatarThumbnailUrl,
      myRole: role,
      createdAt: child.createdAt.toISOString(),
    };
  }

  /** Owned children plus children shared with the caller through an active membership. */
  async list(userId: string): Promise<ChildDto[]> {
    const [owned, memberships] = await Promise.all([
      this.prisma.childProfile.findMany({ where: { ownerId: userId, deletedAt: null }, orderBy: { createdAt: 'asc' } }),
      this.prisma.familyMember.findMany({
        where: { userId, revokedAt: null, child: { deletedAt: null } },
        include: { child: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return Promise.all([
      ...owned.map((c) => this.toDto(c, 'OWNER')),
      ...memberships.map((m) => this.toDto(m.child, m.role)),
    ]);
  }

  async create(userId: string, dto: CreateChildDto): Promise<ChildDto> {
    this.assertDateOfBirth(dto.dateOfBirth);
    const avatarKey = dto.avatarAssetId ? await this.media.resolveAvatarKey(userId, dto.avatarAssetId) : null;
    const child = await this.prisma.childProfile.create({
      data: {
        ownerId: userId,
        name: dto.name,
        dateOfBirth: isoToDate(dto.dateOfBirth),
        nickname: dto.nickname ?? null,
        description: dto.description ?? null,
        avatarKey,
      },
    });
    return this.toDto(child, 'OWNER');
  }

  async get(userId: string, childId: string): Promise<ChildDto> {
    const access = await this.access.assertChild(userId, childId, 'child:view');
    const child = await this.prisma.childProfile.findUniqueOrThrow({ where: { id: childId } });
    return this.toDto(child, access.role);
  }

  async update(userId: string, childId: string, dto: UpdateChildDto): Promise<ChildDto> {
    await this.access.assertChild(userId, childId, 'child:manage');
    if (dto.dateOfBirth) this.assertDateOfBirth(dto.dateOfBirth);
    let avatarKey: string | null | undefined;
    if (dto.avatarAssetId === null) avatarKey = null;
    else if (dto.avatarAssetId) avatarKey = await this.media.resolveAvatarKey(userId, dto.avatarAssetId);
    const child = await this.prisma.childProfile.update({
      where: { id: childId },
      data: {
        name: dto.name,
        dateOfBirth: dto.dateOfBirth ? isoToDate(dto.dateOfBirth) : undefined,
        nickname: dto.nickname,
        description: dto.description,
        avatarKey,
      },
    });
    if (dto.dateOfBirth) await this.syncAgeLetterDates(childId, dto.dateOfBirth);
    return this.toDto(child, 'OWNER');
  }

  /**
   * AGE-sealed letters open on a birthday. Reads always resolve it from the current DOB; this only
   * keeps the indexed `unlockDate` column in step after a DOB correction.
   */
  private async syncAgeLetterDates(childId: string, dateOfBirth: string): Promise<void> {
    const letters = await this.prisma.letter.findMany({
      where: { childId, unlockType: 'AGE', unlockAge: { not: null } },
      select: { id: true, unlockAge: true },
    });
    for (const l of letters) {
      const opensOn = birthdayAtAge(dateOfBirth, l.unlockAge!);
      if (opensOn) await this.prisma.letter.update({ where: { id: l.id }, data: { unlockDate: isoToDate(opensOn) } });
    }
  }

  /** Soft delete: the profile and everything under it disappear but remain recoverable. */
  async remove(userId: string, childId: string): Promise<void> {
    await this.access.assertChild(userId, childId, 'child:manage');
    await this.prisma.childProfile.update({ where: { id: childId }, data: { deletedAt: new Date() } });
  }

  private assertDateOfBirth(iso: string): void {
    // Expecting parents may start a journal before the birth (up to ~10 months ahead).
    const latest = addDaysIso(new Date().toISOString().slice(0, 10), 300);
    if (iso > latest || iso < '1900-01-01') throw Errors.validation('dateOfBirth', 'Please choose a valid date of birth.');
  }

  async home(userId: string, childId: string): Promise<HomeSummaryDto> {
    const access = await this.access.assertChild(userId, childId, 'child:view');
    const [childRow, prefs] = await Promise.all([
      this.prisma.childProfile.findUniqueOrThrow({ where: { id: childId } }),
      this.prisma.userPreference.findUnique({ where: { userId }, select: { timezone: true } }),
    ]);
    const today = todayIn(prefs?.timezone ?? 'UTC');
    const month = today.slice(0, 7);
    const monthStart = isoToDate(`${month}-01`);
    const nextMonthStart = isoToDate(addMonthStart(month));
    const visible = this.memories.visibleWhere(userId, access);
    const assetVisible = { deletedAt: null, status: { notIn: ['PENDING', 'REJECTED'] as ('PENDING' | 'REJECTED')[] } };

    const [child, recentRows, totalMemories, monthMemories, monthKinds, milestones, candidates, lastWeek] = await Promise.all([
      this.toDto(childRow, access.role),
      this.prisma.memory.findMany({
        where: visible,
        include: memoryInclude,
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take: RECENT_COUNT,
      }) as Promise<MemoryWithRelations[]>,
      this.prisma.memory.count({ where: visible }),
      this.prisma.memory.count({ where: { AND: [visible, { occurredAt: { gte: monthStart, lt: nextMonthStart } }] } }),
      this.prisma.mediaAsset.groupBy({
        by: ['kind'],
        where: {
          ...assetVisible,
          attachments: { some: { memory: { AND: [visible, { occurredAt: { gte: monthStart, lt: nextMonthStart } }] } } },
        },
        _count: { _all: true },
      }),
      this.prisma.milestone.count({
        where: { childId, deletedAt: null, achievedAt: { gte: monthStart, lt: nextMonthStart } },
      }),
      this.prisma.memory.findMany({
        where: { AND: [visible, { occurredAt: { lt: isoToDate(today) } }] },
        select: { id: true, occurredAt: true },
      }),
      this.prisma.memory.count({
        where: {
          AND: [
            visible,
            { OR: [{ occurredAt: { gte: isoToDate(addDaysIso(today, -7)) } }, { createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } }] },
          ],
        },
      }),
    ]);

    const pick = selectMemoryOfTheDay(
      candidates.map((c) => ({ id: c.id, occurredAt: dateToIso(c.occurredAt) })),
      today,
      childId,
    );
    let memoryOfTheDay: HomeSummaryDto['memoryOfTheDay'] = null;
    if (pick) {
      const m = (await this.prisma.memory.findUnique({ where: { id: pick.id }, include: memoryInclude })) as MemoryWithRelations | null;
      if (m) memoryOfTheDay = { memory: await toMemorySummary(m, this.urls), label: pick.label };
    }

    const kindCount = (k: string) => monthKinds.find((r) => r.kind === k)?._count._all ?? 0;
    return {
      child,
      memoryOfTheDay,
      recentMemories: await Promise.all(recentRows.map((m) => toMemorySummary(m, this.urls))),
      monthStats: {
        month,
        memories: monthMemories,
        photos: kindCount('PHOTO'),
        videos: kindCount('VIDEO'),
        audio: kindCount('AUDIO'),
        milestones,
      },
      totalMemories,
      suggestions: buildSuggestions({
        name: childRow.nickname || childRow.name,
        dateOfBirth: dateToIso(childRow.dateOfBirth),
        today,
        totalMemories,
        memoriesThisWeek: lastWeek,
      }),
    };
  }
}

function addMonthStart(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
}

/** Gentle, never guilt-inducing prompts. At most two. */
export function buildSuggestions(input: {
  name: string;
  dateOfBirth: string;
  today: string;
  totalMemories: number;
  memoriesThisWeek: number;
}): HomeSuggestion[] {
  const out: HomeSuggestion[] = [];
  const age = calculateAge(input.dateOfBirth, input.today);
  if (age && isMonthiversary(input.dateOfBirth, input.today)) {
    const totalMonths = age.years * 12 + age.months;
    if (age.months === 0 && age.years >= 1) {
      out.push({
        id: 'birthday',
        message: `Happy birthday, ${input.name}! ${age.years} ${age.years === 1 ? 'year' : 'years'} old today — a lovely day for a memory.`,
      });
    } else if (totalMonths < 36) {
      out.push({
        id: 'monthiversary',
        message: `${input.name} is ${totalMonths} ${totalMonths === 1 ? 'month' : 'months'} old today — a lovely day for a memory.`,
      });
    }
  }
  if (input.totalMemories === 0) {
    out.push({ id: 'first-memory', message: 'Start with something small — a photo, a sound, or a few words about today.' });
  } else if (input.memoriesThisWeek === 0) {
    out.push({ id: 'add-this-week', message: 'Add a little moment from this week.' });
  }
  return out.slice(0, 2);
}
