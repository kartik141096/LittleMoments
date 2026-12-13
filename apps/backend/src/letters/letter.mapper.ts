import { Letter, MediaAsset, Prisma } from '@prisma/client';
import type { LetterDto, LetterSummaryDto, LetterUnlockDto } from '@little-moments/shared';
import { MediaUrlService } from '../storage/media-url.service';
import { dateToIso } from '../common/dates';
import { excerptOf } from '../memories/memory.mapper';
import { isSealed, isSealedFor, LetterViewer, opensOnFor } from './letter-unlock';

export const letterInclude = {
  attachments: { include: { mediaAsset: true }, orderBy: [{ position: 'asc' }] },
  author: { select: { id: true, name: true } },
  child: { select: { dateOfBirth: true } },
} satisfies Prisma.LetterInclude;

export type LetterWithRelations = Letter & {
  attachments: { mediaAsset: MediaAsset; position: number }[];
  author: { id: string; name: string };
  child: { dateOfBirth: Date };
};

/** Summary rows don't need the author; the child's DOB is needed to resolve AGE letters. */
export const letterSummaryInclude = {
  attachments: { include: { mediaAsset: true }, orderBy: [{ position: 'asc' }] },
  child: { select: { dateOfBirth: true } },
} satisfies Prisma.LetterInclude;

export type LetterSummaryRow = Letter & {
  attachments: { mediaAsset: MediaAsset; position: number }[];
  child: { dateOfBirth: Date };
};

function usableAssets(l: LetterSummaryRow): MediaAsset[] {
  return l.attachments.map((a) => a.mediaAsset).filter((a) => !a.deletedAt && a.status !== 'PENDING' && a.status !== 'REJECTED');
}

/** Resolves the unlock as of now (AGE uses the child's current date of birth). */
export function unlockOf(l: LetterSummaryRow): LetterUnlockDto {
  const opensOn = opensOnFor(
    { unlockType: l.unlockType, unlockAge: l.unlockAge, unlockDate: l.unlockDate ? dateToIso(l.unlockDate) : null },
    dateToIso(l.child.dateOfBirth),
  );
  return {
    type: l.unlockType,
    date: l.unlockType === 'DATE' ? opensOn : null,
    age: l.unlockType === 'AGE' ? l.unlockAge : null,
    opensOn,
  };
}

/**
 * List item. The excerpt of a sealed letter is ALWAYS null, whoever is looking. When the letter
 * is sealed for this viewer (see `isSealedFor`), the attachment count is hidden too.
 */
export function toLetterSummary(l: LetterSummaryRow, viewer: LetterViewer, today: string): LetterSummaryDto {
  const unlock = unlockOf(l);
  const sealed = isSealed(unlock.opensOn, today);
  const hidden = isSealedFor(viewer, { authorId: l.authorId, opensOn: unlock.opensOn }, today);
  return {
    id: l.id,
    childId: l.childId,
    title: l.title,
    category: l.category,
    writtenAt: dateToIso(l.writtenAt),
    unlock,
    sealed,
    excerpt: sealed ? null : excerptOf(l.content),
    attachmentCount: hidden ? 0 : usableAssets(l).length,
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  };
}

/**
 * Full letter. Content and attachments are included unless the letter is sealed for this viewer
 * (single decision point: `isSealedFor`). Today viewers are always the owner/author, who may
 * deliberately read a sealed letter early ("Read it now"), so this branch is not reachable yet —
 * it exists so Phase 6 sharing cannot leak sealed contents by forgetting a check.
 */
export async function toLetterDto(
  l: LetterWithRelations,
  urls: MediaUrlService,
  viewer: LetterViewer,
  today: string,
  canEdit: boolean,
): Promise<LetterDto> {
  const unlock = unlockOf(l);
  const hidden = isSealedFor(viewer, { authorId: l.authorId, opensOn: unlock.opensOn }, today);
  const assets = hidden ? [] : usableAssets(l);
  return {
    id: l.id,
    childId: l.childId,
    title: l.title,
    category: l.category,
    writtenAt: dateToIso(l.writtenAt),
    unlock,
    sealed: isSealed(unlock.opensOn, today),
    content: hidden ? '' : l.content,
    attachmentCount: assets.length,
    attachments: await Promise.all(assets.map((a) => urls.toDto(a))),
    author: { id: l.author.id, name: l.author.name },
    canEdit: hidden ? false : canEdit,
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  };
}
