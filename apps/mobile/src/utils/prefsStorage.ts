import { File, Paths } from 'expo-file-system';

// Small, non-sensitive UI preferences (e.g. the active child id). Never tokens.
const FILE_NAME = 'ui-preferences.json';

export interface UiPrefs {
  activeChildId?: string | null;
}

function prefsFile(): File {
  return new File(Paths.document, FILE_NAME);
}

export async function readUiPrefs(): Promise<UiPrefs> {
  try {
    const file = prefsFile();
    if (!file.exists) return {};
    const parsed = JSON.parse(await file.text()) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as UiPrefs) : {};
  } catch {
    return {};
  }
}

export async function writeUiPrefs(prefs: UiPrefs): Promise<void> {
  try {
    const file = prefsFile();
    if (!file.exists) file.create();
    file.write(JSON.stringify(prefs));
  } catch {
    // Preferences are a convenience; failing to persist them is not an error worth surfacing.
  }
}
