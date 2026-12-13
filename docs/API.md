# API

Base URL: `/api/v1` · JSON only · Auth: `Authorization: Bearer <accessToken>` (all routes except those marked **public**).

Request/response types live in `packages/shared/src/api.ts` and are the source of truth for both apps.

## Conventions

- **IDs** are UUID v4 strings. **Dates**: `occurredAt`, `dateOfBirth`, `writtenAt` are calendar dates `YYYY-MM-DD`; timestamps are ISO-8601 UTC.
- **BigInt** sizes are serialised as numbers (safe below 2^53 bytes).
- **Pagination**: cursor-based. Request `?limit=20&cursor=<opaque>`; response `{ items: T[], nextCursor: string | null }`.
- **Errors**: HTTP status + body
  ```json
  { "error": { "code": "MEMORY_NOT_FOUND", "message": "We couldn't find that memory.", "details": [] } }
  ```
  `details` is only present for validation errors (`VALIDATION_FAILED`) as `[{ field, message }]`. Internal errors return `INTERNAL_ERROR` with a generic message — never stack traces or database messages.
- **Not found vs forbidden**: when a user has no access to a resource, the API returns `404` (not `403`) so resource existence is not disclosed. `403` is used only when the user can see the resource but lacks a specific permission (e.g. viewer trying to upload).
- **Rate limits**: global 120 req/min per user/IP; auth routes 10 req/min per IP; failed sign-ins are also limited per sign-in identifier.

---

## Health

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | **public**. `{ status: "ok", checks: { database, redis, storage } }` |

## Auth

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/auth/register` **public** | `{ name, email, password }` | `201 AuthResponse` — account created and signed in |
| POST | `/auth/login` **public** | `{ email, password, deviceName? }` | `200 AuthResponse` |
| POST | `/auth/refresh` **public** | `{ refreshToken }` (web: `{}` + cookie) | `200 AuthTokens` (old refresh token is invalidated; reuse revokes the session family) |
| POST | `/auth/logout` | `{ refreshToken? }` (web: cookie) | `204` (web: cookie cleared) |
| GET | `/auth/sessions` | — | `SessionInfo[]` (current flagged) |
| DELETE | `/auth/sessions/:id` | — | `204` |
| POST | `/auth/sessions/revoke-others` | `{ refreshToken }` (web: cookie) | `204` |

`AuthResponse = { user: UserDto, tokens: { accessToken, refreshToken, accessTokenExpiresAt } }` — `refreshToken` is `null` for web clients (see *Web clients* below).

The email address is used only as a private sign-in identifier. `UserDto` does not expose it. Password policy: 10–128 chars. New accounts can create content immediately; password changes require an authenticated session.

## Users

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/users/me` | — | `UserDto` |
| PATCH | `/users/me` | `{ name?, avatarAssetId? }` | `UserDto` |
| POST | `/users/me/password` | `{ currentPassword, newPassword }` | `204` (other sessions revoked) |
| GET | `/users/me/preferences` | — | `UserPreferencesDto` |
| PATCH | `/users/me/preferences` | partial prefs | `UserPreferencesDto` |
| GET | `/users/me/storage` | — | `{ usedBytes }` |
| DELETE | `/users/me` | `{ password }` | `204` — account and owned content scheduled for deletion; sessions revoked |

## Child profiles

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/children` | — | `ChildDto[]` (owned + shared with me, with `myRole`) |
| POST | `/children` | `{ name, dateOfBirth, nickname?, description?, avatarAssetId? }` | `201 ChildDto` |
| GET | `/children/:id` | — | `ChildDto` |
| PATCH | `/children/:id` | partial | `ChildDto` (owner only) |
| DELETE | `/children/:id` | — | `204` soft delete (owner only) |
| GET | `/children/:id/home` | — | `HomeSummaryDto` (recent memories, memory of the day, month stats, suggestions) |

Child avatars use the media upload flow with `kind: PHOTO` and `purpose: "avatar"`.

## Media

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/media/uploads` | `{ childId, kind, mimeType, sizeBytes, fileName? }` | `201 { asset: MediaAssetDto, upload: { url, method: "PUT", headers, expiresAt } }` |
| POST | `/media/uploads/:assetId/complete` | — | `MediaAssetDto` (status `UPLOADED`) or `422 UPLOAD_VERIFICATION_FAILED` |
| GET | `/media/:assetId` | — | `MediaAssetDto` (with fresh signed `url`/`thumbnailUrl`) |
| GET | `/media/:assetId/download` | — | `{ url, expiresAt }` signed with `Content-Disposition: attachment` |
| DELETE | `/media/:assetId` | — | `204` (only unattached assets, or by owner) |
| GET | `/children/:childId/media` | `?kind=&cursor=&limit=` | `Paginated<GalleryItemDto>` (gallery) |

