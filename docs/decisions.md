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
- Registration returns 409 for a taken email. That's a deliberate UX-over-enumeration trade-off, compensated by rate limiting: 10 attempts / 15 min / IP on login and register, with an in-memory store (single instance). Registration has extra bot protection (see 20).

## 9. List ownership lives in `list_members.role`

One table answers "can this user access this list, and as what?" with a single primary-key lookup.
A hand-written partial unique index (`UNIQUE (list_id) WHERE role = 'OWNER'`) guarantees at most one owner per list. Every list has an owner because of the application:

- lists are always created together with their OWNER row in one transaction;
- the owner cannot leave (`OWNER_CANNOT_LEAVE`);
- member removal only deletes `MEMBER` rows.

The database alone does not prevent an ownerless list. If user deletion is ever added, it must delete or transfer that user's lists, because the membership cascade would otherwise leave them without an owner.
Registration creates the user, "My watchlist" and the OWNER membership in one transaction.

## 10. TMDB integration behind one client module

`src/integrations/tmdb/client.ts` is the only code that talks to TMDB. It owns:

- the Bearer token (server-only), a 5 s timeout, and the mapping from HTTP status to errors (404 → `MOVIE_NOT_FOUND`; everything else → 503 `EXTERNAL_SERVICE_UNAVAILABLE`; missing token → 503 `TMDB_NOT_CONFIGURED`)
- Zod validation of responses, which are untrusted: malformed items are dropped, not fatal
- an in-memory 24 h cache of genre names

Responses are mapped to our own `MovieSummary` shape. TMDB's 0-vote "0.0" average becomes `null` ("not rated"). Search and reviews are authenticated, so the server isn't an open proxy for our TMDB quota.

Failures are logged with a stable `reason`: `timeout`, `network`, `auth`, `rate_limited`, `upstream_error` or `invalid_response`. Logs include the TMDB path but never the token or the user's search terms. **Retries happen in one place only:**

- The server never retries TMDB.
- The browser (React Query) retries transient `503 EXTERNAL_SERVICE_UNAVAILABLE` errors with exponential backoff: twice for queries, once for reviews. It never retries 4xx errors, `TMDB_NOT_CONFIGURED` or `EXTERNAL_RATE_LIMITED`.
- A TMDB 429 becomes its own code and passes `Retry-After` on, clamped to 1–300 s, so a rate limit isn't made worse.
- A circuit breaker and server-side jittered retries were considered and rejected for one instance and low traffic; they become worth it with several instances or a latency target.
- Adding a movie still falls back to the stored copy on any 503.

**Written reviews** are fetched on demand when a details dialog opens and are never stored. The mapper keeps only whitelisted fields:

- `rating` becomes `null` if it is outside 0–10.
- The review link is kept only if it is https and its parsed hostname is `themoviedb.org` or a subdomain of it. The check uses the parsed URL, not substring matching.
- Content is tidied and capped at 20,000 characters.

The text is shown as plain text: React escapes it, and nothing renders Markdown or HTML. `Cache-Control: no-store` keeps the browser's HTTP cache from competing with React Query, which caches reviews for 10 minutes.

## 11. Local movie metadata, contextual list entries

- `movies` stores TMDB metadata once per movie (unique `tmdb_id`). It is refreshed from TMDB every time the movie is added to a list. Metadata always comes from TMDB on the server, never from the client (only `tmdbId` is accepted).
- `list_movies` (PK `list_id, movie_id`) is the duplicate guard and carries the per-list data: who added it, when, and watched status.
- Saved lists are served purely from Postgres, so they keep working during TMDB outages. Adding a movie we already know also works during an outage, using the stored copy.
- **Trade-off:** movies already in lists are never refreshed, so ratings can become stale. A periodic refresh is future work.

## 12. Authorization middleware: 404 for outsiders, 403 for members

`requireListRole('MEMBER' | 'OWNER')` reads the caller's membership with one primary-key lookup.

- Not a member, or a malformed id → 404, so a private list is indistinguishable from a missing one.
- Insufficient role → 403.

Services additionally scope every query by `listId` (IDOR guard). An authorization-matrix test covers owner / member / outsider on every list route.

The middleware check alone would leave a time-of-check/time-of-use gap: adding a movie waits up to 5 s on TMDB. Writes therefore re-check membership inside their transaction (see 15).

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

## 15. Concurrency: database constraints first, locks where a check must hold

- **Duplicates:** unique keys decide, not application pre-checks.
  - `movies.tmdb_id`: the upsert compiles to `INSERT … ON CONFLICT`.
  - `list_movies (list_id, movie_id)`: P2002 → 409.
  - `list_members (list_id, user_id)`: accepting an invitation uses `ON CONFLICT DO NOTHING`, so it is safe to repeat.

  A cheap pre-check only avoids pointless TMDB calls.

- **External calls stay outside transactions.** The TMDB request finishes first; then a short transaction does the write. A slow third party never holds a database connection or lock.
- **Membership vs. writes:** add, remove and watched writes run `SELECT … FROM list_members … FOR SHARE` inside their transaction before writing. Removing a member is a `DELETE` on that row, which needs a conflicting lock. So either the removal waits for the write to commit, or the write finds no membership and returns 404. A member removed while their request waits on TMDB can't modify the list afterwards.
- **Invitations:**
  - Creating a link locks the list row (`FOR NO KEY UPDATE`), revokes every unrevoked link (expired ones included) and inserts the new one, all in one transaction. A partial unique index (`WHERE revoked_at IS NULL`) guarantees at most one unrevoked invitation per list. Expiry is checked separately when a link is previewed or accepted.
  - Accepting locks the invitation row `FOR SHARE` while checking it. Revoking updates that row, so accept and revoke are serialised.
  - The two code paths lock different rows in compatible modes, so they can't deadlock.
