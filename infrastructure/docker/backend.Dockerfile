# syntax=docker/dockerfile:1.7
# Little Moments backend (API + worker). Build from the repository root:
#   docker build -f infrastructure/docker/backend.Dockerfile -t little-moments-backend .
# Run the API:      docker run --env-file apps/backend/.env -e WORKER_MODE=api    -p 4000:4000 little-moments-backend
# Run the worker:   docker run --env-file apps/backend/.env -e WORKER_MODE=worker little-moments-backend
# Run migrations:   docker build -f infrastructure/docker/backend.Dockerfile --target migrate -t little-moments-migrate .
#                   docker run --rm -e DATABASE_URL=... little-moments-migrate

ARG NODE_VERSION=22

# ── Base: Debian slim (glibc, so sharp's prebuilt libvips and Prisma engines just work) ──
FROM node:${NODE_VERSION}-bookworm-slim AS base
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# ── Build: install everything, build shared + backend, generate the Prisma client ──
FROM base AS build
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/
# The lockfile also describes the mobile workspace; its manifest keeps `npm ci` in sync.
COPY apps/mobile/package.json apps/mobile/
COPY apps/backend/prisma apps/backend/prisma
RUN npm ci --workspace @little-moments/shared --workspace @little-moments/backend --include-workspace-root \
      --no-audit --no-fund
COPY packages/shared packages/shared
COPY apps/backend apps/backend
RUN npm run build --workspace @little-moments/shared \
 && npx --workspace @little-moments/backend prisma generate \
 && npm run build --workspace @little-moments/backend

# ── Migrate: one-off job that applies migrations (has the Prisma CLI) ──
FROM build AS migrate
WORKDIR /app/apps/backend
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

# ── Production dependencies only ──
FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/
COPY apps/mobile/package.json apps/mobile/
RUN npm ci --omit=dev --ignore-scripts --workspace @little-moments/shared --workspace @little-moments/backend \
      --include-workspace-root --no-audit --no-fund

# ── Runtime: small, non-root, with ffmpeg/ffprobe for video & audio metadata ──
FROM base AS runtime
ENV NODE_ENV=production \
    PORT=4000 \
    WORKER_MODE=all
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg tini \
 && rm -rf /var/lib/apt/lists/*
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
# Generated Prisma client + engine for this platform.
COPY --from=build --chown=node:node /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build --chown=node:node /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build --chown=node:node /app/packages/shared/dist ./packages/shared/dist
COPY --from=build --chown=node:node /app/apps/backend/package.json ./apps/backend/package.json
COPY --from=build --chown=node:node /app/apps/backend/dist ./apps/backend/dist
COPY --from=build --chown=node:node /app/apps/backend/prisma ./apps/backend/prisma
WORKDIR /app/apps/backend
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" || exit 1
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/main.js"]
