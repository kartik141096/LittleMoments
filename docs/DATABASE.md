# Database

PostgreSQL 16 via Prisma 6. Schema: [`apps/backend/prisma/schema.prisma`](../apps/backend/prisma/schema.prisma). Migrations: `apps/backend/prisma/migrations`.

The full product schema (all phases) is created up front so later phases add behaviour, not disruptive migrations.

## Entity overview

```
User ─┬─< Session
      ├── UserPreference (1:1)
      ├── StorageUsage (1:1)
      ├─< ChildProfile (owner) ─┬─< Memory ─┬─< MemoryAttachment >── MediaAsset
      │                         │           ├─< MemoryTag >── Tag
      │                         │           ├─< AlbumMemory >── Album ─< AlbumAccess
      │                         │           ├─< MilestoneMemory >── Milestone
      │                         │           └─< MemoryShare >── FamilyMember
      │                         ├─< MediaAsset ── AudioTranscript (1:1)
      │                         ├─< Letter ─< LetterAttachment >── MediaAsset
      │                         ├─< FamilyMember >── User
      │                         └─< Invitation
      ├─< Notification
      ├─< AiProcessingJob
      └─< DataExport
```

## Key decisions

| Decision | Why |
|---|---|
| UUID primary keys | Non-guessable ids; safe to expose in URLs |
| Everything scoped by `childId` | One authorisation rule (via child) for every resource; multi-child ready |
| `MediaAsset` separate from `Memory` (join `MemoryAttachment`) | Media is uploaded before the memory exists; one asset can be reused (e.g. memory + letter); editing a memory never orphans files by accident |
| `occurredAt` as `DATE` | A memory happens on a day; avoids timezone drift in the timeline |
| Soft delete (`deletedAt`) on User, Child, Memory, MediaAsset, Album, Milestone, Letter | Accidental deletes are recoverable; purge jobs remove data permanently later |
| `onDelete: Restrict` from content → child/user | A database-level cascade can never silently wipe memories; deletion goes through services/jobs |
| `onDelete: Cascade` on join tables (AlbumMemory, MemoryTag, MemoryShare…) | Deleting an album removes only its links, never memories |
| `MemoryAttachment → MediaAsset` is `Restrict` | Removing an attachment row is explicit; the asset is only purged by the cleanup job when unreferenced |
| Refresh tokens stored as hashes | DB leak does not yield usable tokens |
| `BigInt` for byte sizes | Videos > 2 GB and accurate storage-usage totals |
| Explicit permission booleans on `FamilyMember` | Owner can fine-tune each person beyond the role default |

## Indexes

- Timeline: `Memory(childId, deletedAt, occurredAt desc, id)` → keyset pagination `(occurredAt, id) < (cursor)`.
- Gallery: `MediaAsset(childId, kind, deletedAt, createdAt desc)`.
- Processing sweeps: `MediaAsset(status, createdAt)`.
- Sessions: unique `refreshTokenHash`, `familyId`.
- Full-text search (Phase 4): generated `tsvector` column + GIN index on memories (added in a Phase 4 migration).

## Migrations

```bash
npm run db:migrate -w @little-moments/backend     # prisma migrate dev
npm run db:deploy  -w @little-moments/backend     # prisma migrate deploy (CI/prod)
```
