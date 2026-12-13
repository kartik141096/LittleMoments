# Little Moments

> Every little moment, preserved for a lifetime.

A private, premium memory journal parents build for their child: photos, videos, voice notes, stories, milestones and letters, kept private by default and shared only with the people they choose.

| | |
|---|---|
| Mobile | Expo (React Native) · TypeScript · Expo Router · TanStack Query · Zustand |
| API | NestJS 11 · Prisma 6 · PostgreSQL 16 · Redis 7 · BullMQ |
| Media | S3-compatible object storage (SeaweedFS locally), pre-signed uploads, signed access URLs |

## Repository

```
apps/backend      NestJS REST API (/api/v1) + background worker
apps/mobile       Expo app (iOS + Android)
packages/shared   Shared types, constants and date/tag utilities
infrastructure/   Dockerfiles and local service config
docs/             Architecture, API, database, design system, security, setup, plan
```

## Quick start

See **[docs/SETUP.md](docs/SETUP.md)** for full instructions.

```bash
npm install                 # installs all workspaces
npm run build:shared        # builds packages/shared
npm run infra:up            # Postgres, Redis and S3 storage
npm run backend:dev         # API on http://localhost:4000/api/v1
npm run mobile:start        # Expo dev server
```

## Documentation

- [Implementation plan & status](docs/IMPLEMENTATION_PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [API](docs/API.md)
- [Database](docs/DATABASE.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Security](docs/SECURITY.md)
- [Setup](docs/SETUP.md)

## Status

Built in phases. See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for exactly what is done and what is planned.
