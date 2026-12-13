import type { MediaKind } from './enums';

export const API_PREFIX = '/api/v1';

/** Header web clients send so the API delivers the refresh token as an httpOnly cookie. */
export const WEB_CLIENT_HEADER = 'X-Client';
export const WEB_CLIENT_VALUE = 'web';

/** Allowed MIME types per media kind. The backend also verifies file signatures. */
export const ALLOWED_MIME_TYPES: Record<MediaKind, readonly string[]> = {
  PHOTO: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
  VIDEO: ['video/mp4', 'video/quicktime'],
  // audio/webm: browser recordings where MP4/AAC recording isn't supported (e.g. Firefox).
  AUDIO: ['audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/webm'],
} as const;

/** Default upload limits in bytes (the backend can override via env). */
export const DEFAULT_MAX_UPLOAD_BYTES: Record<MediaKind, number> = {
  PHOTO: 50 * 1024 * 1024,
  VIDEO: 1024 * 1024 * 1024,
  AUDIO: 200 * 1024 * 1024,
};

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export const MEMORY_TITLE_MAX = 140;
export const MEMORY_STORY_MAX = 20000;
export const MEMORY_MAX_ATTACHMENTS = 30;
export const MEMORY_MAX_TAGS = 12;
export const TAG_MAX_LENGTH = 32;
export const CHILD_NAME_MAX = 60;
export const CHILD_DESCRIPTION_MAX = 500;

export const LETTER_TITLE_MAX = 140;
export const LETTER_CONTENT_MAX = 50000;
export const LETTER_MAX_ATTACHMENTS = 10;
export const LETTER_UNLOCK_MAX_AGE = 100;

/** Gentle category suggestions for letters. */
export const SUGGESTED_LETTER_CATEGORIES = [
  'Birthday',
  'Milestone',
  'Everyday',
  'A hard day',
  'For when you grow up',
  'Just because',
] as const;

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/** Tags shown as quick suggestions on the capture screen. */
export const SUGGESTED_TAGS = [
  'Firsts',
  'Milestone',
  'Funny',
  'Family',
  'Everyday',
  'Celebration',
  'Travel',
  'School',
  'Favourite',
] as const;

/** Stable error codes returned in `{ error: { code } }`. */
export const ErrorCodes = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  ACCOUNT_ALREADY_EXISTS: 'ACCOUNT_ALREADY_EXISTS',
  INVALID_REFRESH_TOKEN: 'INVALID_REFRESH_TOKEN',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CHILD_NOT_FOUND: 'CHILD_NOT_FOUND',
  MEMORY_NOT_FOUND: 'MEMORY_NOT_FOUND',
  LETTER_NOT_FOUND: 'LETTER_NOT_FOUND',
  INVALID_UNLOCK: 'INVALID_UNLOCK',
  MEDIA_NOT_FOUND: 'MEDIA_NOT_FOUND',
  MEMORY_EMPTY: 'MEMORY_EMPTY',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  UPLOAD_NOT_FOUND_IN_STORAGE: 'UPLOAD_NOT_FOUND_IN_STORAGE',
  UPLOAD_VERIFICATION_FAILED: 'UPLOAD_VERIFICATION_FAILED',
  INVALID_ATTACHMENT: 'INVALID_ATTACHMENT',
  RATE_LIMITED: 'RATE_LIMITED',
  CONFLICT: 'CONFLICT',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;
export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
