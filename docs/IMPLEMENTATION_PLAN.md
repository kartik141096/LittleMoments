# Little Moments — Implementation Plan

> "Every little moment, preserved for a lifetime."

This is the living plan for the project. Each phase is marked with its real status.
A feature is only marked **Done** when it is implemented end-to-end (API + app) and covered by tests.

Status legend: **Done** · **In progress** · **Planned** · **Deferred** (deliberately out of MVP)

---

## Guiding principles

1. **Capture in seconds.** The capture flow is the product. Everything else serves revisiting.
2. **Private by default.** Every memory is `PRIVATE` unless the owner explicitly shares it. Every read is authorised on the backend.
3. **Never lose a memory.** Media uploads are resumable/retryable; deletes are soft; storage is abstracted; full export is a first-class feature.
4. **A journal, not a dashboard.** Warm, calm, typographic. Few buttons. Meaningful empty states.
5. **AI is optional and consent-based.** Only content the parent explicitly selects is ever sent to an AI provider, and nothing is saved without confirmation.
6. **Runnable at every milestone.** Each phase ends with `docker compose up` + the app working against the real backend — no mocks standing in for production features.

---

## Repository layout

```
little-moments/
├── apps/
│   ├── backend/          NestJS 11 + Prisma 6 + BullMQ (REST, /api/v1)
│   └── mobile/           Expo (React Native) + Expo Router + TypeScript
├── packages/
│   └── shared/           Shared TypeScript types, enums, constants, pure utilities
├── infrastructure/
│   └── docker/           Dockerfiles, SeaweedFS S3 config
├── docs/                 Architecture, API, database, design system, security, setup
├── docker-compose.yml    Local Postgres, Redis and SeaweedFS (S3)
└── package.json          npm workspaces root
```

npm workspaces are used (no extra tooling required). Docker Compose provides every infrastructure dependency locally.

---

## Phases

### Phase 1 — Product architecture · **Done**
- [x] Product & application architecture — [ARCHITECTURE.md](ARCHITECTURE.md)
- [x] Database architecture — [DATABASE.md](DATABASE.md) + `apps/backend/prisma/schema.prisma`
- [x] API architecture — [API.md](API.md)
- [x] Navigation architecture — [ARCHITECTURE.md § Navigation](ARCHITECTURE.md#navigation)
- [x] UI design system — [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)
- [x] Security strategy — [SECURITY.md](SECURITY.md)
- [x] Development roadmap — this document

### Phase 2 — Foundation · **In progress**
- Monorepo (npm workspaces), shared package, Docker Compose (Postgres, Redis, SeaweedFS S3)
- NestJS app: config validation, Prisma, global validation pipe, error filter, Helmet, CORS, rate limiting, health check, structured logging with redaction
- Full Prisma schema + initial migration (covers all phases so later phases do not need disruptive migrations)
- Authentication: register and login with a private sign-in identifier, logout, refresh-token rotation with reuse detection, change password, sessions list/revoke, account deletion
- Mobile: Expo Router, fonts, design tokens, component library, auth flow, secure token storage, API client with refresh handling, TanStack Query

### Phase 3 — Core product · **In progress**
- Child profiles (CRUD, photo, age calculation; multi-child ready)
- Onboarding (intro + child profile creation)
- Home ("journal opening"): greeting, age, quick capture, memory of the day, recent memories, monthly overview, gentle suggestions
- Memory creation: title, story, date, multiple attachments (photo, video, audio), in-app audio recording (start/pause/resume/stop/playback/delete), tags, optional location (explicit, never automatic), visibility (Private default)
- Media uploads: pre-signed PUT to S3-compatible storage, server-side verification (size + file signature), per-file progress, retry, BullMQ processing (thumbnails, metadata)
- Timeline: grouped by month/year, filters (type, tag), cursor pagination, month jump
- Memory detail: all attachments, edit, delete, add/remove attachments, download via signed URL
- Gallery: grid of media across memories, filters, date grouping
- Tags: suggested + custom

### Phase 4 — Organisation · Planned
- Albums (many-to-many with memories; deleting an album never deletes memories), slideshow
- Milestones (categories: Firsts, Growth, Celebrations, Learning, Custom; mark complete; never presented as medical/developmental guidance)
- Search (Postgres full-text across title, description, tags, album names, milestone titles, transcripts) + filters

### Phase 5 — Emotional features · **In progress**
- Letters to my child; sealing with unlock date / unlock age; backend-enforced unlock — **backend done** (`/children/:childId/letters`, `/letters/:id`; server-time sealing, AGE resolved from the current DOB, excerpts hidden while sealed, media cleanup + account purge aware of letters; unit + e2e tests)
- "On this day" memory anniversaries — planned

### Phase 6 — Collaboration · Planned
- Family invitations (expiring, revocable, hashed token)
- Roles (Owner / Contributor / Viewer) + granular permissions; per-memory sharing; per-album access
- Note: the data model and the central `AccessService` are built in Phase 2–3 so sharing slots in without rewrites.

### Phase 7 — AI · Planned
- Provider abstraction (`AiProvider` interface; configured by env)
- AI memory writer (rewrite, never invents facts, never auto-saves)
- Audio transcription (editable, searchable)
- Monthly recap from explicitly selected memories
- Global AI consent toggle; per-request explicit selection

### Phase 8 — Advanced · Planned
- Yearly memory book (digital preview first; PDF generation later)
- Growth photo comparison (side-by-side, no biometric analysis)
- Full data export (ZIP of media + JSON/HTML metadata) via background job

### Phase 9 — Quality · Planned
- Security test pass (authz matrix tests, rate limits, headers), performance (indexes, query plans, list virtualisation), UI refinement, documentation completion

---

## Explicitly not in MVP (documented, not hidden)
- Social login (Apple/Google) — architecture allows adding an `AuthIdentity` table later
- Push notifications delivery (infrastructure + preferences are modelled; Expo push delivery in a later phase)
- Client-side end-to-end encryption of media (evaluated in [SECURITY.md](SECURITY.md); infrastructure encryption at rest used instead)
- Print-on-demand books
- Payment / subscription plans

---

## Definition of done (per feature)
1. API endpoint(s) with DTO validation and backend authorisation
2. Service-level tests including an authorisation test (another user cannot access it)
3. Mobile screen with loading, empty and error states
4. No placeholder buttons — if an action is not built yet, it is not shown
5. Documented in [API.md](API.md) if it adds or changes endpoints
