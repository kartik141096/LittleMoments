// Request/response contracts shared by the backend and the mobile app.
// See docs/API.md for endpoint documentation.

import type { ChildRole, LetterUnlockType, MediaKind, MediaStatus, MemoryVisibility } from './enums';

/** `YYYY-MM-DD` calendar date */
export type IsoDate = string;
/** ISO-8601 UTC timestamp */
export type IsoDateTime = string;

export interface Paginated<T> {
  items: T[];
  nextCursor: string | null;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: { field: string; message: string }[];
  };
}

// ── Auth & users ──────────────────────────────────────────────

export interface UserDto {
  id: string;
  name: string;
  avatarUrl: string | null;
  createdAt: IsoDateTime;
}

export interface AuthTokens {
  accessToken: string;
  /**
   * Opaque refresh token for native apps. `null` for web clients (requests sent with
   * `X-Client: web`), which receive it instead as an httpOnly, SameSite=Strict cookie that
   * page scripts can never read.
   */
  refreshToken: string | null;
  accessTokenExpiresAt: IsoDateTime;
}

export interface AuthResponse {
  user: UserDto;
  tokens: AuthTokens;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  deviceName?: string;
}

export interface RefreshRequest {
  /** Omitted by web clients, whose refresh token travels in the httpOnly cookie. */
  refreshToken?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface DeleteAccountRequest {
  password: string;
}

export interface SessionInfo {
  id: string;
  deviceName: string | null;
  userAgent: string | null;
  createdAt: IsoDateTime;
  lastUsedAt: IsoDateTime;
  current: boolean;
}

export interface UpdateMeRequest {
  name?: string;
  avatarAssetId?: string | null;
}

export interface UserPreferencesDto {
  pushEnabled: boolean;
  reminderFrequency: 'off' | 'weekly' | 'monthly';
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  timezone: string;
  aiEnabled: boolean;
}

export interface StorageUsageDto {
  usedBytes: number;
}

// ── Children ──────────────────────────────────────────────────

export interface ChildDto {
  id: string;
  name: string;
  nickname: string | null;
  dateOfBirth: IsoDate;
  description: string | null;
  avatarUrl: string | null;
  avatarThumbnailUrl: string | null;
  myRole: ChildRole;
  createdAt: IsoDateTime;
}

export interface CreateChildRequest {
  name: string;
  dateOfBirth: IsoDate;
  nickname?: string;
  description?: string;
  avatarAssetId?: string;
}

export type UpdateChildRequest = Partial<Omit<CreateChildRequest, 'avatarAssetId'>> & {
  avatarAssetId?: string | null;
};

// ── Media ─────────────────────────────────────────────────────

export interface MediaAssetDto {
  id: string;
  kind: MediaKind;
  status: MediaStatus;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  /** Short-lived signed URL to the original. null while PENDING. */
  url: string | null;
  /** Short-lived signed URL to the thumbnail (photos/videos) once processed. */
  thumbnailUrl: string | null;
  createdAt: IsoDateTime;
}

export interface RequestUploadRequest {
  childId: string;
  kind: MediaKind;
  mimeType: string;
  sizeBytes: number;
  fileName?: string;
}

export interface UploadInstruction {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: IsoDateTime;
}

export interface RequestUploadResponse {
  asset: MediaAssetDto;
  upload: UploadInstruction;
}

export interface SignedUrlResponse {
  url: string;
  expiresAt: IsoDateTime;
}

export interface GalleryItemDto {
  asset: MediaAssetDto;
  memoryId: string;
  memoryTitle: string | null;
  occurredAt: IsoDate;
}

// ── Memories ──────────────────────────────────────────────────

export interface TagDto {
  id: string;
  name: string;
  slug: string;
}

export interface MemoryLocation {
  name: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface MemorySummaryDto {
  id: string;
  childId: string;
  title: string | null;
  /** First ~200 characters of the story */
  excerpt: string | null;
  occurredAt: IsoDate;
  visibility: MemoryVisibility;
  cover: MediaAssetDto | null;
  tags: TagDto[];
  counts: { photo: number; video: number; audio: number };
  createdAt: IsoDateTime;
}

export interface MemoryDto extends Omit<MemorySummaryDto, 'excerpt'> {
  story: string | null;
  location: MemoryLocation | null;
  attachments: MediaAssetDto[];
  author: { id: string; name: string };
  canEdit: boolean;
  updatedAt: IsoDateTime;
}

export interface CreateMemoryRequest {
  title?: string;
  story?: string;
  occurredAt: IsoDate;
  attachmentIds?: string[];
  tags?: string[];
  visibility?: MemoryVisibility;
  location?: MemoryLocation | null;
}

export type UpdateMemoryRequest = Partial<Omit<CreateMemoryRequest, 'attachmentIds'>> & {
  /** Full ordered list; replaces existing attachments when provided. */
  attachmentIds?: string[];
  coverAssetId?: string | null;
};

export interface MemoryListQuery {
  cursor?: string;
  limit?: number;
  type?: 'photo' | 'video' | 'audio' | 'text';
  tag?: string;
  from?: IsoDate;
  to?: IsoDate;
}

export interface MonthCountDto {
  /** `YYYY-MM` */
  month: string;
  count: number;
}

export interface TagsResponse {
  suggested: string[];
  custom: TagDto[];
}

// ── Home ──────────────────────────────────────────────────────

export interface HomeSuggestion {
  id: string;
  message: string;
}

export interface HomeSummaryDto {
  child: ChildDto;
  /** A memory from an earlier date (same day in a previous month/year preferred). */
  memoryOfTheDay: { memory: MemorySummaryDto; label: string } | null;
  recentMemories: MemorySummaryDto[];
  monthStats: {
    month: string;
    memories: number;
    photos: number;
    videos: number;
    audio: number;
    milestones: number;
  };
  totalMemories: number;
  suggestions: HomeSuggestion[];
}

// ── Letters ───────────────────────────────────────────────────

/**
 * When a sealed letter opens:
 * - `NONE`: not sealed — always open.
 * - `DATE`: opens on `date` (YYYY-MM-DD).
 * - `AGE`: opens on the child's birthday when they turn `age`.
 */
export type LetterUnlockInput =
  | { type: 'NONE' }
  | { type: 'DATE'; date: IsoDate }
  | { type: 'AGE'; age: number };

export interface LetterUnlockDto {
  type: LetterUnlockType;
  /** For DATE letters. */
  date: IsoDate | null;
  /** For AGE letters. */
  age: number | null;
  /** Resolved calendar date the letter opens (DATE, or the birthday for AGE). null when NONE. */
  opensOn: IsoDate | null;
}

export interface LetterSummaryDto {
  id: string;
  childId: string;
  title: string;
  category: string | null;
  writtenAt: IsoDate;
  unlock: LetterUnlockDto;
  /** True while the unlock date is still in the future (decided by server time). */
  sealed: boolean;
  /** First ~200 characters of the letter; null while sealed (contents never leak in lists). */
  excerpt: string | null;
  attachmentCount: number;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface LetterDto extends Omit<LetterSummaryDto, 'excerpt'> {
  content: string;
  attachments: MediaAssetDto[];
  author: { id: string; name: string };
  canEdit: boolean;
}

export interface CreateLetterRequest {
  title: string;
  content: string;
  /** Defaults to today. Cannot be in the future. */
  writtenAt?: IsoDate;
  category?: string | null;
  /** Defaults to { type: 'NONE' }. DATE must be after today; AGE must be after the child's current age. */
  unlock?: LetterUnlockInput;
  attachmentIds?: string[];
}

export type UpdateLetterRequest = Partial<CreateLetterRequest>;
