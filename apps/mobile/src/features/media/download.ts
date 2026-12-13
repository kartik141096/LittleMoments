import type { MediaAssetDto } from '@little-moments/shared';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { mediaApi } from '@/api/media';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/webm': 'webm',
};

/**
 * Fetch a short-lived signed download URL, save the original into the cache directory, then open
 * the system share sheet (Save Image / Save to Files / AirDrop …). Nothing is kept afterwards.
 */
export async function downloadAndShare(asset: Pick<MediaAssetDto, 'id' | 'mimeType'>): Promise<void> {
  const { url } = await mediaApi.downloadUrl(asset.id);
  const ext = EXT[asset.mimeType] ?? 'bin';
  const target = new File(Paths.cache, `little-moments-${asset.id}.${ext}`);
  const file = await File.downloadFileAsync(url, target, { idempotent: true });
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  try {
    await Sharing.shareAsync(file.uri, { mimeType: asset.mimeType, dialogTitle: 'Save or share' });
  } finally {
    try {
      file.delete();
    } catch {
      // The OS clears the cache directory eventually.
    }
  }
}
