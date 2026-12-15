# Little Moments — mobile app

Expo (SDK 58) + React Native 0.88 + Expo Router (typed routes) + TypeScript (strict).
The app talks to the NestJS API in `apps/backend` — there is no mock data or fake backend.

## Prerequisites

- Node 20+ (repo is tested with Node 26 / npm 11) — install from the **repo root**: `npm install`
- The backend running (see `apps/backend` and the root `docker-compose.yml` for Postgres, Redis
  and SeaweedFS S3)
- iOS Simulator (Xcode) and/or an Android emulator, or a physical phone

## Environment

Copy `.env.example` to `.env` in this folder:

| Variable | Default | Notes |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | `http://localhost:4000/api/v1` | Must include `/api/v1`. |
| `EXPO_PUBLIC_ANDROID_DOWNLOAD_URL` | empty | Direct link to the `.apk`, shown on the "Get the app" screen. |
| `EXPO_PUBLIC_IOS_DOWNLOAD_URL` | empty | iPhone install link (EAS install page or TestFlight), shown on the same screen. |

- **iOS Simulator:** `localhost` works.
- **Android emulator:** use `http://10.0.2.2:4000/api/v1`.
- **Physical phone:** use your computer's LAN IP, e.g. `http://192.168.1.23:4000/api/v1`
  (phone and computer on the same Wi-Fi). Uploads go **directly to the pre-signed storage URL**
  returned by the API, so the backend's S3 public endpoint (SeaweedFS) must also be advertised on
  your LAN IP, not `localhost` — otherwise uploads fail from the phone even though the API works.

`EXPO_PUBLIC_*` values are inlined at bundle time — restart `expo start` after changing `.env`.

## Running

All native modules used are Expo SDK modules, so Expo Go (SDK 58) may work for a quick look, but the
custom permission strings in `app.json` only apply to a **development build**, which is the
recommended way to run the app:

```bash
cd apps/mobile
npx expo run:ios        # builds & installs a dev client on the simulator (needs Xcode)
npx expo run:android    # needs Android Studio / SDK
npm start               # = expo start (dev server) for an already-installed dev build
```

Or build a dev client in the cloud with `npx eas-cli@latest build --profile development`.

## Installable builds (Get the app)

The **Get the app** screen (`/get-app`) offers an Android APK and an iPhone install link. It opens from
Profile → Phone app and, in the browser, from the Welcome screen, and works without signing in. Each
button reads its link from the env values above; a platform with no link shows "Not available yet".

1. **Set the API address the build will use.** `EXPO_PUBLIC_API_URL` is baked into the build. A LAN IP
   only works on the same Wi-Fi; for anyone else it must be a public HTTPS API. EAS does not upload
   the git-ignored `.env`, so set it with `npx eas-cli@latest env:create` (or an `env` block in `eas.json`).
   The project is linked to EAS, and the `preview` environment holds `EXPO_PUBLIC_API_URL`. Point it
   at the production server over HTTPS (`https://<server IP>/api/v1`, see docs/DEPLOY.md). Plain
   `http://` is blocked on Android because cleartext traffic is not enabled; to test against a LAN
   `http://` address, temporarily add `expo-build-properties` → `android.usesCleartextTraffic: true`
   to `app.json` and never ship that.
2. **Android APK** (needs a free Expo account; no Android Studio):
   ```bash
   npx eas-cli@latest build --platform android --profile preview
   ```
   EAS prints an `.apk` link when it finishes. Use it, or upload the file somewhere you control, as
   `EXPO_PUBLIC_ANDROID_DOWNLOAD_URL`.
3. **iPhone** (needs a paid Apple Developer account). iPhones cannot install a downloaded `.ipa` directly:
   - Ad hoc: `npx eas-cli@latest device:create` for each tester's iPhone, then
     `npx eas-cli@latest build --platform ios --profile preview`. Use the install page link EAS gives.
   - Or TestFlight: `npx eas-cli@latest build --platform ios --profile production` then
     `npx eas-cli@latest submit --platform ios`, and use the TestFlight public link.
4. Put both links in `.env` (and in the web build's environment), then restart `expo start`.

## Scripts

| Script | What it does |
|---|---|
| `npm start` | `expo start` |
| `npm run ios` / `npm run android` | `expo start --ios` / `--android` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Jest (`jest-expo` preset + Testing Library) |
| `npm run doctor` | `expo-doctor` |

## Structure

```
src/
├── app/            Expo Router routes: (auth), (onboarding), (tabs), memory/*, gallery,
│                   child/[id]/edit, settings/*, legal/*, get-app
├── api/            fetch client (token refresh, error normalisation), typed endpoints, query keys
├── components/     design-system primitives (see docs/DESIGN_SYSTEM.md)
├── features/       feature pieces: auth, children, memories (capture form), media (picker,
│                   recorder, players, download)
├── hooks/  stores/ (zustand: auth, upload, ui)  theme/ (tokens)  utils/
```

Shared types, constants and date helpers come from `@little-moments/shared` (consumed as TS source
through its `react-native` package field).

## Security notes

- Access/refresh tokens are stored only in `expo-secure-store` (Keychain / Keystore).
- On `401` the client performs one single-flight refresh, stores the **rotated** refresh token and
  retries once; if the refresh token is rejected the user is signed out.
- Request/response bodies and tokens are never logged.
- Location is only requested after an explicit "Add location" tap.
