# Movie Night

Shared movie watchlists: one place to collect movies, decide what to watch tonight, and plan it together with your partner or friends.

**Live app:** https://movie-night-proj.onrender.com · free tier, so the first request after idling can take ~1 min while the instance and database wake up.

Full-stack TypeScript: React + MUI frontend, Express 5 + Prisma 7 API, PostgreSQL. It ships as one Docker image and runs locally with one `docker compose` command.

|                                                              |                                               |
| ------------------------------------------------------------ | --------------------------------------------- |
| ![Watchlist with filters](docs/screenshots/watchlist.jpg)    | ![Movie search](docs/screenshots/search.jpg)  |
| Shared watchlist: filters, watched status, "Pick for me"     | Search TMDB and add to the chosen list        |
| ![Details and reviews](docs/screenshots/details-reviews.jpg) | ![Invite dialog](docs/screenshots/invite.jpg) |
| Details dialog with TMDB written reviews                     | One reusable invite link per list             |

<img src="docs/screenshots/mobile.jpg" alt="Mobile layout of a shared watchlist" width="260" />

## Quick start (Docker Compose)

Prerequisites: Docker. A TMDB token is optional but needed for search and reviews.

```bash
cp .env.example .env          # optionally set TMDB_API_TOKEN (see below)
docker compose up --build     # builds the image, starts Postgres, applies migrations
open http://localhost:3000    # register an account to start
```

Compose sets `DATABASE_URL`, `DIRECT_URL`, `APP_ORIGIN` and `NODE_ENV` for the container. `cp .env.example .env` provides a development `SESSION_SECRET`; add your `TMDB_API_TOKEN` for search and reviews. Without a `.env` the container exits at startup because `SESSION_SECRET` is missing. Never reuse the example secret in production.

### Local development (hot reload)

Prerequisites: Node 24 (`.nvmrc`) with npm 11, Docker.

```bash
cp .env.example .env
npm install
docker compose up -d db       # Postgres 17; also creates the movienight_test database
npm run db:deploy             # apply migrations
npm run dev                   # API on :3000, web on http://localhost:5173 (proxies /api)
```

### Environment variables

| Variable                  | Required | Description                                                                                                                                       |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`            | yes      | PostgreSQL URL used at runtime (Neon: the **pooled** connection string)                                                                           |
| `DIRECT_URL`              | prod     | Direct (non-pooled) URL used by `prisma migrate`; Neon needs it. Falls back to `DATABASE_URL`                                                     |
| `SESSION_SECRET`          | yes      | Signs the session cookie, at least 32 characters                                                                                                  |
| `APP_ORIGIN`              | yes      | Public origin the browser uses (`http://localhost:5173` in dev). Used for the CSRF origin check and invite links; `https` turns on Secure cookies |
| `TMDB_API_TOKEN`          | no       | TMDB API Read Access Token. Without it the app runs, but search and reviews return `TMDB_NOT_CONFIGURED`                                          |
| `TMDB_API_BASE_URL`       | no       | TMDB API base URL, default `https://api.themoviedb.org/3`. Only the end-to-end test changes it, pointing it at a local stub                       |
| `NODE_ENV`                | no       | `development` / `production` / `test`                                                                                                             |
| `PORT`                    | no       | Default `3000`                                                                                                                                    |
| `LOG_LEVEL`               | no       | pino level, default `info`                                                                                                                        |
| `AUTH_RATE_LIMIT_MAX`     | no       | Login/register attempts per IP per 15 min, default `10`                                                                                           |
| `REGISTER_RATE_LIMIT_MAX` | no       | Successful registrations per IP per hour, default `5`                                                                                             |
| `REGISTER_MIN_FILL_MS`    | no       | Minimum time between loading and submitting the registration form, default `2000`                                                                 |

The environment is validated with Zod at startup; the app exits with a readable message if a value is invalid.

