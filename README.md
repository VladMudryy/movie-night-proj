# Movie Night

Shared movie watchlists for you and your people. Haufe technical challenge.

> 🚧 Work in progress. This README is completed in the final phase (architecture, security, trade-offs, etc.).

## Quick start

Requirements: Node 24 LTS (`.nvmrc`), Docker.

### Run everything in containers

```bash
cp .env.example .env
docker compose up --build
# → http://localhost:3000
```

### Local development (hot reload)

```bash
cp .env.example .env
npm install
docker compose up -d db        # Postgres 17 (also creates the movienight_test DB)
npm run db:deploy              # apply migrations
npm run dev                    # API on :3000, web on http://localhost:5173 (proxies /api)
```

### Quality checks

```bash
npm run lint
npm run typecheck
npm test                       # integration tests against the isolated movienight_test DB
npm run build
```

## Project layout

```
apps/api   Express 5 + Prisma 7 REST API (also serves the built web app in production)
apps/web   React + Vite + MUI single-page app
```

### Frontend structure (`apps/web/src`)

```
app/        router, providers, theme, layout, route guards
pages/      one folder per route; composes features (list/, search/, invite/, auth/, home/)
features/   domain code: auth, lists, movies, invitations
            each has api.ts (React Query hooks + query keys), components, pure helpers + tests
shared/     domain-agnostic: api/ (fetch wrapper, DTO types), hooks/, lib/, ui/
```

Imports flow one way: `app → pages → features → shared`. A feature may use another feature only
through its `api.ts`. ESLint (`no-restricted-imports`) enforces both rules.

See [`docs/decisions.md`](docs/decisions.md) for architectural decisions.

---

Movie data and images are provided by [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.