Allowed types (also in `packages/shared/src/constants.ts`):
- PHOTO: `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif` — max 50 MB
- VIDEO: `video/mp4`, `video/quicktime` — max 1 GB
- AUDIO: `audio/mp4`, `audio/x-m4a`, `audio/m4a`, `audio/aac`, `audio/mpeg`, `audio/wav`, `audio/x-wav`, `audio/webm` — max 200 MB

Signed URLs expire after 15 minutes (configurable). Clients must not cache them beyond expiry.

## Memories

| Method | Path | Body / Query | Response |
|---|---|---|---|
| GET | `/children/:childId/memories` | `?cursor&limit&type=photo\|video\|audio\|text&tag=<slug>&from=YYYY-MM-DD&to=YYYY-MM-DD` | `Paginated<MemorySummaryDto>` ordered by `occurredAt desc, id desc` |
| GET | `/children/:childId/memories/months` | — | `{ month: "YYYY-MM", count }[]` (month/year navigation) |
| POST | `/children/:childId/memories` | `CreateMemoryRequest` | `201 MemoryDto` |
| GET | `/memories/:id` | — | `MemoryDto` |
| PATCH | `/memories/:id` | `UpdateMemoryRequest` | `MemoryDto` |
| DELETE | `/memories/:id` | — | `204` (soft delete; media kept until cleanup) |
| POST | `/memories/:id/attachments` | `{ assetIds: string[] }` | `MemoryDto` |
| DELETE | `/memories/:id/attachments/:assetId` | — | `MemoryDto` |

`CreateMemoryRequest = { title?, story?, occurredAt, attachmentIds?: string[], tags?: string[], visibility?: "PRIVATE" | "SHARED", location?: { name, latitude?, longitude? } }`

A memory must have at least a title, a story, or one attachment. All `attachmentIds` must be assets of the same child, uploaded (`status ≠ PENDING/REJECTED`) and uploaded by the caller.

## Tags

| Method | Path | Response |
|---|---|---|
| GET | `/children/:childId/tags` | `{ suggested: string[], custom: TagDto[] }` |

Tags are created implicitly when used on a memory (normalised by slug).

## Letters

Letters to the child, optionally **sealed** until a date or an age. Today only the child's **owner** (who is also every letter's author) can list, read, write, edit or delete letters; anyone else gets `404`.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/children/:childId/letters` | — | `LetterSummaryDto[]` ordered by `writtenAt desc, createdAt desc` (unpaginated, capped at 500) |
| POST | `/children/:childId/letters` | `CreateLetterRequest` | `201 LetterDto` |
| GET | `/letters/:id` | — | `LetterDto` |
| PATCH | `/letters/:id` | `UpdateLetterRequest` (partial) | `LetterDto` |
| DELETE | `/letters/:id` | — | `204` (soft delete; attachment links and media kept) |

```ts
CreateLetterRequest = { title, content, writtenAt?: "YYYY-MM-DD", category?: string | null,
                        unlock?: LetterUnlockInput, attachmentIds?: string[] }
LetterUnlockInput   = { type: "NONE" } | { type: "DATE", date: "YYYY-MM-DD" } | { type: "AGE", age: number }
LetterUnlockDto     = { type, date: string | null, age: number | null, opensOn: string | null }
LetterSummaryDto    = { id, childId, title, category, writtenAt, unlock, sealed, excerpt: string | null,
                        attachmentCount, createdAt, updatedAt }
