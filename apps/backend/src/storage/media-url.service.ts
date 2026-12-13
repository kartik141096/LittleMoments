import { Inject, Injectable } from '@nestjs/common';
import { MediaAsset } from '@prisma/client';
import type { MediaAssetDto } from '@little-moments/shared';
import { APP_CONFIG, AppConfig } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_PROVIDER, StorageProvider } from './storage.provider';

const VIEWABLE = new Set(['UPLOADED', 'PROCESSING', 'READY', 'FAILED']);

export interface AvatarUrls {
  avatarUrl: string | null;
  avatarThumbnailUrl: string | null;
}

/** Builds DTOs carrying fresh short-lived signed URLs. URLs are never persisted or logged. */
@Injectable()
export class MediaUrlService {
  constructor(
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
  ) {}

  get ttlSeconds(): number {
    return this.config.SIGNED_URL_TTL_SECONDS;
  }

  async sign(key: string | null | undefined): Promise<string | null> {
    if (!key) return null;
    return (await this.storage.presignGet(key, { expiresInSeconds: this.ttlSeconds })).url;
  }

  async toDto(asset: MediaAsset): Promise<MediaAssetDto> {
    const viewable = VIEWABLE.has(asset.status) && !asset.deletedAt;
    return {
      id: asset.id,
      kind: asset.kind,
      status: asset.status,
      mimeType: asset.mimeType,
      sizeBytes: Number(asset.sizeBytes),
      width: asset.width,
      height: asset.height,
      durationMs: asset.durationMs,
      url: viewable ? await this.sign(asset.storageKey) : null,
      thumbnailUrl: viewable ? await this.sign(asset.thumbnailKey) : null,
      createdAt: asset.createdAt.toISOString(),
    };
  }

  /** Avatar keys point at a media asset's original; its thumbnail (if any) is looked up by key. */
  async avatarUrls(avatarKey: string | null): Promise<AvatarUrls> {
    if (!avatarKey) return { avatarUrl: null, avatarThumbnailUrl: null };
    const map = await this.avatarUrlsMany([avatarKey]);
    return map.get(avatarKey) ?? { avatarUrl: null, avatarThumbnailUrl: null };
  }

  async avatarUrlsMany(keys: (string | null)[]): Promise<Map<string, AvatarUrls>> {
    const unique = [...new Set(keys.filter((k): k is string => !!k))];
    const result = new Map<string, AvatarUrls>();
    if (!unique.length) return result;
    const assets = await this.prisma.mediaAsset.findMany({
      where: { storageKey: { in: unique } },
      select: { storageKey: true, thumbnailKey: true },
    });
    const thumbs = new Map(assets.map((a) => [a.storageKey, a.thumbnailKey]));
    for (const key of unique) {
      result.set(key, { avatarUrl: await this.sign(key), avatarThumbnailUrl: await this.sign(thumbs.get(key) ?? null) });
    }
    return result;
  }
}
