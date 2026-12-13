import { File } from 'expo-file-system';

/** Size of a local file in bytes (0 when unknown). */
export function fileSizeOf(uri: string): number {
  try {
    const f = new File(uri);
    return f.exists ? f.size : 0;
  } catch {
    return 0;
  }
}