LetterDto           = LetterSummaryDto − excerpt + { content, attachments: MediaAssetDto[], author: { id, name }, canEdit }
```

**Fields**
- `title`: trimmed, 1–140 characters (`LETTER_TITLE_MAX`). `content`: trimmed, 1–50,000 characters (`LETTER_CONTENT_MAX`). On `PATCH`, `null` is not accepted for either.
- `writtenAt`: defaults to today; may not be later than tomorrow (same time-zone allowance as memories) or before 1900.
- `category`: optional, trimmed, ≤ 40 characters; blank → `null`. Suggestions: `SUGGESTED_LETTER_CATEGORIES`.
- `attachmentIds`: ≤ 10 (`LETTER_MAX_ATTACHMENTS`) photos, videos or recordings — the same rule as memories (assets of the same child, uploaded by the caller, not `PENDING`/`REJECTED`, not deleted; otherwise `422 INVALID_ATTACHMENT`). On `PATCH`, when present it **replaces** the ordered list; files removed from a letter get a fresh 24 h grace period before the cleanup job considers them.
- `unlock`: defaults to `NONE`. On `PATCH`, when present it **replaces** the unlock.

**Sealing and unlock (server-decided)**
- "Today" is the **server's** calendar date (`todayIsoDate()` in the server process's time zone — UTC in our containers). Clients never decide whether a letter is open.
- `DATE`: `date` must be a real calendar date, strictly after today and at most 100 years ahead.
- `AGE`: `age` must be an integer greater than the child's current age in whole years and ≤ 100 (`LETTER_UNLOCK_MAX_AGE`). Before the birth any age from 0 is allowed. It opens on that birthday (`birthdayAtAge`; a 29 Feb birthday opens on 28 Feb in non-leap years).
- `opensOn` is resolved **at read time**: for `AGE` letters it is always computed from the child's *current* date of birth, so correcting the date of birth moves the date (the stored `unlockDate` column is kept in step for indexing).
- `sealed = opensOn !== null && opensOn > today`. A letter opens on `opensOn` itself.
- Lists: `excerpt` (first ~200 characters, whitespace collapsed) is **`null` for every sealed letter**, whoever is asking.
- `GET /letters/:id` returns the full `content` and attachments to the owner even while sealed: the app shows a sealed envelope and only fetches/reveals the letter when the parent chooses "Read it now".
- Moving from `NONE` to a seal records `sealedAt`; changing only the date/age keeps the original `sealedAt`; setting `NONE` clears it (internal, not in the DTO).
- Invalid unlocks return `422 INVALID_UNLOCK` with a friendly message (e.g. "Your child is already 6 — please choose an age they haven't reached yet."). An unknown `type` or extra properties are shape errors: `400 VALIDATION_FAILED`.

**Errors**: `404 LETTER_NOT_FOUND` (missing, deleted, or not yours), `404 CHILD_NOT_FOUND` on the child-scoped routes, `422 INVALID_UNLOCK`, `422 INVALID_ATTACHMENT`, `400 VALIDATION_FAILED`.

## Implementation notes (Phases 2–3)

Details below clarify the current API contract.

**HTTP status per error code**

| Status | Codes |
|---|---|
| 400 | `VALIDATION_FAILED` (with `details`) |
| 401 | `UNAUTHENTICATED`, `INVALID_CREDENTIALS` (also wrong password on `POST /users/me/password` and `DELETE /users/me`), `INVALID_REFRESH_TOKEN` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND`, `CHILD_NOT_FOUND`, `MEMORY_NOT_FOUND`, `MEDIA_NOT_FOUND`, `LETTER_NOT_FOUND` |
| 409 | `ACCOUNT_ALREADY_EXISTS`, `UPLOAD_NOT_FOUND_IN_STORAGE` (complete called before the PUT finished — retry the PUT), `CONFLICT` (e.g. a non-owner deleting media that is attached to a memory or letter) |
| 413 | `FILE_TOO_LARGE` |
| 415 | `UNSUPPORTED_MEDIA_TYPE` |
| 422 | `UPLOAD_VERIFICATION_FAILED`, `MEMORY_EMPTY`, `INVALID_ATTACHMENT`, `INVALID_UNLOCK` |
| 429 | `RATE_LIMITED` |
| 500 | `INTERNAL_ERROR` |

Malformed ids in the path (not a UUID) return `400 VALIDATION_FAILED`.

**Auth**
- `SessionInfo.id` is the session *family* id: stable across refreshes for one signed-in device. Use it with `DELETE /auth/sessions/:id`.
- `POST /auth/logout` always ends the caller's current session; `refreshToken` in the body is optional (if given and it belongs to another of the caller's sessions, that one is ended too).
- After 10 failed sign-ins for one sign-in identifier within 15 minutes, `POST /auth/login` returns `429` for that account.

