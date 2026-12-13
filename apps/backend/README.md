# Little Moments — backend

NestJS 11 API (`/api/v1`) and background worker for Little Moments, backed by PostgreSQL (Prisma 6),
Redis (BullMQ, rate limits) and S3-compatible object storage. The contract lives in
[`docs/API.md`](../../docs/API.md); shared types come from `@little-moments/shared`.

## Prerequisites

- Node 22+ (developed on Node 26), npm 11
- Local infrastructure from the repository root: `docker compose up -d`
  (Postgres :5433, Redis :6380, SeaweedFS S3 :8333)
- Optional: `ffmpeg`/`ffprobe` on `PATH` for video/audio duration and video poster thumbnails
  (without them, videos/recordings still become `READY`, just without duration/poster).

## Setup

```bash
# from the repository root
npm install
npm run build -w @little-moments/shared
cp apps/backend/.env.example apps/backend/.env     # then fill in secrets (see comments in the file)
npm run db:generate -w @little-moments/backend
npm run db:deploy  -w @little-moments/backend       # or db:migrate while changing the schema
```

For a phone on the same Wi-Fi, set `S3_PUBLIC_ENDPOINT=http://<your-LAN-IP>:8333` so signed
upload/download URLs point somewhere the phone can reach (the server keeps using `S3_ENDPOINT`).
With `S3_AUTO_CREATE_BUCKET=true` (development only) the private bucket is created on boot.

## Run

```bash
npm run start:dev -w @little-moments/backend   # watch mode, http://localhost:4000/api/v1
npm run build -w @little-moments/backend && npm run start -w @little-moments/backend
curl http://localhost:4000/api/v1/health
```

`WORKER_MODE` controls what a process runs: `all` (default: API + queue workers), `api` (HTTP only)
or `worker` (queue processors only, no HTTP server).

## Test

```bash
npm test -w @little-moments/backend           # unit tests (no infrastructure needed)
npm run test:e2e -w @little-moments/backend   # e2e against the real Postgres/Redis/SeaweedFS
npm run typecheck -w @little-moments/backend
```

E2E tests use `.env.test`: a separate database `little_moments_test` (create once with
`docker compose exec postgres createdb -U moments little_moments_test`), a separate bucket
(`little-moments-media-test`, auto-created) and a separate Redis key prefix (`lmtest`). The global
setup applies migrations and truncates the test database before each run; it refuses to run against
any other database.

## Database scripts

| Script | What it does |
|---|---|
| `db:migrate` | `prisma migrate dev` — create/apply migrations while developing |
| `db:deploy` | `prisma migrate deploy` — apply committed migrations (CI/production) |
| `db:generate` | regenerate the Prisma client |
| `db:studio` | open Prisma Studio |

## Docker

```bash
docker build -f infrastructure/docker/backend.Dockerfile -t little-moments-backend .
docker build -f infrastructure/docker/backend.Dockerfile --target migrate -t little-moments-migrate .
```

The runtime image runs as the non-root `node` user, includes `ffmpeg`/`ffprobe`, and exposes a
health check on `/api/v1/health`.

## Layout

```
src/
  config/      env validation (zod) — the app refuses to boot with invalid config
  common/      error shape + filter, validation pipe, cursor, dates, logging (redaction)
  auth/        register/login/refresh rotation/sessions, guards, scrypt hashing
  users/       profile, password, preferences, storage usage, account deletion + purge worker
  access/      AccessService — the single place authorisation is decided (404, never 403, when hidden)
  storage/     StorageProvider interface + S3 implementation + signed-URL DTO helpers
  media/       upload request/verify (magic bytes), processing worker, cleanup, gallery
  children/    child profiles + home summary
  memories/    memories, attachments, timeline (keyset pagination), month counts
  letters/     letters to the child, sealed by date/age (server-time unlock, isSealedFor)
  tags/        suggested + custom tags
  health/      /health
test/          e2e suites + helpers
```

## Security notes

- Access tokens: HS256 JWT, 15 min, `iss`/`aud` checked, claims `sub` + `sid` only; the session is
  checked on every request, so logout/revocation is immediate.
- Refresh tokens: 256-bit random, stored as SHA-256, rotated on each use; presenting a rotated token
  again revokes the whole session family.
- Passwords: scrypt (N=2^15, r=8, p=1), parameters stored with the hash.
- Uploads: allow-listed MIME types, size + type signed into the presigned PUT, server-side `HEAD`
  size check and magic-byte verification; mismatches are deleted and marked `REJECTED`.
- Logs never contain tokens, passwords, codes, signed URLs, query strings or memory/letter content.
