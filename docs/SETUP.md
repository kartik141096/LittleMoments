# Local setup

## Prerequisites

- Node.js 20+ (developed on Node 22–26) and npm 10+
- Docker Desktop
- For the app: the **Expo Go** app on a phone, or Xcode (iOS Simulator) / Android Studio (emulator)

## 1. Install

```bash
npm install
npm run build:shared
```

## 2. Start infrastructure

```bash
npm run infra:up
docker compose ps
```

| Service | Host port | Notes |
|---|---|---|
| PostgreSQL 16 | `5433` | user `moments`, db `little_moments` |
| Redis 7 | `6380` | queues, rate limits, cache |
| SeaweedFS S3 | `8333` | S3-compatible storage; dev keys in `infrastructure/docker/seaweedfs/s3.json` |
| HTTPS gateway (Caddy) | `8443` | secure web app address for browsers (voice notes need HTTPS) |

Ports avoid the defaults (5432/6379/3000) so they don't clash with other local projects.

> MinIO's container images are no longer published on Docker Hub, so SeaweedFS's S3 gateway is used for local development. Any S3-compatible provider (AWS S3, Cloudflare R2, Backblaze B2) works in production through the same `StorageProvider`.

## 3. Backend

```bash
cp apps/backend/.env.example apps/backend/.env    # then review values
npm run db:migrate -w @little-moments/backend
npm run backend:dev                               # http://localhost:4000/api/v1/health
```

See [apps/backend/README.md](../apps/backend/README.md) for tests and worker mode.

## 4. Mobile app

```bash
cp apps/mobile/.env.example apps/mobile/.env
npm run mobile:start
```

### Running on a physical phone

A phone can't reach `localhost` on your computer. Find your computer's LAN IP (`ipconfig getifaddr en0` on macOS) and set:

- `apps/mobile/.env` → `EXPO_PUBLIC_API_URL=http://<LAN-IP>:4000/api/v1`
- `apps/backend/.env` → `S3_PUBLIC_ENDPOINT=http://<LAN-IP>:8333` (so signed upload/download URLs are reachable from the phone)

Restart both after changing env values.

## 5. Web app (laptops and PCs)

The web app is the same codebase (Expo + React Native Web), with a desktop layout above 960 px: a glass sidebar instead of the bottom tab bar, a centred content column and a wider gallery grid.

```bash
npm run mobile:start        # the same dev server also serves the web app
```

Open the **secure address** in Chrome, Edge, Safari or Firefox:

- From any computer on the Wi-Fi: **https://<LAN-IP>:8443**
- On this computer: **https://localhost:8443**

The `https` service in Docker Compose (Caddy) is a local HTTPS gateway that serves the web app, the API (`/api/*`) and media storage from that one origin. Browsers only allow the microphone (voice notes) on secure pages, so HTTPS is needed for recording. The certificate comes from Caddy's local CA, so each browser shows a one-time warning: choose **Advanced → Proceed**. Phones (Expo Go) keep using plain `http://<LAN-IP>:4000` / `:8333`, so nothing changes for them.

The plain address **http://<LAN-IP>:8081** also works for everything except voice recording.

### When this computer's LAN address changes

Wi-Fi routers often hand out a new address. Update every setting in one step, then restart the gateway, API and Expo:

```bash
npm run lan-ip                 # auto-detects; or: npm run lan-ip -- 192.168.1.20
docker compose up -d https
```

Notes:

- The web app talks to the API on the origin it was loaded from (HTTPS gateway) or on port 4000 of the same host (plain HTTP), so the httpOnly `SameSite=Strict` refresh cookie stays same-site. Add any other origin to `CORS_ORIGINS` in `apps/backend/.env`.
- Signed media URLs are made for the address each client used: browsers coming through the HTTPS gateway get URLs on that same origin (only origins listed in `CORS_ORIGINS`); phones and plain-HTTP browsers get `S3_PUBLIC_ENDPOINT`.
- Nothing sensitive is stored in the browser: the access token lives in memory, the refresh token is an httpOnly cookie (see [SECURITY.md](SECURITY.md)).
- Production web builds: `npx expo export --platform web` in `apps/mobile`, host the `dist/` folder, and set `EXPO_PUBLIC_WEB_API_URL` to the API's public URL (same site as the web app). Restrict the storage bucket's CORS to the web app's origin (SeaweedFS dev allows all origins).
- Desktop differences: no camera capture (pick files instead); voice notes record as AAC/MP4 where the browser supports it (Chrome, Edge, Safari) and WebM in Firefox (WebM voice notes may not play in the iPhone app); downloads save through the browser.

## 6. Typical development loop

1. Register in the app and create your child's profile.
2. Create your child's profile → capture a memory.
3. Inspect data with `npm run db:studio -w @little-moments/backend`.

## Resetting local data

```bash
docker compose down -v     # removes Postgres, Redis and storage volumes
```
