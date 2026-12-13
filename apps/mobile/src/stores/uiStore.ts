import { create } from 'zustand';
import { readUiPrefs, writeUiPrefs } from '@/utils/prefsStorage';

export type ToastTone = 'default' | 'success' | 'error';

export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

interface UiState {
  toasts: Toast[];
  activeChildId: string | null;
  prefsLoaded: boolean;
  showToast: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: number) => void;
  setActiveChildId: (childId: string | null) => void;
  loadPrefs: () => Promise<void>;
  reset: () => void;
}

let nextToastId = 1;

export const useUiStore = create<UiState>((set, get) => ({
  toasts: [],
  activeChildId: null,
  prefsLoaded: false,
  showToast: (message, tone = 'default') => {
    const toast: Toast = { id: nextToastId++, message, tone };
    // Keep at most two on screen; newest last.
    set((s) => ({ toasts: [...s.toasts.slice(-1), toast] }));
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setActiveChildId: (childId) => {
    if (get().activeChildId === childId) return;
    set({ activeChildId: childId });
    void writeUiPrefs({ activeChildId: childId });
  },
  loadPrefs: async () => {
    const prefs = await readUiPrefs();
    set({ activeChildId: prefs.activeChildId ?? null, prefsLoaded: true });
  },
  reset: () => {
    set({ toasts: [], activeChildId: null });
    void writeUiPrefs({});
  },
}));

/** Convenience for non-component code. */
export const toast = (message: string, tone?: ToastTone) => useUiStore.getState().showToast(message, tone);