**TMDB token:** create a free account at [themoviedb.org](https://www.themoviedb.org/signup), open _Settings → API_, request an API key (developer, personal use), then copy the **API Read Access Token** (the long token, not the short "API Key"). It is only used on the server and never reaches the browser.

## The problem

The brief describes these problems:

| Pain point in the brief                                | How the app addresses it                                                                                                                  |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Lists scattered in sticky notes, chats and open tabs   | Persistent lists in one account                                                                                                           |
| "Sometimes I add a good one, sometimes he does"        | Shared lists: every member adds movies; each entry shows who added it                                                                     |
| Lists for a partner, for friends, for colleagues       | Any number of lists, each with its own members. Personal and shared lists are the same model                                              |
| "In the mood for a thriller / old movies to rewatch"   | Filters by genre, release year range, minimum rating and watched status; sorting. Filters live in the URL                                 |
| 40 minutes of scrolling and checking reviews elsewhere | Rating and vote count on every card, TMDB written reviews in the details dialog, and **Pick for me** (random pick from the filtered list) |
| Recommending movies to different friend groups         | "Add to another list" from any card                                                                                                       |
| Poor eyesight, prefers a laptop                        | Desktop-first, large type, 44 px targets, strong focus ring, keyboard support. Also works on phones                                       |

## Features

- **Accounts:** email + password registration (with a display name), login, logout, session persistence. Every new account gets a "My watchlist". Registration has lightweight bot protection: a honeypot field, a minimum fill time and a per-IP signup limit.
- **Lists:** create, view and delete (owner). The sidebar separates personal and shared lists.
- **Search:** TMDB search with debounce and "Load more". Choose the destination list first, then press **Add**. Movies already in that list are marked.
- **List view:**
  - movie cards with poster, rating, genres, "added by" and watched status
  - remove a movie, or add it to another list
  - watched toggle, independent per list and updated instantly (optimistic)
- **Deciding:** filters and sort kept in the URL, random **Pick for me** over the visible movies, and a details dialog with on-demand TMDB reviews (paged, expandable).
- **Collaboration:**
  - one reusable 7-day invite link per list; creating a new link revokes the old one
  - revoke the link
  - invite page with explicit "Join list" confirmation that survives login and registration
  - members dialog: the owner removes members, members leave
- **Resilience:** saved lists are served from PostgreSQL, so they keep working when TMDB is down or not configured. Search and reviews show a clear error.

Not implemented: renaming lists, ownership transfer, account deletion, real-time updates. See [limitations](#trade-offs-limitations-and-future-work).

## Evaluator walkthrough

1. **Register** as user A → you land on an empty "My watchlist".
2. **Search** (sidebar) for "blade runner". The "Add movies to" selector picks the destination; changing it never adds anything. Press **Add to My watchlist** on two or three movies; added cards switch to "✓ In My watchlist".
3. **Open the list.** Toggle **Watched** on one movie, filter by **To watch**, then reload: the filter is kept in the URL. Press **Pick for me**.
4. **Click a poster** to open the details dialog: overview, TMDB link, and written reviews with "Read full review" and "Load more reviews".
5. **Collaborate.** Press **Invite → Create invite link** and copy it. In a private window, open the link → log in or register as user B → **Join list**. B now sees the list under "Shared lists". B adds a movie; A sees "Added by B" after switching back to the tab after a moment, or reloading (there is no real-time sync).
6. **Members.** As B, **Members → Leave list**; or as A, **Remove** B. A removed member sees "no longer have access".
7. **Recommend.** As A, create a second list with **New list** in the sidebar (e.g. "Office sci-fi"). Open "My watchlist" again, then on any card open **⋯ → Add to another list**, choose the new list, and confirm. Watched status stays separate per list.

## Technology stack

| Area     | Choice                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------- |
| Frontend | React 19, Vite 8, MUI 9, TanStack Query 5, React Router 8                                                     |
| Backend  | Node 24, Express 5, TypeScript 6, Zod 4, pino                                                                 |
| Data     | PostgreSQL 17, Prisma 7 (`@prisma/adapter-pg`), `express-session` + `connect-pg-simple` on the same `pg` pool |
| Security | argon2id, helmet (CSP, `no-referrer`), express-rate-limit, Origin-based CSRF check                            |
| Quality  | Vitest, Supertest, Playwright, ESLint (typescript-eslint, react-hooks, jsx-a11y), Prettier                    |
| Delivery | npm workspaces, multi-stage Dockerfile, Docker Compose, GitHub Actions, Render, Neon                          |

## Architecture

```mermaid
flowchart LR
  B["Browser<br/>React SPA"] -- "same-origin HTTPS<br/>cookie session" --> E
  subgraph C["Docker container (Render)"]
    E["Express 5"] --> R["/api routes<br/>auth · lists · invitations · movies · health"]
    E --> S["static web/dist<br/>SPA fallback"]
    R --> SV["services<br/>validation · authorization"]
    SV --> P["Prisma 7"]
    P --> POOL["pg Pool (shared)"]
    SV --> T["TMDB client<br/>timeout · validation · error mapping"]
    E --> SS["express-session<br/>connect-pg-simple"]
    SS --> POOL
  end
  POOL --> DB[("PostgreSQL<br/>Neon")]
  T --> TM["api.themoviedb.org"]
  B -. "posters" .-> IMG["image.tmdb.org"]
```

It is a modular monolith. Express serves the API and the built SPA from one origin, so there is no CORS and the cookie and CSRF setup stays simple. Lists are read from PostgreSQL only. TMDB is called for search, reviews, and refreshing metadata when a movie is added.

## Repository structure

```
apps/api/
  prisma/              schema.prisma, migrations/ (incl. hand-written partial unique indexes)
  src/
    app.ts, server.ts  app factory (testable) and process entry
    config/            Zod-validated environment
    lib/               db (shared pg Pool), logger, errors, session, log redaction
    middleware/        requireAuth, requireListRole (+ membership lock), originCheck, rate limits, errors
    integrations/tmdb/ client, response schemas, mapper
    modules/           auth, lists, invitations, movies, health
  tests/               integration and unit tests, DB safety guard, network guard
apps/web/src/
  app/                 router, providers, theme, layout, route guards
  pages/               one folder per route: list/, search/, invite/, auth/, home/
  features/            auth, lists, movies, invitations: api.ts (React Query hooks), components, helpers + tests
  shared/              api/ (fetch wrapper, DTO types), hooks/, lib/, ui/
docs/                  api.md, decisions.md, screenshots/
```

**Frontend dependency rule:** imports flow one way, `app → pages → features → shared`. A feature may use another feature only through its `api.ts`. ESLint's `no-restricted-imports` enforces both rules ([decision 14](docs/decisions.md#14-frontend-organised-by-domain-with-one-way-layers)).

## Data model

```mermaid
erDiagram
  users ||--o{ list_members : "is member"
  lists ||--o{ list_members : has
  lists ||--o{ list_movies : contains
  movies ||--o{ list_movies : "appears in"
  lists ||--o{ list_invitations : has
  users ||--o{ list_movies : "added / watched by"
  users {
    uuid id PK
    varchar email UK
    varchar display_name
    text password_hash
  }
  lists {
    uuid id PK
    varchar name
  }
  list_members {
    uuid list_id PK
    uuid user_id PK
    list_role role
  }
  movies {
    uuid id PK
    int tmdb_id UK
    text title
    text_array genres
    real vote_average
  }
  list_movies {
    uuid list_id PK
    uuid movie_id PK
    uuid added_by_id
    bool watched
    uuid watched_by_id
  }
  list_invitations {
    uuid id PK
    char64 token_hash UK
    timestamptz expires_at
    timestamptz revoked_at
  }
```

Plus a `session` table owned by the Prisma migrations. Constraints that keep the data correct:

- `movies.tmdb_id` is unique. Metadata is stored once and upserted with `INSERT … ON CONFLICT`.
- `list_movies` has the primary key `(list_id, movie_id)`, which is the duplicate guard (409 `ALREADY_IN_LIST`). Watched status is per list.
- `list_members` has the primary key `(list_id, user_id)`, plus a partial unique index `(list_id) WHERE role = 'OWNER'`. The index guarantees at most one owner per list. Atomic list creation and application-level restrictions on owner removal ensure that every existing list has an owner.
- `list_invitations` has a partial unique index `(list_id) WHERE revoked_at IS NULL`, which guarantees at most one unrevoked invitation per list. Expiration is checked separately when an invitation is validated. Only SHA-256 token hashes are stored.
- Deleting a list cascades to memberships, entries and invitations; movie metadata is kept. A deleted user's "added by" and "watched by" become `NULL`.

## Authorization

Every `/lists/:listId/**` route checks the caller's membership with a primary-key lookup. Writes re-check it under a row lock inside the write transaction ([decision 15](docs/decisions.md#15-concurrency-database-constraints-first-locks-where-a-check-must-hold)).

| Action                                | Owner | Member | Outsider |
| ------------------------------------- | :---: | :----: | :------: |
| View list, members, movies            |  ✅   |   ✅   |   404    |
| Add / remove movie, toggle watched    |  ✅   |   ✅   |   404    |
| Delete list                           |  ✅   |  403   |   404    |
| Create / revoke invite link           |  ✅   |  403   |   404    |
| Remove another member                 |  ✅   |  403   |   404    |
| Leave list                            |  403  |   ✅   |   404    |
| Preview / accept invite (valid token) |  ✅   |   ✅   |    ✅    |

Outsiders get **404**, so a private list looks the same as a missing one. Members attempting owner actions get **403**. All protected API endpoints require an authenticated session. Health, registration, login and logout are public. Full API reference: [`docs/api.md`](docs/api.md).

## Testing and CI

```bash
npm test               # API + web tests
npm run test:e2e       # Playwright smoke test (one-time setup: npx playwright install chromium)
npm run lint           # ESLint incl. jsx-a11y and frontend layer rules
npm run typecheck
npm run format:check
npm run build
```

- **API** (`apps/api/tests`, Vitest + Supertest): runs against a real PostgreSQL database `movienight_test`, with migrations applied by the same `migrate deploy` used in production. Covers:
  - auth, lists, movies, reviews and invitations
  - the full authorization matrix and IDOR cases
  - concurrency: duplicate adds, a member removed while their add waits on TMDB, accept vs revoke, concurrent link creation
  - TMDB client mapping and error handling
  - log redaction of invite tokens
- **Web** (`apps/web/src/**/*.test.ts`, Vitest): pure logic only. Covers filter/sort parsing and application, the random picker, review previews, the retry policy, and review pagination after a failed page.
- **End-to-end** (`e2e/`, Playwright): one smoke test runs the whole journey in Chromium: register, search, add, toggle watched, reload. It runs against the production build and a real PostgreSQL test database.
  - TMDB is replaced by a small local stub (`e2e/tmdb-stub.mjs`, built from the demo fixture) through `TMDB_API_BASE_URL`, so the test never calls the real TMDB and needs no token.
  - It uses the real 2-second registration minimum.
- **Safety:** a guard refuses to run tests against any database that isn't local (or the CI service) or whose name doesn't end in `_test`. `fetch` is stubbed to throw, so no test can call TMDB.
- **CI** (`.github/workflows/ci.yml`): on every push to `main` and every PR, runs format check → lint → typecheck → tests (Postgres service container) → build, plus the Playwright smoke test and a Docker image build as separate jobs.

At the time of writing: 147 API tests, 25 web tests and 1 end-to-end smoke test, all passing. Beyond the smoke test, UI flows were checked manually and with scripted headless-Chrome runs during development.

## Deployment (Render + Neon)

1. **Neon:** create a project and copy the **pooled** connection string (for `DATABASE_URL`) and the **direct** one (for `DIRECT_URL`).
2. **Render:** create a _Web Service_ from this repository.
   - Runtime: _Docker_, with Dockerfile path `./Dockerfile` and context `.`. Leave the Docker command empty.
   - Health check path: `/api/health`.
3. **Environment variables:**
   - `NODE_ENV=production`
   - `DATABASE_URL`, `DIRECT_URL`
   - `SESSION_SECRET`: generate with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
   - `APP_ORIGIN=https://<service>.onrender.com`
   - `TMDB_API_TOKEN`
4. **Deploy.** The container runs `prisma migrate deploy` and then starts the server. Render's free tier has no pre-deploy hook ([decision 3](docs/decisions.md#3-migrations-run-on-container-start)).

`trust proxy` is enabled, so Secure cookies work behind Render's TLS proxy.

### Demo data (optional)

`npm run db:seed:demo` creates five demo users with personal and shared lists, about 40 movies, and varied "added by" and watched data. It runs from a developer machine against a database you name explicitly; it never reads `.env` and is not part of the production image.

```bash
SEED_DATABASE_URL='<connection string>' SEED_CONFIRM_HOST='<database host>' npm run db:seed:demo
```

- The script prints the demo account emails and a randomly generated password **once** (or uses `SEED_DEMO_PASSWORD`, at least 12 characters). Only an argon2 hash is stored, and the credentials are shared privately, never committed.
- Re-running replaces only the demo users and their own lists; real users are untouched.
- Anyone with the credentials can change the demo data, so re-run the script to reset it.

## Key decisions

These are summarised from [`docs/decisions.md`](docs/decisions.md), which gives the reasoning for each.

- **One unified list model.** Ownership is `list_members.role`; "shared" just means more than one member.
- **Server-side sessions, not JWT.** They can be revoked instantly and no token is reachable from JavaScript. CSRF is handled by an Origin check, SameSite=Lax and JSON-only bodies, with no token library.
- **The database enforces correctness** (unique keys, partial unique indexes), not application pre-checks. Membership is locked during writes, so a removed member can't keep writing.
- **TMDB behind one client** with a timeout, response validation and error mapping. Movie metadata is cached locally, so saved lists don't depend on TMDB. Reviews are fetched on demand and never stored.
- **Frontend state:** TanStack Query for server state; URL params for filters, search and destination list; local state for dialogs. Filtering and sorting run on the client because a list holds tens to hundreds of movies.
- **Accessibility first.** The brief's user has poor eyesight: 18 px body text, 44 px targets, a high-contrast palette, a visible focus ring, reduced-motion support, labelled controls.

## Trade-offs, limitations and future work

- **Free-tier hosting:** cold starts (~1 min). Migrations run at container start; a pre-deploy step would be better on a paid plan.
- **Single instance assumed:** the rate limiter uses in-memory storage; a shared store (Redis or Postgres) is needed for several instances.
- **No real-time updates:** other members' changes appear on refetch (window focus or navigation), not live.
- **Stale ratings:** movie metadata is persisted locally and refreshed from TMDB only when the movie is added to a list. Movies already in lists are never refreshed, so ratings can become stale; there is no periodic refresh. Reviews depend on TMDB coverage, which is thin for less-known titles.
- **Invite links:** one unrevoked link per list. The raw link is shown only once and can't be retrieved later; there is no per-recipient invitation, ban list or ownership transfer.
- **Not implemented:** list rename, account deletion, email verification, password reset.
- **Testing gaps:** no component tests and only one end-to-end smoke test (collaboration and invitations are covered by API tests, not in the browser). No formal accessibility audit (axe or Lighthouse) and no WCAG conformance claim; the measures listed above were applied and checked manually.
- **Bundle size:** the JS bundle is ~650 kB (~200 kB gzipped) with no route-level code splitting yet.
- **Shared types:** API DTO types are duplicated in the web app instead of coming from a shared package.

## AI usage disclosure

This project was built with an AI coding assistant (Claude, via Claude Code).

**Own decisions:**

- Analysing the requirements and defining the product scope.
- Selecting the technology stack and deployment architecture.
- Reviewing implementation plans and generated solutions.
- Identifying functional, security and concurrency issues.
- Performing manual browser checks and production deployment verification.
- Prioritising improvements within the assignment's time constraints.

**AI assistance:**

- Implementation planning and architectural discussions.
- Automated tests
- Supporting debugging, refactoring and verification.
- Drafting this documentation

Development followed an incremental approach, with each functional slice reviewed before proceeding to the next. Automated checks included formatting, linting, type checking, integration and unit tests, and production builds.

---

Movie data and images are provided by [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.
