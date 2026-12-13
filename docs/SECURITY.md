# Security strategy

Security and privacy are product features: parents are trusting us with their child's life.

## Threat model (summary)

| Threat | Mitigation |
|---|---|
| Another user reads my memories (IDOR) | Every service method resolves access through `AccessService` using the authenticated user id; resources not accessible return `404`. Authorisation tests per module. |
| Leaked media URL | Private bucket; only signed URLs (15 min); no permanent public URLs; signed URLs never logged. |
| Stolen refresh token | Opaque random 256-bit tokens, stored hashed (SHA-256); rotation on every use; reuse of a rotated token revokes the whole session family; 30-day expiry; logout revokes. |
| Stolen access token | Short-lived JWT (15 min), HS256 with ≥ 32-byte secret, `iss`/`aud` checked, contains only `sub` + `sid`; session revocation checked on refresh. |
| Credential stuffing / brute force | Rate limiting on auth routes (per IP + per sign-in identifier); constant-time password check; generic invalid-credentials response. |
| Account discovery | Login does not distinguish an unknown sign-in identifier from a wrong password; duplicate registration reports that the identifier is already in use. |
| Weak password storage | `scrypt` (Node built-in, N=2^15, r=8, p=1, 16-byte salt, 64-byte key), parameters stored with the hash so they can be upgraded. |
| Malicious upload | Mime allow-list, size limits enforced in the pre-signed request (`Content-Length`/`Content-Type` signed), post-upload `HEAD` size check and **magic-byte signature check**; mismatches deleted. Client metadata is never trusted. Thumbnails re-encoded server-side. |
| Invitation token theft (P6) | 256-bit random tokens, hashed at rest, 7-day expiry, single-use and revocable. |
| Sealed letter early access (P5) | Unlock evaluated on the server using server time; sealed content is never sent to non-owners before unlock (see *Letters* below). |
| Sensitive data in logs | Pino redaction for auth headers, passwords, tokens, codes, signed URL params; memory/letter content and media never logged. |
| XSS/CSRF | JSON API only; access tokens are Bearer headers (never cookies). The only cookie is the web refresh token (`lm_rt`), protected as described under *Web clients*. Helmet headers; no HTML rendering of user content server-side. |
| Over-sharing to AI (P7) | AI disabled by default; explicit consent; only explicitly selected items sent; provider abstraction; no training use. |

## Authorisation model

```
canAccessChild(user, child, permission):
  child.ownerId == user.id                      → OWNER: all permissions
  FamilyMember(child, user, revokedAt = null)   → per-flag:
      memory:view-shared  ← canViewShared
      memory:create       ← canUpload            (Contributor)
      memory:edit-own     ← canEditOwn
      album:view          ← canViewAlbums + AlbumAccess
  otherwise                                     → no access (404)

canViewMemory(user, memory):
  owner of child                                → yes
  author of memory (contributor, still active)  → yes
  memory.visibility = SHARED and MemoryShare(memory, member) exists and member.canViewShared → yes
  otherwise                                     → no (404)
```

Private memories are never visible to family members, regardless of role.

### Letters (Phase 5)

```
canManageLetters(user, child):   owner of child → yes; everyone else → no (404)
canAccessLetter(user, letter):   owner of child → yes; author (active member) → yes; otherwise → no (404)
isSealedFor(viewer, letter, today):
  opensOn = (AGE ? birthdayAtAge(child's CURRENT dateOfBirth, age) : unlockDate)
  sealed  = opensOn != null && opensOn > today          (today = server calendar date)
  sealed && viewer is not the child's owner && viewer is not the author → true
```

- Implemented by `AccessService.assertCanManageLetters` / `assertLetter` (pure rules `canManageLetters`, `canAccessLetter` in `access/access-rules.ts`) and `isSealedFor` in `letters/letter-unlock.ts`.
- **Rule for Phase 6 family sharing:** a non-owner (anyone who is neither the child's owner nor the letter's author) must **never** receive a sealed letter's `content`, `excerpt` or attachments (nor signed URLs to them) before it opens by server time. `isSealedFor` is the **single decision point**: `toLetterDto`/`toLetterSummary` blank `content`, drop attachments, zero `attachmentCount` and clear `canEdit` whenever it returns true. Sharing work must extend `canAccessLetter` and route every letter response through these mappers — never build letter DTOs elsewhere. Media endpoints (`GET /media/:id`, downloads) must likewise refuse letter-only assets for such viewers until the letter opens.
- Lists hide the excerpt of **every** sealed letter, whoever asks. The owner receives full content on `GET /letters/:id` because opening it early is their deliberate choice ("Read it now" in the app).
- Letter content is never logged (`content`/`excerpt` are also in the log redaction list).

## Transport & storage

- TLS everywhere in production (API behind a TLS-terminating load balancer; S3 over HTTPS).
- Database and object storage encryption at rest provided by the infrastructure (e.g. RDS + S3 SSE-KMS).
- Additional application-level encryption of story/letter text was evaluated; deferred because it breaks full-text search. Revisit with per-user keys if a threat model requires it.
- Mobile: tokens in `expo-secure-store` (Keychain / Android Keystore). Nothing sensitive in AsyncStorage.
- Web: the access token is held in memory only. The refresh token never reaches JavaScript (see below). Nothing sensitive goes in `localStorage`.

## Web clients: refresh-token cookie and CSRF

- With `X-Client: web`, the API returns `refreshToken: null` and sets `lm_rt` as `HttpOnly; SameSite=Strict; Path=/api/v1/auth; Max-Age=<refresh TTL>`, plus `Secure` when `COOKIE_SECURE` is on (default true in production). Because it is HttpOnly, an XSS bug cannot steal the long-lived refresh token. Because of the Path, it is sent only to auth routes.
- **CSRF.** Only `refresh`, `logout` and `sessions/revoke-others` read the cookie, and only when the request carries `X-Client: web`. Three layers protect it:
  - A custom header makes a cross-origin request "non-simple", so the browser sends a CORS preflight first. Only origins in `CORS_ORIGINS` pass it. A forged form or `<img>` cannot add the header, and cookie-only requests without it are refused.
  - `SameSite=Strict` stops the browser from attaching the cookie to any request started by another site.
  - `refresh` returns the new access token in the response body, which a cross-origin page cannot read without CORS permission.
  `logout` and `revoke-others` also require a valid Bearer access token.
- Rotation and reuse detection apply to the cookie exactly as to body tokens. A rejected cookie is cleared, and so is the cookie on logout.
- Cookie and `Set-Cookie` headers are redacted from logs (`req.headers.cookie`, `res.headers["set-cookie"]`).

## Account deletion & data rights

- `DELETE /users/me` (password-confirmed) revokes all sessions, marks the user `PENDING_DELETION`, soft-deletes owned children/memories/letters (and letters/memories the user wrote) and schedules a purge job that deletes objects from storage and rows after a 14-day recovery window.
- Export (Phase 8) produces a ZIP of all media + metadata so a parent can always leave with their memories.

## Secrets

- Never committed. `.env.example` files contain only placeholders.
- Config validated at boot; the API refuses to start with a missing or short `JWT_ACCESS_SECRET`.

## Security headers / CORS

- Helmet defaults; `Cross-Origin-Resource-Policy: same-site`.
- CORS: explicit allow-list via `CORS_ORIGINS` (`*` is refused at boot), `credentials: true`, allowed headers `Authorization`, `Content-Type`, `X-Client`, `X-Request-Id`. Requests from other origins get no `Access-Control-Allow-Origin`. Native apps do not need CORS.
