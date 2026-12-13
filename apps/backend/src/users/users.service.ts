import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { UserPreference } from '@prisma/client';
import { ErrorCodes, type StorageUsageDto, type UserDto, type UserPreferencesDto } from '@little-moments/shared';
import { PrismaService } from '../prisma/prisma.service';
import { MediaUrlService } from '../storage/media-url.service';
import { MediaService } from '../media/media.service';
import { SessionsService } from '../auth/sessions.service';
import { hashPassword, verifyPassword } from '../auth/password';
import { APP_CONFIG, AppConfig } from '../config/env';
import { ApiError, Errors } from '../common/api-error';
import { isValidTimeZone } from '../common/dates';
import { ACCOUNT_QUEUE, AccountJobs, AccountPurgeJob } from '../queue/queues';
import { toUserDto } from './user.mapper';
import { ChangePasswordDto, UpdateMeDto, UpdatePreferencesDto } from './dto/users.dto';

const wrongPassword = () =>
  new ApiError(HttpStatus.UNAUTHORIZED, ErrorCodes.INVALID_CREDENTIALS, "That password isn't quite right.");

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly urls: MediaUrlService,
    private readonly media: MediaService,
    private readonly sessions: SessionsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @InjectQueue(ACCOUNT_QUEUE) private readonly accountQueue: Queue,
  ) {}

  async me(userId: string): Promise<UserDto> {
    return toUserDto(await this.prisma.user.findUniqueOrThrow({ where: { id: userId } }), this.urls);
  }

  async updateMe(userId: string, dto: UpdateMeDto): Promise<UserDto> {
    let avatarKey: string | null | undefined;
    if (dto.avatarAssetId === null) avatarKey = null;
    else if (dto.avatarAssetId) avatarKey = await this.media.resolveAvatarKey(userId, dto.avatarAssetId);
    const user = await this.prisma.user.update({ where: { id: userId }, data: { name: dto.name, avatarKey } });
    return toUserDto(user, this.urls);
  }

  async changePassword(userId: string, currentFamilyId: string, dto: ChangePasswordDto): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(dto.currentPassword, user.passwordHash))) throw wrongPassword();
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(dto.newPassword) } });
    await this.sessions.revokeAllForUser(userId, currentFamilyId);
  }

  private prefsDto(p: UserPreference): UserPreferencesDto {
    return {
      pushEnabled: p.pushEnabled,
      reminderFrequency: (['off', 'weekly', 'monthly'].includes(p.reminderFrequency) ? p.reminderFrequency : 'monthly') as UserPreferencesDto['reminderFrequency'],
      quietHoursStart: p.quietHoursStart,
      quietHoursEnd: p.quietHoursEnd,
      timezone: p.timezone,
      aiEnabled: p.aiEnabled,
    };
  }

  async preferences(userId: string): Promise<UserPreferencesDto> {
    const p = await this.prisma.userPreference.upsert({ where: { userId }, create: { userId }, update: {} });
    return this.prefsDto(p);
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto): Promise<UserPreferencesDto> {
    if (dto.timezone !== undefined && !isValidTimeZone(dto.timezone)) {
      throw Errors.validation('timezone', "We don't recognise that time zone.");
    }
    const existing = await this.prisma.userPreference.findUnique({ where: { userId } });
    const aiConsentAt = dto.aiEnabled === true && !existing?.aiEnabled ? new Date() : undefined;
    const data = { ...dto, ...(aiConsentAt ? { aiConsentAt } : {}) };
    const p = await this.prisma.userPreference.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    return this.prefsDto(p);
  }

  async storage(userId: string): Promise<StorageUsageDto> {
    const usage = await this.prisma.mediaAsset.aggregate({
      where: { uploaderId: userId, deletedAt: null, status: { in: ['UPLOADED', 'PROCESSING', 'READY', 'FAILED'] } },
      _sum: { sizeBytes: true },
    });
    return { usedBytes: Number(usage._sum.sizeBytes ?? 0n) };
  }

  /**
   * Password-confirmed. Revokes every session, marks the account PENDING_DELETION, soft-deletes
   * everything the user owns, and schedules a permanent purge after the recovery window.
   */
  async deleteAccount(userId: string, password: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(password, user.passwordHash))) throw wrongPassword();
    const now = new Date();
    const ownedChildIds = (
      await this.prisma.childProfile.findMany({ where: { ownerId: userId }, select: { id: true } })
    ).map((c) => c.id);

    await this.prisma.$transaction([
      this.prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
      this.prisma.user.update({ where: { id: userId }, data: { status: 'PENDING_DELETION', deletedAt: now } }),
      this.prisma.childProfile.updateMany({ where: { id: { in: ownedChildIds }, deletedAt: null }, data: { deletedAt: now } }),
      this.prisma.memory.updateMany({
        where: { OR: [{ childId: { in: ownedChildIds } }, { authorId: userId }], deletedAt: null },
        data: { deletedAt: now },
      }),
      this.prisma.letter.updateMany({
        where: { OR: [{ childId: { in: ownedChildIds } }, { authorId: userId }], deletedAt: null },
        data: { deletedAt: now },
      }),
      this.prisma.mediaAsset.updateMany({
        where: { OR: [{ childId: { in: ownedChildIds } }, { uploaderId: userId }], deletedAt: null },
        data: { deletedAt: now },
      }),
      this.prisma.familyMember.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
    ]);

    const job: AccountPurgeJob = { userId };
    await this.accountQueue.add(AccountJobs.PURGE, job, {
      jobId: `purge-${userId}`,
      delay: Math.round(this.config.ACCOUNT_PURGE_DELAY_DAYS * 86_400_000),
      attempts: 5,
      backoff: { type: 'exponential', delay: 60_000 },
      removeOnComplete: true,
    });
    this.logger.log({ userId }, 'Account scheduled for deletion');
  }
}