- **Tests:** these cases have deterministic tests. They hold TMDB on a promise gate, or hold a row lock from a separate connection, and check that the competing request waits or fails as designed.

## 16. Invitations: one reusable, hashed, expiring link per list

**The token:** 32 random bytes (base64url).

- Only its SHA-256 hash is stored. With 256 bits of entropy a fast hash is enough; a slow password hash (argon2) adds nothing here.
- The raw link is returned once and can't be retrieved later.
- Links expire after 7 days. Creating a new link revokes the old one, and "Revoke link" disables it. People who already joined are unaffected.
- Expired and revoked links get separate 410 codes so the page can explain which. Only someone holding a real token can learn that.

**Token secrecy:** the preview is authenticated, the page uses `Referrer-Policy: no-referrer`, and request and error logs replace the token with `[token]`. That covers `/invite/…`, `/api/invitations/…` and the `next=` return URL, whether plain or percent-encoded (tested).

**Not included:** per-recipient invites, a ban list and ownership transfer. Removed members can rejoin only with a valid link; the owner revokes the link to prevent that.

## 17. Frontend state

- **Server state:** TanStack Query. Query keys are owned by each feature's `api.ts`. Mutations invalidate exactly the affected keys: the list's entries plus the sidebar counts.
- **Search:** an infinite query keyed by the trimmed query. Aborted requests are passed to `fetch`, so outdated searches are cancelled.
- **Watched toggle:** optimistic. Only one request per movie can be in flight; the button reports itself as disabled (`aria-disabled`) without losing focus. On error only that entry is rolled back. The list is refetched after the last toggle settles, so the server stays the source of truth.
- **URL state:** list filters and sort, the search query and the destination list. A view survives reloads and can be shared. Filter changes replace the history entry instead of adding one.
- **Client-side filtering:** a list holds tens to hundreds of movies and is already fully loaded, so filtering on the server would add API surface without benefit. The URL format is the contract if filtering ever moves to the server.
- **Explicit add:** choosing a destination list never triggers a mutation; only an "Add to …" button does. The "✓ In list" marker appears only when the destination's entries are loaded. A stale cache falls back to the server's 409, which then refreshes the cache.

## 18. Accessibility

The brief's user has poor eyesight and uses a laptop, so accessibility shaped the theme and the components:

- **Theme:** 18 px body text, 44 px minimum targets, primary colours chosen for high contrast on white, a 3 px orange focus ring on `:focus-visible`, and `prefers-reduced-motion` respected.
- **Semantics:**
  - landmarks and a skip link; one `h1` per page and per-route `document.title`
  - cards are `<article>` elements with a heading
  - the watched toggle uses `aria-pressed`; menus and dialogs come from MUI (focus trap, Escape, focus returns to the trigger)
  - live regions announce result counts and toasts
  - native `<select>` elements are used for list and filter choices
- **Clickable cards:** the title is a real button. A pseudo-element stretches its click area over the poster, so there is one Tab stop per card and no nested interactive elements.
- **Checked by:** `eslint-plugin-jsx-a11y` in CI, plus manual keyboard and screen-size checks. No formal axe or Lighthouse audit was run and no WCAG conformance is claimed.

## 19. Demo data: explicit target, credentials never recorded

`apps/api/scripts/demo` seeds five demo users, nine lists (personal and shared) and 42 movies from a committed fixture. The fixture is public TMDB metadata, generated once by `buildMovies.ts`, so seeding needs no TMDB token.

- **Explicit target:** it never reads `.env` or the app's `DATABASE_URL`. It needs `SEED_DATABASE_URL` plus `SEED_CONFIRM_HOST` matching that URL's host, so it can't hit the wrong database by accident.
- **Credentials:** one shared password, either generated and printed once or supplied via `SEED_DEMO_PASSWORD`. Only its argon2 hash is stored. The password never appears in the repository, docs or logs; it is shared privately.
- **Idempotent:** it deletes the lists owned by demo users first, then the demo users (so no ownerless lists remain), then recreates everything in one transaction. Real users and their lists are untouched (tested).
- **Not shipped:** the scripts live outside `src`, so they are not in the production image.

## 20. Registration bot protection: honeypot, minimum fill time, per-IP signup limit

Registration is open, so cheap scripted signups were the realistic threat: junk accounts filling the free-tier database. There are three layers, none of which needs a dependency or a third-party service:

- **Honeypot:** a `website` field that people never see. It is visually hidden, `aria-hidden`, out of the Tab order and has autofill off. If it comes back filled, the request is rejected.
- **Minimum fill time:** `GET /api/auth/register-token` returns `issuedAt.HMAC(SESSION_SECRET, issuedAt)`. Registration must arrive between 2 s and 1 h after that time. The token is stateless (nothing stored) and checked with a constant-time comparison.
- **Signup limit:** at most 5 successful registrations per IP per hour (`skipFailedRequests`). It comes on top of the existing 10-attempts-per-15-minutes limit, so failed attempts are capped too.
- **Rejections:** every failure returns the same `400 REGISTRATION_REJECTED`. Only the reason (`honeypot`, `too_fast`, `expired`, `invalid_token`) is logged, never the submitted data.

**Limits:**

- A token can be reused within its hour, and a bot driving a real browser passes the first two checks. Against those, the per-IP limit is the remaining defence.
- Users sharing an IP (an office, for example) share the signup limit.

**Next step if abuse appears:** Cloudflare Turnstile, chosen because its challenge is usually invisible. An image CAPTCHA would hurt the low-vision user the brief describes. Email verification would be the step after that.
