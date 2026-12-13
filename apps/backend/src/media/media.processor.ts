import { Inject, Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { MediaAsset } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { APP_CONFIG, AppConfig } from '../config/env';
import { STORAGE_PROVIDER, StorageProvider } from '../storage/storage.provider';
import { MEDIA_QUEUE, MediaJobs, MediaProcessJob } from '../queue/queues';
import { thumbnailKeyFor } from './media.service';
import { hasFfmpeg, hasFfprobe, makeThumbnail, posterFrame, probe, readDimensions } from './media-tools';

const ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Background media work: thumbnails + metadata for uploaded files, and the hourly cleanup of
 * abandoned or deleted uploads. Logs carry ids and reasons only — never content or URLs.
 */
@Processor(MEDIA_QUEUE, { concurrency: 2 })
export class MediaProcessor extends WorkerHost {
  private readonly logger = new Logger(MediaProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {
    super();
  }

  async process(job: Job): Promise<unknown> {
    if (job.name === MediaJobs.PROCESS) return this.processAsset((job.data as MediaProcessJob).assetId);
    if (job.name === MediaJobs.CLEANUP) return this.cleanup();
    this.logger.warn({ jobName: job.name }, 'Unknown media job');
    return null;
  }

  async processAsset(assetId: string): Promise<string> {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    if (!asset || asset.deletedAt) return 'skipped:missing';
    if (!['UPLOADED', 'PROCESSING', 'FAILED'].includes(asset.status)) return `skipped:${asset.status}`;
    await this.prisma.mediaAsset.update({ where: { id: asset.id }, data: { status: 'PROCESSING' } });

    if (asset.kind === 'PHOTO') await this.processPhoto(asset);
    else await this.processTimeBased(asset);
    return 'ready';
  }

  private async processPhoto(asset: MediaAsset): Promise<void> {
    const original = await this.storage.getObject(asset.storageKey);
    try {
      const thumb = await makeThumbnail(original);
      const thumbnailKey = thumbnailKeyFor(asset.childId, asset.id);
      await this.storage.put(thumbnailKey, thumb.buffer, 'image/webp');
      await this.prisma.mediaAsset.update({
        where: { id: asset.id },
        data: { status: 'READY', thumbnailKey, width: thumb.width || null, height: thumb.height || null, failureReason: null },
      });
    } catch (err) {
      const isHeif = asset.mimeType === 'image/heic' || asset.mimeType === 'image/heif';
      if (!isHeif) throw err;
      // The bundled libvips usually lacks HEVC decoding. The original is fine and viewable on
      // devices, so mark it READY without a thumbnail rather than failing forever.
      const dims = await readDimensions(original);
      await this.prisma.mediaAsset.update({
        where: { id: asset.id },
        data: { status: 'READY', width: dims?.width ?? null, height: dims?.height ?? null, failureReason: 'thumbnail_unsupported_format' },
      });
      this.logger.warn({ assetId: asset.id, reason: 'heif_decode_unsupported' }, 'Stored HEIC/HEIF without a thumbnail');
    }
  }

  private async processTimeBased(asset: MediaAsset): Promise<void> {
    const data: { durationMs?: number | null; width?: number | null; height?: number | null; thumbnailKey?: string } = {};
    if (await hasFfprobe()) {
      const source = (await this.storage.presignGet(asset.storageKey, { expiresInSeconds: 900, internal: true })).url;
      try {
        const info = await probe(source);
        // Browser (MediaRecorder) WebM often has no duration in its header: ffprobe then reports
        // none and durationMs stays null rather than failing the asset.
        data.durationMs = info.durationMs;
        if (asset.kind === 'VIDEO') {
          data.width = info.width;
          data.height = info.height;
          if (await hasFfmpeg()) {
            try {
              const frame = await posterFrame(source, info.durationMs);
              const thumb = await makeThumbnail(frame);
              const thumbnailKey = thumbnailKeyFor(asset.childId, asset.id);
              await this.storage.put(thumbnailKey, thumb.buffer, 'image/webp');
              data.thumbnailKey = thumbnailKey;
            } catch {
              this.logger.warn({ assetId: asset.id, reason: 'poster_frame_failed' }, 'Video stored without a poster frame');
            }
          }
        }
      } catch {
        // Metadata is a nice-to-have; the file itself is verified and playable.
        this.logger.warn({ assetId: asset.id, reason: 'ffprobe_failed' }, 'Could not read media duration');
      }
    }
    await this.prisma.mediaAsset.update({ where: { id: asset.id }, data: { ...data, status: 'READY', failureReason: null } });
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job | undefined, err: Error): Promise<void> {
    if (!job || job.name !== MediaJobs.PROCESS) return;
    const attempts = job.opts.attempts ?? 1;
    this.logger.warn({ assetId: (job.data as MediaProcessJob).assetId, attempt: job.attemptsMade, reason: err?.name }, 'Media processing attempt failed');
    if (job.attemptsMade >= attempts) {
      await this.prisma.mediaAsset
        .updateMany({
          where: { id: (job.data as MediaProcessJob).assetId, status: { in: ['UPLOADED', 'PROCESSING'] } },
          data: { status: 'FAILED', failureReason: 'processing_failed' },
        })
        .catch(() => undefined);
    }
  }

  /**
   * Purges assets older than 24h that are pending, rejected, soft-deleted or never attached —
   * unless they are attached to a (possibly soft-deleted) memory/letter or used as an avatar.
   */
  async cleanup(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - ORPHAN_AGE_MS);
    let purged = 0;
    let afterId: string | undefined;
    for (;;) {
      const candidates = await this.prisma.mediaAsset.findMany({
        where: {
          ...(afterId ? { id: { gt: afterId } } : {}),
          attachments: { none: {} },
          letterAttachments: { none: {} },
          // Pending, rejected, soft-deleted or detached — untouched for the whole grace period.
          updatedAt: { lt: cutoff },
        },
        select: { id: true, storageKey: true, thumbnailKey: true, previewKey: true },
        take: 200,
        orderBy: { id: 'asc' },
      });
      if (!candidates.length) break;
      afterId = candidates[candidates.length - 1].id;

      const keys = candidates.map((c) => c.storageKey);
      const [userAvatars, childAvatars] = await Promise.all([
        this.prisma.user.findMany({ where: { avatarKey: { in: keys } }, select: { avatarKey: true } }),
        this.prisma.childProfile.findMany({ where: { avatarKey: { in: keys } }, select: { avatarKey: true } }),
      ]);
      const inUse = new Set([...userAvatars, ...childAvatars].map((r) => r.avatarKey));
      const doomed = candidates.filter((c) => !inUse.has(c.storageKey));
      if (!doomed.length) {
        if (candidates.length < 200) break;
        continue;
      }

      await this.storage.deleteMany(
        doomed.flatMap((d) => [d.storageKey, d.thumbnailKey, d.previewKey]).filter((k): k is string => !!k),
      );
      const { count } = await this.prisma.mediaAsset.deleteMany({
        where: { id: { in: doomed.map((d) => d.id) }, attachments: { none: {} }, letterAttachments: { none: {} } },
      });
      purged += count;
      if (candidates.length < 200) break;
    }
    if (purged) this.logger.log({ purged }, 'Cleaned up unused uploads');
    return purged;
  }
}
