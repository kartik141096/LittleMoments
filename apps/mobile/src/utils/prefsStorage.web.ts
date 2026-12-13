// Small, non-sensitive UI preferences (e.g. the active child id). Never tokens.
const KEY = 'lm.ui-preferences';

export interface UiPrefs {
  activeChildId?: string | null;
}

export async function readUiPrefs(): Promise<UiPrefs> {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === 'object' ? (parsed as UiPrefs) : {};
  } catch {
    return {};
  }
}

export async function writeUiPrefs(prefs: UiPrefs): Promise<void> {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Preferences are a convenience only.
  }
}
