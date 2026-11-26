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
