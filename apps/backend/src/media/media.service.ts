import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { MediaAsset, MediaKind, Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import {
  ALLOWED_MIME_TYPES,
  DEFAULT_PAGE_SIZE,
  ErrorCodes,
  MAX_PAGE_SIZE,
  type GalleryItemDto,
  type MediaAssetDto,
  type Paginated,
  type RequestUploadResponse,
  type SignedUrlResponse,
} from '@little-moments/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../access/access.service';
import { APP_CONFIG, AppConfig } from '../config/env';
import { STORAGE_PROVIDER, StorageProvider } from '../storage/storage.provider';
import { MediaUrlService } from '../storage/media-url.service';
import { ApiError, Errors } from '../common/api-error';
import { clampLimit, decodeCursor, encodeCursor, UUID_REGEX } from '../common/cursor';
import { dateToIso } from '../common/dates';
import { MEDIA_QUEUE, MediaJobs, MediaProcessJob } from '../queue/queues';
import { extensionFor, signatureMatches, SIGNATURE_BYTES } from './file-type';
import { GalleryQueryDto, RequestUploadDto } from './dto/media.dto';

export function storageKeyFor(childId: string, assetId: string): string {
  return `children/${childId}/media/${assetId}/original`;
}
export function thumbnailKeyFor(childId: string, assetId: string): string {
  return `children/${childId}/media/${assetId}/thumb.webp`;
}

interface GalleryCursor {
  occurredAt: string;
  memoryId: string;
  position: number;
  assetId: string;
}
const isGalleryCursor = (v: unknown): v is GalleryCursor => {
  const c = v as GalleryCursor;
  return (
    typeof c === 'object' && c !== null &&
    typeof c.occurredAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.occurredAt) &&
    typeof c.memoryId === 'string' && UUID_REGEX.test(c.memoryId) &&
    typeof c.assetId === 'string' && UUID_REGEX.test(c.assetId) &&
    Number.isInteger(c.position)
  );
};

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly urls: MediaUrlService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @InjectQueue(MEDIA_QUEUE) private readonly queue: Queue,
  ) {}

  private maxBytes(kind: MediaKind): number {
    return { PHOTO: this.config.MAX_UPLOAD_BYTES_PHOTO, VIDEO: this.config.MAX_UPLOAD_BYTES_VIDEO, AUDIO: this.config.MAX_UPLOAD_BYTES_AUDIO }[kind];
  }

  async requestUpload(userId: string, dto: RequestUploadDto): Promise<RequestUploadResponse> {
    await this.access.assertChild(userId, dto.childId, 'memory:create');

    if (dto.purpose === 'avatar' && dto.kind !== 'PHOTO') {
      throw new ApiError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, ErrorCodes.UNSUPPORTED_MEDIA_TYPE, 'Profile pictures need to be a photo.');
    }
    if (!ALLOWED_MIME_TYPES[dto.kind].includes(dto.mimeType)) {
      throw new ApiError(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        ErrorCodes.UNSUPPORTED_MEDIA_TYPE,
        "We can't keep that type of file yet. Photos can be JPEG, PNG, WebP or HEIC; videos MP4 or MOV; recordings M4A, AAC, MP3 or WAV.",
      );
    }
    const max = this.maxBytes(dto.kind);
    if (dto.sizeBytes > max) {
      throw new ApiError(
        HttpStatus.PAYLOAD_TOO_LARGE,
        ErrorCodes.FILE_TOO_LARGE,
        `That file is a little too large. The limit is ${Math.floor(max / (1024 * 1024))} MB.`,
      );
    }
    const id = randomUUID();
    const asset = await this.prisma.mediaAsset.create({
      data: {
        id,
        childId: dto.childId,
        uploaderId: userId,
        kind: dto.kind,
        status: 'PENDING',
        storageKey: storageKeyFor(dto.childId, id),
        mimeType: dto.mimeType,
        originalName: dto.fileName?.slice(0, 255) ?? null,
        sizeBytes: BigInt(dto.sizeBytes),
      },
    });
    const upload = await this.storage.presignPut(asset.storageKey, {
      contentType: asset.mimeType,
      contentLength: dto.sizeBytes,
      expiresInSeconds: this.config.UPLOAD_URL_TTL_SECONDS,
    });
    return {
      asset: await this.urls.toDto(asset),
      upload: { url: upload.url, method: 'PUT', headers: upload.headers, expiresAt: upload.expiresAt.toISOString() },
    };
  }

  /** Verifies the uploaded object (size + magic bytes) and queues processing. Idempotent. */
  async completeUpload(userId: string, assetId: string): Promise<MediaAssetDto> {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    // Only the uploader can complete; anyone else (or a child they lost access to) gets 404.
    if (!asset || asset.deletedAt || asset.uploaderId !== userId) throw Errors.mediaNotFound();
    if (!(await this.access.getChildAccess(userId, asset.childId))) throw Errors.mediaNotFound();
    if (asset.status === 'REJECTED') throw this.verificationFailed();
    if (asset.status !== 'PENDING') return this.urls.toDto(asset);

    const head = await this.storage.head(asset.storageKey);
    if (!head) {
      throw new ApiError(
        HttpStatus.CONFLICT,
        ErrorCodes.UPLOAD_NOT_FOUND_IN_STORAGE,
        "We haven't received this file yet. Please try uploading it again.",
      );
    }
    let ok = head.sizeBytes === Number(asset.sizeBytes);
    if (ok) ok = signatureMatches(asset.mimeType, await this.storage.getRange(asset.storageKey, SIGNATURE_BYTES));
    if (!ok) {
      await this.storage.delete(asset.storageKey).catch(() => undefined);
      await this.prisma.mediaAsset.update({
        where: { id: asset.id },
        data: { status: 'REJECTED', failureReason: 'verification_failed' },
      });
      this.logger.warn({ assetId: asset.id }, 'Upload rejected: size or file signature mismatch');
      throw this.verificationFailed();
    }

    const { count } = await this.prisma.mediaAsset.updateMany({
      where: { id: asset.id, status: 'PENDING' },
      data: { status: 'UPLOADED', checksum: head.etag },
    });
    const uploaded = await this.prisma.mediaAsset.findUniqueOrThrow({ where: { id: asset.id } });
    if (count === 1) await this.enqueueProcessing(asset.id);
    return this.urls.toDto(uploaded);
  }

  async enqueueProcessing(assetId: string): Promise<void> {
    const data: MediaProcessJob = { assetId };
    await this.queue.add(MediaJobs.PROCESS, data, {
      jobId: assetId, // idempotent: one processing job per asset
      attempts: 4,
      backoff: { type: 'exponential', delay: 5_000 },
      removeOnComplete: true,
      removeOnFail: 1000,
    });
  }

  private verificationFailed(): ApiError {
    return new ApiError(
      HttpStatus.UNPROCESSABLE_ENTITY,
      ErrorCodes.UPLOAD_VERIFICATION_FAILED,
      "This file doesn't look like the type it says it is, so we didn't keep it. Please try a different file.",
    );
  }

  async get(userId: string, assetId: string): Promise<MediaAssetDto> {
    const { asset } = await this.access.assertMedia(userId, assetId);
    return this.urls.toDto(asset);
  }

  async download(userId: string, assetId: string): Promise<SignedUrlResponse> {
    const { asset } = await this.access.assertMedia(userId, assetId);
    if (!['UPLOADED', 'PROCESSING', 'READY', 'FAILED'].includes(asset.status)) throw Errors.mediaNotFound();
    const fileName = `little-moment-${asset.createdAt.toISOString().slice(0, 10)}-${asset.id.slice(0, 8)}.${extensionFor(asset.mimeType)}`;
    const signed = await this.storage.presignGet(asset.storageKey, {
      expiresInSeconds: this.config.SIGNED_URL_TTL_SECONDS,
      downloadFileName: fileName,
    });
    return { url: signed.url, expiresAt: signed.expiresAt.toISOString() };
  }

  /** Uploader may delete unattached assets; the child's owner may delete any (it is detached). */
  async remove(userId: string, assetId: string): Promise<void> {
    const { asset, access } = await this.access.assertMedia(userId, assetId);
    const attachments =
      (await this.prisma.memoryAttachment.count({ where: { mediaAssetId: asset.id } })) +
      (await this.prisma.letterAttachment.count({ where: { mediaAssetId: asset.id } }));
    const isOwner = access.role === 'OWNER';
    if (!isOwner && asset.uploaderId !== userId) throw Errors.forbidden("Only the person who added this file can remove it.");
    if (attachments > 0 && !isOwner) {
      throw new ApiError(HttpStatus.CONFLICT, ErrorCodes.CONFLICT, 'This file is part of a memory or letter. Remove it from there first.');
    }
    await this.prisma.$transaction([
      this.prisma.memory.updateMany({ where: { coverAssetId: asset.id }, data: { coverAssetId: null } }),
      this.prisma.memoryAttachment.deleteMany({ where: { mediaAssetId: asset.id } }),
      this.prisma.letterAttachment.deleteMany({ where: { mediaAssetId: asset.id } }),
      this.prisma.user.updateMany({ where: { avatarKey: asset.storageKey }, data: { avatarKey: null } }),
      this.prisma.childProfile.updateMany({ where: { avatarKey: asset.storageKey }, data: { avatarKey: null } }),
      // Soft delete; the cleanup job removes the stored objects and the row.
      this.prisma.mediaAsset.update({ where: { id: asset.id }, data: { deletedAt: new Date() } }),
    ]);
  }

  /** Gallery: media attached to memories the caller may view, newest memories first. */
  async gallery(userId: string, childId: string, query: GalleryQueryDto): Promise<Paginated<GalleryItemDto>> {
    const access = await this.access.assertChild(userId, childId, 'child:view');
    const limit = clampLimit(query.limit, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
    const where: Prisma.MemoryAttachmentWhereInput = {
      memory: { childId, deletedAt: null, ...this.access.memoryVisibilityWhere(userId, access) },
      mediaAsset: {
        childId,
        deletedAt: null,
        status: { in: ['UPLOADED', 'PROCESSING', 'READY', 'FAILED'] },
        ...(query.kind ? { kind: query.kind } : {}),
      },
    };
    if (query.cursor) {
      const c = decodeCursor(query.cursor, isGalleryCursor);
      const day = new Date(`${c.occurredAt}T00:00:00.000Z`);
      where.AND = [
        {
          OR: [
            { memory: { occurredAt: { lt: day } } },
            { memory: { occurredAt: day }, memoryId: { lt: c.memoryId } },
            { memory: { occurredAt: day }, memoryId: c.memoryId, position: { gt: c.position } },
            { memory: { occurredAt: day }, memoryId: c.memoryId, position: c.position, mediaAssetId: { gt: c.assetId } },
          ],
        },
      ];
    }
    const rows = await this.prisma.memoryAttachment.findMany({
      where,
      include: { mediaAsset: true, memory: { select: { id: true, title: true, occurredAt: true } } },
      orderBy: [{ memory: { occurredAt: 'desc' } }, { memoryId: 'desc' }, { position: 'asc' }, { mediaAssetId: 'asc' }],
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: await Promise.all(
        page.map(async (r) => ({
          asset: await this.urls.toDto(r.mediaAsset),
          memoryId: r.memory.id,
          memoryTitle: r.memory.title,
          occurredAt: dateToIso(r.memory.occurredAt),
        })),
      ),
      nextCursor:
        rows.length > limit && last
          ? encodeCursor({ occurredAt: dateToIso(last.memory.occurredAt), memoryId: last.memoryId, position: last.position, assetId: last.mediaAssetId })
          : null,
    };
  }

  /**
   * Shared attachment rule for memories and letters: every id must be a distinct asset of `childId`
   * uploaded by the caller, verified (not PENDING/REJECTED) and not deleted. Throws 400 for
   * duplicates and 422 INVALID_ATTACHMENT otherwise (without saying which rule failed).
   */
  async assertAttachable(userId: string, childId: string, ids: string[], field = 'attachmentIds'): Promise<void> {
    if (!ids.length) return;
    if (new Set(ids).size !== ids.length) throw Errors.validation(field, 'The same file was added twice.');
    const assets = await this.findUsableAssets(userId, ids, childId);
    if (assets.length !== ids.length) throw Errors.invalidAttachment();
  }

  /** For attachments/avatars: an asset uploaded by the caller to `childId` that passed verification. */
  async findUsableAssets(userId: string, assetIds: string[], childId: string | null): Promise<MediaAsset[]> {
    return this.prisma.mediaAsset.findMany({
      where: {
        id: { in: assetIds },
        uploaderId: userId,
        deletedAt: null,
        status: { notIn: ['PENDING', 'REJECTED'] },
        ...(childId ? { childId } : {}),
      },
    });
  }

  /**
   * Avatars reference the storage key of one of the caller's own verified photos (MediaAsset rows
   * always belong to a child, so a user avatar is uploaded under one of their children).
   */
  async resolveAvatarKey(userId: string, assetId: string): Promise<string> {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, uploaderId: userId, kind: 'PHOTO', deletedAt: null, status: { notIn: ['PENDING', 'REJECTED'] } },
      select: { storageKey: true, childId: true },
    });
    if (!asset || !(await this.access.getChildAccess(userId, asset.childId))) {
      throw new ApiError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.INVALID_ATTACHMENT,
        "We couldn't use that photo. Please make sure it has finished uploading and try again.",
      );
    }
    return asset.storageKey;
  }
}