**Web clients (browser)**
- Send `X-Client: web` (`WEB_CLIENT_HEADER`/`WEB_CLIENT_VALUE` in shared) on every request, and use `credentials: 'include'` for `/auth/*` calls.
- `register`, `login` and `refresh` then return `tokens.refreshToken: null` and set the refresh token as a cookie: `lm_rt=<token>; HttpOnly; SameSite=Strict; Path=/api/v1/auth; Max-Age=<REFRESH_TOKEN_TTL_DAYS × 86400>` plus `Secure` when `COOKIE_SECURE` is on (default: production only). Keep the access token in memory only.
- `refresh`, `logout` and `sessions/revoke-others` read the token from `lm_rt` when the body has none. A body `refreshToken` still wins if present. Rotation and reuse detection are unchanged. A rejected or missing cookie returns `401 INVALID_REFRESH_TOKEN` and clears the cookie (`Max-Age=0`). `logout` always clears it.
- The cookie is **ignored** without `X-Client: web`. Native clients (no header) behave exactly as before: tokens in the body, no cookies, and a missing body `refreshToken` is `400 VALIDATION_FAILED`.
- The web app's origin must be listed in `CORS_ORIGINS` and be *same-site* with the API (e.g. `app.example.com` + `api.example.com`, or `localhost:8081` + `localhost:4000`), otherwise browsers will not send the SameSite=Strict cookie. CORS allows credentials and the headers `Authorization`, `Content-Type`, `X-Client`, `X-Request-Id`.

**Media**
- `POST /media/uploads` also accepts optional `purpose: "memory" | "avatar"`; `avatar` requires `kind: PHOTO`.
- `mimeType` parameters are ignored (`audio/webm;codecs=opus` → `audio/webm`). `audio/webm` must be real WebM (EBML header with DocType `webm`). Generic Matroska is refused. WebM recordings often carry no duration, so `durationMs` may stay `null`.
- The client must send exactly the `upload.headers` returned (`Content-Type`, `Content-Length`); both are part of the signature, so a different type or size is refused by storage with `403`.
- `complete` returns `UPLOADED`; processing happens in the background (`PROCESSING` → `READY`, or `FAILED` after retries). HEIC/HEIF that the server cannot decode is kept and marked `READY` with `thumbnailUrl: null`. Video/audio `durationMs` and video thumbnails are filled in when the server has `ffprobe`/`ffmpeg`.
- `GET /media/:id` for a rejected upload returns the asset with `status: "REJECTED"` and `url: null`.
- Avatars (`avatarAssetId` on `POST/PATCH /children` and `PATCH /users/me`) must be the caller's own verified photo. Because every media asset belongs to a child, upload a **user** avatar under one of your children, and upload a **child** avatar after creating the child, then `PATCH /children/:id`.
- Unattached uploads (never used, removed from a memory or letter, or deleted) are purged by an hourly job once untouched for 24 hours. Media linked to any memory or letter (including soft-deleted ones, which stay recoverable) and avatars are kept.
- Gallery `kind` filter accepts `PHOTO|VIDEO|AUDIO` (case-insensitive).

**Memories**
- `title`/`story` are trimmed; blank strings count as empty. On `PATCH`, `null` clears a field.
- `occurredAt` may not be later than tomorrow (UTC) — room for time zones, but no future memories.
- Removing the last attachment from a memory with no title or story returns `422 MEMORY_EMPTY` (delete the memory instead).
- Deleting a memory is a soft delete; its attachment links and media assets are kept.

**Children & home**
- `dateOfBirth` may be up to ~300 days in the future (expecting parents).
- Home uses the caller's preference `timezone` (default `UTC`) to decide "today" and the current month.
- `memoryOfTheDay.label` examples: `"On this day, 2 years ago"`, `"3 months ago today"`, `"A moment from 3 Mar 2026"`.

---

## Later phases (designed, not yet implemented)

| Area | Endpoints |
|---|---|
| Albums (P4) | `GET/POST /children/:childId/albums`, `GET/PATCH/DELETE /albums/:id`, `POST /albums/:id/memories`, `DELETE /albums/:id/memories/:memoryId` |
| Milestones (P4) | `GET/POST /children/:childId/milestones`, `PATCH/DELETE /milestones/:id` |
| Search (P4) | `GET /children/:childId/search?q=&type=&tag=` |
| On this day (P5) | `GET /children/:childId/on-this-day` |
| Family (P6) | `POST /children/:childId/invitations`, `POST /invitations/accept`, `DELETE /invitations/:id`, `GET /children/:childId/members`, `PATCH/DELETE /members/:id`, `PUT /memories/:id/shares` |
| AI (P7) | `POST /ai/memory-writer`, `POST /ai/transcriptions`, `POST /ai/recaps`, `GET /ai/jobs/:id` |
| Notifications (P6–8) | `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all` |
| Export (P8) | `POST /exports`, `GET /exports/:id` |
