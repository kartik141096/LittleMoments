import { MediaAsset, Memory, Prisma, Tag } from '@prisma/client';
import type { MediaAssetDto, MemoryDto, MemorySummaryDto, TagDto } from '@little-moments/shared';
import { MediaUrlService } from '../storage/media-url.service';
import { dateToIso } from '../common/dates';

export const memoryInclude = {
  attachments: { include: { mediaAsset: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] },
  tags: { include: { tag: true } },
  author: { select: { id: true, name: true } },
} satisfies Prisma.MemoryInclude;

export type MemoryWithRelations = Memory & {
  attachments: { mediaAsset: MediaAsset; position: number }[];
  tags: { tag: Tag }[];
  author: { id: string; name: string };
};

const EXCERPT_LENGTH = 200;

export function excerptOf(story: string | null): string | null {
  if (!story) return null;
  const flat = story.replace(/\s+/g, ' ').trim();
  if (flat.length <= EXCERPT_LENGTH) return flat;
  const cut = flat.slice(0, EXCERPT_LENGTH);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > EXCERPT_LENGTH * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

function usableAssets(m: MemoryWithRelations): MediaAsset[] {
  return m.attachments.map((a) => a.mediaAsset).filter((a) => !a.deletedAt && a.status !== 'PENDING' && a.status !== 'REJECTED');
}

/** Explicit cover if still attached, else the first photo or video. */
export function pickCover(m: MemoryWithRelations): MediaAsset | null {
  const assets = usableAssets(m);
  return (
    (m.coverAssetId && assets.find((a) => a.id === m.coverAssetId && a.kind !== 'AUDIO')) ||
    assets.find((a) => a.kind === 'PHOTO' || a.kind === 'VIDEO') ||
    null
  );
}

const tagDtos = (m: MemoryWithRelations): TagDto[] =>
  m.tags.map(({ tag }) => ({ id: tag.id, name: tag.name, slug: tag.slug })).sort((a, b) => a.name.localeCompare(b.name));

function counts(m: MemoryWithRelations) {
  const assets = usableAssets(m);
  return {
    photo: assets.filter((a) => a.kind === 'PHOTO').length,
    video: assets.filter((a) => a.kind === 'VIDEO').length,
    audio: assets.filter((a) => a.kind === 'AUDIO').length,
  };
}

export async function toMemorySummary(m: MemoryWithRelations, urls: MediaUrlService): Promise<MemorySummaryDto> {
  const cover = pickCover(m);
  return {
    id: m.id,
    childId: m.childId,
    title: m.title,
    excerpt: excerptOf(m.story),
    occurredAt: dateToIso(m.occurredAt),
    visibility: m.visibility,
    cover: cover ? await urls.toDto(cover) : null,
    tags: tagDtos(m),
    counts: counts(m),
    createdAt: m.createdAt.toISOString(),
  };
}

export async function toMemoryDto(m: MemoryWithRelations, urls: MediaUrlService, canEdit: boolean): Promise<MemoryDto> {
  const cover = pickCover(m);
  const attachments: MediaAssetDto[] = await Promise.all(usableAssets(m).map((a) => urls.toDto(a)));
  return {
    id: m.id,
    childId: m.childId,
    title: m.title,
    story: m.story,
    occurredAt: dateToIso(m.occurredAt),
    visibility: m.visibility,
    cover: cover ? attachments.find((a) => a.id === cover.id)! : null,
    tags: tagDtos(m),
    counts: counts(m),
    location: m.locationName ? { name: m.locationName, latitude: m.latitude, longitude: m.longitude } : null,
    attachments,
    author: { id: m.author.id, name: m.author.name },
    canEdit,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}
