# Architecture

## 1. Product architecture

Little Moments is a **private memory journal** a parent builds for their child. The core objects:

| Concept | What it is | Belongs to |
|---|---|---|
| **Account (User)** | A parent or a trusted family member | — |
| **Child profile** | The person the journal is about. An account can own several | Owner user |
| **Memory** | A moment: optional title, story, date it happened, 0..n attachments, tags, visibility | Child |
| **Media asset** | One stored file (photo, video, audio) + its thumbnail/metadata | Child (uploaded by a user) |
| **Album** | A curated collection of memories (many-to-many) | Child |
| **Milestone** | A notable "first" or event, optionally linked to memories | Child |
| **Letter** | A letter to the child, optionally sealed until a date or age | Child (author user) |
| **Family member** | A user granted a role on a child's journal | Child |

Everything hangs off a **child profile**. Ownership is checked through the child: a user can act on a resource if they own the child or hold a family membership with the required permission. This single rule is implemented once in `AccessService` and reused by every module.

## 2. System architecture

```
┌──────────────────────┐        HTTPS (JSON, Bearer JWT)        ┌──────────────────────────┐
│  Mobile app (Expo)   │ ─────────────────────────────────────▶ │  NestJS API  /api/v1     │
│  React Native, TS    │                                        │  Controllers → Services  │
│  TanStack Query      │ ◀───────────── signed URLs ─────────── │  AccessService (authz)   │
│  Zustand (UI/auth/   │                                        │  Prisma ──▶ PostgreSQL   │
│   upload state)      │                                        │  BullMQ ──▶ Redis        │
└─────────┬────────────┘                                        └──────┬──────────┬────────┘
          │ PUT (pre-signed, expiring)                                 │          │
          ▼                                                            ▼          ▼
┌──────────────────────────┐                             ┌──────────────────┐
│ S3-compatible storage     │ ◀───── Head/Get/Put ─────── │ Worker processors │
│ (SeaweedFS locally, S3/R2 in │                             │ thumbnails, meta, │
│  production) private bucket│                            │ cleanup, AI, export│
└──────────────────────────┘                             └──────────────────┘
```

- **API and worker** run from the same codebase. In development they run in one process; in production the worker can be started separately (`WORKER_MODE=worker`) to scale independently.
- **PostgreSQL** is the system of record. **Redis** is used for BullMQ queues, rate-limit counters and short-lived cache — never as permanent storage.
- **Object storage** holds every binary. The bucket is private; clients only ever receive short-lived signed URLs after an authorisation check.

## 3. Backend modules (NestJS)

| Module | Responsibility | Phase |
|---|---|---|
| `ConfigModule` | Env validation (zod), typed config | 2 |
| `PrismaModule` | Prisma client lifecycle | 2 |
| `HealthModule` | `/health` (DB, Redis, storage) | 2 |
| `AuthModule` | Register, login, refresh rotation, logout, sessions | 2 |
| `UsersModule` | Profile, change password, delete account, preferences | 2 |
| `AccessModule` | Central authorisation (`AccessService`) | 2 |
| `StorageModule` | `StorageProvider` abstraction + S3 implementation | 3 |
| `MediaModule` | Upload authorisation, confirmation, signed access URLs, processing jobs | 3 |
| `ChildProfilesModule` | Child CRUD, age | 3 |
| `MemoriesModule` | Memory CRUD, attachments, timeline, filters, home summary | 3 |
| `TagsModule` | Suggested + custom tags | 3 |
| `QueueModule` | BullMQ connection + queues | 3 |
| `AlbumsModule`, `MilestonesModule`, `SearchModule` | | 4 |
| `LettersModule` | Letters + sealed unlock | 5 |
| `FamilyModule` | Invitations, members, permissions | 6 |
| `AiModule` | Provider abstraction, writer, transcription, recap | 7 |
| `ExportModule`, `BooksModule` | | 8 |
| `NotificationsModule` | Preferences, in-app notifications, scheduled reminders | 6–8 |

Each module has controllers (thin), services (business logic + authorisation via `AccessService`), DTOs validated by `class-validator`, and tests.

Cross-cutting:
- Global `ValidationPipe` (whitelist, forbidNonWhitelisted, transform)
- Global exception filter → `{ error: { code, message } }`; never leaks stack traces or Prisma messages
- `JwtAuthGuard` global, `@Public()` to opt out
- `ThrottlerGuard` (Redis-backed) with stricter limits on auth routes
- Helmet security headers, explicit CORS allow-list
- Pino logger with redaction of `authorization`, `password`, `token`, `refreshToken`, `code`, signed URL query strings

