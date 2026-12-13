// Mirrors the Prisma enums. Kept as string-literal unions + value arrays so they work in
// React Native without importing Prisma.

export const MEDIA_KINDS = ['PHOTO', 'VIDEO', 'AUDIO'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const MEDIA_STATUSES = ['PENDING', 'UPLOADED', 'PROCESSING', 'READY', 'FAILED', 'REJECTED'] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

export const MEMORY_VISIBILITIES = ['PRIVATE', 'SHARED'] as const;
export type MemoryVisibility = (typeof MEMORY_VISIBILITIES)[number];

/** Timeline filter for memory content type. `text` = memories without attachments. */
export const MEMORY_TYPE_FILTERS = ['photo', 'video', 'audio', 'text'] as const;
export type MemoryTypeFilter = (typeof MEMORY_TYPE_FILTERS)[number];

export const CHILD_ROLES = ['OWNER', 'CONTRIBUTOR', 'VIEWER'] as const;
export type ChildRole = (typeof CHILD_ROLES)[number];

export const MILESTONE_CATEGORIES = ['FIRSTS', 'GROWTH', 'CELEBRATIONS', 'LEARNING', 'CUSTOM'] as const;
export type MilestoneCategory = (typeof MILESTONE_CATEGORIES)[number];

export const LETTER_UNLOCK_TYPES = ['NONE', 'DATE', 'AGE'] as const;
export type LetterUnlockType = (typeof LETTER_UNLOCK_TYPES)[number];
