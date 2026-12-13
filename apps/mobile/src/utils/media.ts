// Pure helpers for determining and validating media types and sizes before upload.
import { ALLOWED_MIME_TYPES, DEFAULT_MAX_UPLOAD_BYTES, type MediaKind } from '@little-moments/shared';

const EXTENSION_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  qt: 'video/quicktime',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  weba: 'audio/webm',
};

/** Common non-canonical MIME spellings reported by pickers. */
const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'video/mov': 'video/quicktime',
  'audio/mp4a-latm': 'audio/mp4',
  'audio/x-aac': 'audio/aac',
  'audio/mp3': 'audio/mpeg',
  'audio/vnd.wave': 'audio/wav',
};

export function extensionOf(nameOrUri: string | null | undefined): string | null {
  if (!nameOrUri) return null;
  const clean = nameOrUri.split(/[?#]/)[0] ?? '';
  const last = clean.split('/').pop() ?? '';
  const dot = last.lastIndexOf('.');
  if (dot <= 0 || dot === last.length - 1) return null;
  return last.slice(dot + 1).toLowerCase();
}

export function kindForMime(mimeType: string): MediaKind | null {
  for (const kind of Object.keys(ALLOWED_MIME_TYPES) as MediaKind[]) {
    if (ALLOWED_MIME_TYPES[kind].includes(mimeType)) return kind;
  }
  return null;
}

/**
 * Best-effort MIME type for a local file: trusts the picker's value when it's allowed,
 * otherwise falls back to the file extension. Returns null when nothing usable is known.
 */
export function resolveMimeType(input: {
  mimeType?: string | null;
  fileName?: string | null;
  uri?: string | null;
}): string | null {
  const raw = input.mimeType?.trim().toLowerCase().split(';')[0] ?? '';
  const normalised = MIME_ALIASES[raw] ?? raw;
  if (normalised && kindForMime(normalised)) return normalised;
  const ext = extensionOf(input.fileName) ?? extensionOf(input.uri);
  if (ext && EXTENSION_MIME[ext]) return EXTENSION_MIME[ext];
  return normalised || null;
}

export type MediaValidation =
  | { ok: true; kind: MediaKind; mimeType: string; sizeBytes: number }
  | { ok: false; message: string };

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value >= 10 || Number.isInteger(value) ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

const KIND_LABEL: Record<MediaKind, string> = { PHOTO: 'Photos', VIDEO: 'Videos', AUDIO: 'Recordings' };

/** Validate a file against the shared allow-list and size limits, with friendly messages. */
export function validateMediaFile(input: {
  mimeType: string | null;
  sizeBytes: number | null | undefined;
  expectedKind?: MediaKind;
  limits?: Record<MediaKind, number>;
}): MediaValidation {
  const limits = input.limits ?? DEFAULT_MAX_UPLOAD_BYTES;
  const mimeType = input.mimeType;
  const kind = mimeType ? kindForMime(mimeType) : null;
  if (!mimeType || !kind) {
    return {
      ok: false,
      message: 'This file type isn’t supported yet. Try a photo (JPEG, PNG, HEIC), a video (MP4, MOV) or an audio recording.',
    };
  }
  if (input.expectedKind && input.expectedKind !== kind) {
    return { ok: false, message: `Please choose a ${input.expectedKind.toLowerCase()} file.` };
  }
  const size = input.sizeBytes ?? 0;
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, message: 'We couldn’t read this file. It may still be downloading to your device — try again in a moment.' };
  }
  if (size > limits[kind]) {
    return {
      ok: false,
      message: `This file is ${formatBytes(size)}. ${KIND_LABEL[kind]} can be up to ${formatBytes(limits[kind])}.`,
    };
  }
  return { ok: true, kind, mimeType, sizeBytes: size };
}

/** "0:42", "12:05", "1:02:03" */
export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