## 4. Mobile application architecture

- **Expo Router** file-based navigation; typed routes.
- **Server state:** TanStack Query (caching, pagination via `useInfiniteQuery`, optimistic updates where safe).
- **Client state:** Zustand stores, each with one responsibility:
  - `authStore` — session status, tokens kept in `expo-secure-store` (never AsyncStorage)
  - `uploadStore` — per-file upload state (queued / uploading % / failed / done), retry
  - `uiStore` — toasts, active child
- **API client:** a small `fetch` wrapper — attaches the access token, refreshes once on `401` (single-flight), normalises errors into `ApiError`, never logs bodies.
- **Media:** `expo-image-picker` (photos/videos, explicit permission), `expo-audio` (recording + playback), `expo-video` (playback), `expo-image` (cached thumbnails), `expo-location` (only when the user taps "Add location").
- **Design system:** `src/theme` tokens + `src/components` primitives. Screens only compose primitives.

```
apps/mobile/
├── app/                   Expo Router routes
│   ├── (auth)/            welcome, login, register
│   ├── (onboarding)/      intro, child-profile
│   ├── (tabs)/            home, timeline, capture, letters, profile
│   ├── memory/[id].tsx    memory detail
│   ├── memory/edit/[id]   edit memory
│   └── gallery.tsx
└── src/
    ├── api/               client, endpoints, query keys
    ├── components/        design-system components
    ├── features/          feature hooks & screen sections (memories, children, auth, uploads)
    ├── stores/            zustand stores
    ├── theme/             colours, typography, spacing, radii, shadows
    └── utils/
```

## Navigation

```
Root
├── (auth)  — shown when signed out
│   welcome → register
│   welcome → login
├── (onboarding) — signed in, no child profile yet
│   intro (4 gentle cards) → child-profile
└── (tabs) — signed in with a child
    ├── Home       journal-style home; links to Gallery, a memory, Timeline
    ├── Timeline   chronological memories, filters, month jump, search entry
    ├── Capture    (centre, prominent) — opens the capture sheet: Photo · Video · Audio · Write
    ├── Letters    letters to the child (Phase 5)
    └── Profile    account, child profiles, storage, privacy, notifications, security, support
  Stack screens above tabs: memory/[id], memory/edit/[id], gallery, child/[id]/edit, settings/*
```

The Capture tab button does not navigate to an empty tab: it opens the capture flow modally, so the user is always one tap from creating a memory.

## 5. Media pipeline

1. `POST /media/uploads` with `{ childId, kind, mimeType, sizeBytes, fileName }` → backend checks access (`memory:create`), mime allow-list and per-file size limit; creates `MediaAsset(status=PENDING)`; returns a pre-signed `PUT` URL (10 min) bound to content-type and content-length.
2. Client `PUT`s the file directly to storage, reporting progress.
3. `POST /media/uploads/:id/complete` → backend `HEAD`s the object (size must match), reads the first bytes and verifies the **file signature** (magic bytes) matches an allowed type; on mismatch the object is deleted and the asset marked `REJECTED`.
4. Asset → `UPLOADED`; a `media.process` job is enqueued (idempotent by asset id).
5. Worker: images → thumbnail (WebP, 480px) + dimensions via `sharp` (HEIC handled where libvips supports it); video/audio → duration via `ffprobe` when available; status → `READY` (or `FAILED` with retry/backoff).
6. The asset is attached to a memory when the memory is created/updated with `attachmentIds`. Orphaned `PENDING`/unattached assets are cleaned up by a scheduled job after 24h.

The client never needs the asset to be `READY` to save a memory — processing happens in the background and the UI shows a gentle "preparing" state on thumbnails.

## 6. Data flow for "save memory"

```
Capture screen ──▶ uploadStore: for each local file → request → PUT (progress) → complete
                   (failed files can be retried individually; memory can't be saved until
                    all chosen files are uploaded or removed)
              ──▶ POST /memories { childId, title?, story?, occurredAt, attachmentIds[], tags[], visibility, location? }
              ──▶ invalidate timeline/home queries ──▶ gentle confirmation toast
```

## 7. Configuration & environments

All configuration is via environment variables, validated at boot (the app refuses to start with invalid config). See `apps/backend/.env.example` and `apps/mobile/.env.example`.
