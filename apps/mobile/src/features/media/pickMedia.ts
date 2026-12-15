import type { MediaKind } from '@little-moments/shared';
import * as ImagePicker from 'expo-image-picker';
import { Linking, Platform } from 'react-native';
import type { LocalMediaFile } from '@/stores/uploadStore';
import { resolveMimeType, validateMediaFile } from '@/utils/media';
import { fileSizeOf } from './fileInfo';

export interface PickResult {
  files: LocalMediaFile[];
  /** Friendly messages for files that were skipped. */
  rejected: string[];
  /** Set when the user denied access. */
  permissionDenied?: boolean;
}

/**
 * Size in bytes of the file that will actually be uploaded. The upload link is signed for this
 * exact size and the server re-checks it, so it must match the bytes sent. On Android the camera
 * reports `fileSize` for the original capture, but the picker saves a re-compressed copy
 * (quality < 1) at `uri`, so measure the file on disk first and only fall back to the
 * picker's figure.
 */
function actualSizeOf(asset: ImagePicker.ImagePickerAsset): number {
  if (Platform.OS === 'web') return asset.file?.size ?? asset.fileSize ?? 0;
  const onDisk = fileSizeOf(asset.uri);
  if (onDisk > 0) return onDisk;
  return asset.fileSize && asset.fileSize > 0 ? asset.fileSize : 0;
}

export function assetToLocalFile(asset: ImagePicker.ImagePickerAsset): { file?: LocalMediaFile; error?: string } {
  const isVideo = asset.type === 'video' || asset.type === 'pairedVideo';
  // On the web the picker also exposes the browser File (type + size) — prefer real values.
  const mimeType = resolveMimeType({ mimeType: asset.mimeType ?? asset.file?.type, fileName: asset.fileName ?? asset.file?.name, uri: asset.uri });
  const sizeBytes = actualSizeOf(asset);
  const expectedKind: MediaKind = isVideo ? 'VIDEO' : 'PHOTO';
  const result = validateMediaFile({ mimeType, sizeBytes, expectedKind });
  if (!result.ok) return { error: result.message };
  return {
    file: {
      uri: asset.uri,
      kind: result.kind,
      mimeType: result.mimeType,
      sizeBytes: result.sizeBytes,
      fileName: asset.fileName ?? undefined,
      width: asset.width || null,
      height: asset.height || null,
      // expo-image-picker reports video duration in milliseconds.
      durationMs: asset.duration ?? null,
    },
  };
}

function collect(result: ImagePicker.ImagePickerResult): PickResult {
  if (result.canceled) return { files: [], rejected: [] };
  const files: LocalMediaFile[] = [];
  const rejected: string[] = [];
  for (const asset of result.assets) {
    const { file, error } = assetToLocalFile(asset);
    if (file) files.push(file);
    else if (error) rejected.push(error);
  }
  return { files, rejected };
}

export async function pickFromLibrary(opts: { kinds: ('images' | 'videos')[]; multiple: boolean; limit?: number }): Promise<PickResult> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { files: [], rejected: [], permissionDenied: true };
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: opts.kinds,
    allowsMultipleSelection: opts.multiple,
    selectionLimit: opts.multiple ? opts.limit ?? 0 : 1,
    orderedSelection: true,
    quality: 1,
    exif: false,
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  return collect(result);
}

export async function captureWithCamera(kind: 'images' | 'videos'): Promise<PickResult> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return { files: [], rejected: [], permissionDenied: true };
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: [kind],
    quality: 0.9,
    videoMaxDuration: 600,
    exif: false,
  });
  return collect(result);
}

/** Browsers can't open system or site settings from a page — only native apps can. */
export const canOpenSettings = Platform.OS !== 'web';

export function openSettings() {
  if (!canOpenSettings) return;
  void Linking.openSettings();
}
