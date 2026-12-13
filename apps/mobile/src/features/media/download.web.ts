import type { MediaAssetDto } from '@little-moments/shared';
import { mediaApi } from '@/api/media';

/**
 * Web: ask the API for a short-lived signed download URL (served with
 * `Content-Disposition: attachment`) and let the browser save it. Nothing is cached by the page.
 */
export async function downloadAndShare(asset: Pick<MediaAssetDto, 'id' | 'mimeType'>): Promise<void> {
  const { url } = await mediaApi.downloadUrl(asset.id);
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  a.target = '_blank';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
