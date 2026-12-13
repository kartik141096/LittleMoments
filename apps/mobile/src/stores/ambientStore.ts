import type { MemorySummaryDto } from '@little-moments/shared';
import { useEffect } from 'react';
import { create } from 'zustand';

/** The photo shown, blurred and dimmed, behind the glass. Held in memory only — never persisted. */
export interface AmbientPhoto {
  uri: string;
  /** Stable cache key (asset id) — signed URLs change, the image doesn't. */
  cacheKey: string;
}

interface AmbientState {
  photo: AmbientPhoto | null;
  setPhoto: (photo: AmbientPhoto | null) => void;
}

export const useAmbientStore = create<AmbientState>((set, get) => ({
  photo: null,
  setPhoto: (photo) => {
    if (get().photo?.cacheKey === photo?.cacheKey) return;
    set({ photo });
  },
}));

/** First memory (newest first) whose cover is a photo or video thumbnail. */
export function pickAmbientPhoto(memories: MemorySummaryDto[] | undefined): AmbientPhoto | null {
  for (const m of memories ?? []) {
    const c = m.cover;
    if (!c || c.kind === 'AUDIO') continue;
    const uri = c.thumbnailUrl ?? (c.kind === 'PHOTO' ? c.url : null);
    if (uri) return { uri, cacheKey: `ambient-${c.id}` };
  }
  return null;
}

/** Keep the ambient backdrop in sync with the newest memories a screen has loaded. */
export function useAmbientFromMemories(memories: MemorySummaryDto[] | undefined) {
  useEffect(() => {
    if (!memories) return;
    useAmbientStore.getState().setPhoto(pickAmbientPhoto(memories));
  }, [memories]);
}
