# Architectural decisions

Short ADR-style log. Each entry: decision, why, trade-off.

## 1. Same-origin modular monolith in one container

Express serves both `/api` and the compiled React app.
**Why:** no CORS, simple and secure cookie sessions, one deploy unit, one URL.
**Trade-off:** frontend and backend scale together; no CDN for static assets (could be added in front later).

## 2. Prisma 7 with the `pg` driver adapter

**Why:** fastest path for plain relational CRUD, mature migrations (`migrate deploy` in prod), typed client. v7 has no Rust engine binary, and the adapter lets Prisma and the session store share **one `pg.Pool`**.
**Considered:** Drizzle (strong, SQL-shaped; rejected because of the time-box and familiarity), Kysely (more hand-maintained types/migrations), raw `pg` (too much plumbing for this scope).
**Trade-off:** Prisma's schema DSL can't express partial unique indexes; those are hand-written in a migration.

## 3. Migrations run on container start

`prisma migrate deploy && node dist/server.js`.
**Why:** Render's free tier has no pre-deploy hook. `migrate deploy` only applies committed migrations and is idempotent.
**Trade-off:** with several instances, they'd race to migrate (Prisma uses an advisory lock, but the better practice is a pre-deploy step on a paid plan).
**Cost:** the Prisma CLI ships in the runtime image (most of its ~600 MB). Slimming it is future work.

## 4. Toolchain versions

Node 24 LTS, Express 5 (native async error handling), TypeScript 6.0 (typescript-eslint doesn't support 7.x yet), ESLint 9 (`eslint-plugin-jsx-a11y` doesn't support 10 yet), Prisma 7.10 (npm `latest` currently points at an 8.0 RC).
A transitive `effect` advisory in Prisma's config loader is resolved with an npm `overrides` pin to the patched minor.

## 5. Integration tests against a real Postgres

Vitest + Supertest against `createApp()` and an isolated `movienight_test` database. The global setup applies migrations with the same `migrate deploy` used in production. External APIs are mocked.

## 6. Server-side sessions, not JWT

`express-session` + `connect-pg-simple`, sharing Prisma's `pg.Pool`. The `session` table is owned by Prisma migrations.

- Cookie: `mn.sid`, `HttpOnly`, `SameSite=Lax`, `Secure` whenever `APP_ORIGIN` is https, 7-day sliding expiry.
- The session ID is regenerated on login and register (prevents session fixation). Logout destroys the server-side row.

**Why:** instant revocation, no tokens reachable from JS, and trivial on a same-origin app.
**Trade-off:** a DB read per authenticated request (cacheable, or movable to Redis later).

## 7. CSRF: Origin check + SameSite + JSON-only, no token library

State-changing `/api` requests must carry `Origin == APP_ORIGIN` (or `Sec-Fetch-Site: same-origin` when Origin is absent), and bodies must be `application/json`. A cross-site HTML form can do neither.
**Why:** OWASP-recognised defence that suits a same-origin JSON API. `csurf` is deprecated, and double-submit tokens add moving parts for no gain here.
**Trade-off:** non-browser clients must send an `Origin` header.

## 8. Credentials

- Argon2id with library defaults (64 MiB, t=3, p=4).
- Password length is 8–128; the upper bound limits hash-DoS.
- Login returns one generic 401 and verifies against a dummy hash when the email is unknown, so timing doesn't reveal accounts.
- Registration returns 409 for a taken email. That's a deliberate UX-over-enumeration trade-off, compensated by rate limiting: 10 attempts / 15 min / IP on login and register, with an in-memory store (single instance).

## 9. List ownership lives in `list_members.role`

One table answers "can this user access this list, and as what?" with a single primary-key lookup.
A hand-written partial unique index (`UNIQUE (list_id) WHERE role = 'OWNER'`) enforces exactly one owner per list in the database.
Registration creates the user, "My watchlist" and the OWNER membership in one transaction.

## 10. TMDB integration behind one client module

`src/integrations/tmdb/client.ts` is the only code that talks to TMDB. It owns:

- the Bearer token (server-only), a 5 s timeout, and the mapping from HTTP status to errors (404 → `MOVIE_NOT_FOUND`; everything else → 503 `EXTERNAL_SERVICE_UNAVAILABLE`; missing token → 503 `TMDB_NOT_CONFIGURED`)
- Zod validation of responses, which are untrusted: malformed items are dropped, not fatal
- an in-memory 24 h cache of genre names

Responses are mapped to our own `MovieSummary` shape. TMDB's 0-vote "0.0" average becomes `null` ("not rated"). Search is authenticated, so the server isn't an open proxy for our TMDB quota.

## 11. Local movie metadata, contextual list entries

- `movies` stores TMDB metadata once per movie (unique `tmdb_id`), refreshed whenever someone adds it. Metadata always comes from TMDB on the server, never from the client (only `tmdbId` is accepted).
- `list_movies` (PK `list_id, movie_id`) is the duplicate guard and carries the per-list data: who added it, when, and watched status.
- Saved lists are served purely from Postgres, so they keep working during TMDB outages. Adding a movie we already know also works during an outage, using the stored copy.
- **Trade-off:** ratings can go stale. They're refreshed on add; a periodic refresh is future work.

## 12. Authorization middleware: 404 for outsiders, 403 for members

`requireListRole('MEMBER' | 'OWNER')` reads the caller's membership with one primary-key lookup.

- Not a member, or a malformed id → 404, so a private list is indistinguishable from a missing one.
- Insufficient role → 403.

Services additionally scope every query by `listId` (IDOR guard). An authorization-matrix test covers owner / member / outsider on every list route.

## 13. Tests never touch the network

`tests/setup.ts` replaces `fetch` with a stub that throws for every test. The test environment uses a fake TMDB token.

- Endpoint tests mock the TMDB client module.
- Client unit tests stub `fetch` explicitly with TMDB-shaped fixtures, including timeouts, 4xx/5xx and malformed bodies.

## 14. Frontend organised by domain, with one-way layers

`apps/web/src` is split into `app → pages → features → shared`. Imports may only point downward. ESLint's built-in `no-restricted-imports` enforces this, with no extra plugin.

- **Pages compose features.** The list page uses lists, movies and invitations together. Because that composition lives in `pages/`, features never import each other in a cycle.
- **A feature exposes one public entry, `api.ts`.** It holds the React Query hooks and query keys. Another feature may import only that file; for example, invitations refresh the lists cache through `lists/api`.
- **Feature folders are flat (no `components/`, `hooks/` or `utils/`).** At this size each feature has 3–10 files, so type subfolders would add nesting without improving navigation. Names make the role clear:
  - `PascalCase.tsx` for components
  - `api.ts` for data hooks
  - `camelCase.ts` for pure logic, with a `*.test.ts` file next to it

  Revisit if a feature grows past roughly 15 files.
