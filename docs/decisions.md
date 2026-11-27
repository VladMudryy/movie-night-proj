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
