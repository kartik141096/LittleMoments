# syntax=docker/dockerfile:1.7
# Little Moments web app (Expo web export) served by Caddy, which also fronts the API.
# Built by docker-compose.prod.yml; see docs/DEPLOY.md.

ARG NODE_VERSION=22

# ── Build: export the Expo app as static files ──
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/mobile/package.json apps/mobile/
# The lockfile also describes the backend workspace; its manifest keeps `npm ci` in sync.
COPY apps/backend/package.json apps/backend/
RUN npm ci --workspace @little-moments/shared --workspace @little-moments/mobile --include-workspace-root \
      --ignore-scripts --no-audit --no-fund
COPY packages/shared packages/shared
COPY apps/mobile apps/mobile

ARG DOMAIN
ARG EXPO_PUBLIC_ANDROID_DOWNLOAD_URL=
ARG EXPO_PUBLIC_IOS_DOWNLOAD_URL=
# The web app talks to the API on the same site, so the refresh cookie stays SameSite=Strict.
ENV EXPO_PUBLIC_WEB_API_URL=https://${DOMAIN}/api/v1 \
    EXPO_PUBLIC_API_URL=https://${DOMAIN}/api/v1 \
    EXPO_PUBLIC_ANDROID_DOWNLOAD_URL=${EXPO_PUBLIC_ANDROID_DOWNLOAD_URL} \
    EXPO_PUBLIC_IOS_DOWNLOAD_URL=${EXPO_PUBLIC_IOS_DOWNLOAD_URL} \
    NODE_OPTIONS=--max-old-space-size=1536
WORKDIR /app/apps/mobile
RUN test -n "$DOMAIN" && npx expo export --platform web --output-dir dist

# ── Runtime: Caddy with the static site baked in ──
FROM caddy:2-alpine AS runtime
COPY infrastructure/docker/caddy/Caddyfile.prod /etc/caddy/Caddyfile
COPY --from=build /app/apps/mobile/dist /srv
