import type { MediaKind, MemoryTypeFilter } from '@little-moments/shared';

export interface TimelineFilters {
  type?: MemoryTypeFilter;
  tag?: string;
  from?: string;
  to?: string;
}

/** Centralised TanStack Query keys. Prefix keys (e.g. `memories(childId)`) are used for invalidation. */
export const queryKeys = {
  me: ['me'] as const,
  children: ['children'] as const,
  child: (childId: string) => ['children', childId] as const,
  home: (childId: string) => ['home', childId] as const,
  memories: (childId: string) => ['memories', childId] as const,
  timeline: (childId: string, filters: TimelineFilters) => ['memories', childId, 'timeline', filters] as const,
  months: (childId: string) => ['memories', childId, 'months'] as const,
  memory: (memoryId: string) => ['memory', memoryId] as const,
  tags: (childId: string) => ['tags', childId] as const,
  gallery: (childId: string, kind?: MediaKind) => ['gallery', childId, kind ?? 'ALL'] as const,
  galleryAll: (childId: string) => ['gallery', childId] as const,
  letters: (childId: string) => ['letters', childId] as const,
  letter: (letterId: string) => ['letter', letterId] as const,
  sessions: ['sessions'] as const,
  preferences: ['preferences'] as const,
  storage: ['storage'] as const,
};
