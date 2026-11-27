# API reference

Base path: `/api`. JSON in, JSON out. The same server also serves the web app, so the browser always calls the API from the same origin.

## Conventions

### Authentication

- Session cookie `mn.sid`: `HttpOnly`, `SameSite=Lax`, and `Secure` when `APP_ORIGIN` is https. It has a 7-day sliding expiry.
- `register` and `login` create a fresh session ID; `logout` destroys the session on the server.
- `GET /api/health`, `GET /api/auth/register-token` and `POST /api/auth/register|login|logout` are public. Every other endpoint requires an authenticated session; without one the response is `401 UNAUTHENTICATED`. Logout always returns 204, so it is safe to repeat.

### CSRF and content type

For every request other than `GET`, `HEAD` or `OPTIONS`:

- the `Origin` header must equal `APP_ORIGIN`. If `Origin` is missing, `Sec-Fetch-Site: same-origin` is accepted instead. Otherwise the response is `403 CSRF_REJECTED`.
- a request body, if present, must be `Content-Type: application/json`. Otherwise the response is `415 UNSUPPORTED_MEDIA_TYPE`.

Bodies are limited to 10 kB. Browsers set `Origin` automatically; scripts must send it explicitly (see the [curl examples](#curl-walkthrough)).

### Validation

Bodies, path parameters and query strings are validated with strict Zod schemas, so unknown fields are rejected. A failure returns `400 VALIDATION_ERROR` with one entry per problem in `details`:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "details": [{ "path": "password", "message": "Password must be at least 8 characters" }]
  }
}
```

### Error format

All errors share one envelope: `{ "error": { "code": string, "message": string, "details"?: unknown } }`. Messages are safe to show to users. Unexpected failures return `500 INTERNAL_ERROR` without internal details.

| Status | Codes                                                                                                             |
| ------ | ----------------------------------------------------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`, `BAD_REQUEST` (malformed JSON), `REGISTRATION_REJECTED`                                       |
| 401    | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`                                                                          |
| 403    | `CSRF_REJECTED`, `FORBIDDEN`, `OWNER_CANNOT_LEAVE`                                                                |
| 404    | `NOT_FOUND`, `LIST_NOT_FOUND`, `MOVIE_NOT_FOUND`, `MOVIE_NOT_IN_LIST`, `MEMBER_NOT_FOUND`, `INVITATION_NOT_FOUND` |
| 409    | `EMAIL_TAKEN`, `ALREADY_IN_LIST`                                                                                  |
| 410    | `INVITATION_EXPIRED`, `INVITATION_REVOKED`                                                                        |
| 415    | `UNSUPPORTED_MEDIA_TYPE`                                                                                          |
| 429    | `TOO_MANY_REQUESTS`                                                                                               |
| 503    | `EXTERNAL_SERVICE_UNAVAILABLE`, `EXTERNAL_RATE_LIMITED`, `TMDB_NOT_CONFIGURED`                                    |

### Authorization

For routes under `/api/lists/:listId`, the caller's membership in that list decides the outcome:

- Not a member, or a malformed `listId`: `404 LIST_NOT_FOUND`. A private list looks the same as one that doesn't exist.
- A member calling an owner-only route: `403 FORBIDDEN`.

Writes re-check membership under a row lock inside their transaction, so a member removed while a request is in flight cannot modify the list afterwards. The README has the full [authorization matrix](../README.md#authorization).

### Rate limits

| Scope                                | Limit                                                                                        | Key     |
| ------------------------------------ | -------------------------------------------------------------------------------------------- | ------- |
| `POST /auth/register`, `/auth/login` | 10 attempts per 15 min (`AUTH_RATE_LIMIT_MAX`)                                               | IP      |
| `POST /auth/register`                | 5 successful registrations per hour (`REGISTER_RATE_LIMIT_MAX`); failed attempts don't count | IP      |
| `POST /lists/:listId/invitations`    | 20 per 15 min                                                                                | user id |

When a limit is exceeded the response is `429 TOO_MANY_REQUESTS`, with the standard `RateLimit` and `RateLimit-Policy` headers. The counters live in server memory, which is fine because the app runs as a single instance.

### Third-party failures (TMDB)

TMDB is called only for search, reviews, and adding a movie to a list (to refresh its metadata). Each call has a 5 s timeout.

| Situation                                               | Response                                                                                                                           |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| TMDB returns 404 for a movie                            | `404 MOVIE_NOT_FOUND`                                                                                                              |
| Timeout, network error, 401, 5xx or an invalid response | `503 EXTERNAL_SERVICE_UNAVAILABLE`. The server logs the exact cause; the token is never logged                                     |
| TMDB rate limit (429)                                   | `503 EXTERNAL_RATE_LIMITED`, with a `Retry-After` header (1–300 s) when TMDB sends one. The web app never retries it automatically |
| Server has no `TMDB_API_TOKEN`                          | `503 TMDB_NOT_CONFIGURED`                                                                                                          |

- Saved lists are read only from PostgreSQL, so they keep working during an outage.
- Adding a movie that's already stored still works during an outage, using the stored copy; adding one we've never seen returns 503.

## Endpoints

### Health

| Method | Path          | Response                                                                        |
| ------ | ------------- | ------------------------------------------------------------------------------- |
| GET    | `/api/health` | `200 {"status":"ok","db":"ok"}`, or `503 {"status":"error","db":"unreachable"}` |

### Auth

| Method | Path                       | Body                                                                   | Success                                    | Errors                                                    |
| ------ | -------------------------- | ---------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------- |
| GET    | `/api/auth/register-token` | none                                                                   | `200 { token }`, `Cache-Control: no-store` |                                                           |
| POST   | `/api/auth/register`       | `{ email, password (8–128), displayName (1–50), formToken, website? }` | `201 { user }` + cookie                    | 400 incl. `REGISTRATION_REJECTED`, 409 `EMAIL_TAKEN`, 429 |
| POST   | `/api/auth/login`          | `{ email, password }`                                                  | `200 { user }` + cookie                    | 400, 401 `INVALID_CREDENTIALS`, 429                       |
| POST   | `/api/auth/logout`         | none                                                                   | `204`, cookie cleared                      |                                                           |
| GET    | `/api/auth/me`             | none                                                                   | `200 { user }`                             | 401                                                       |

`user` is `{ id, email, displayName }`. Emails are trimmed and lower-cased before they are stored or compared.

**Bot protection on registration:**

- `formToken` is the value from `GET /api/auth/register-token`: an HMAC-signed issue time, with nothing stored on the server.
- Registration is accepted only between 2 seconds (`REGISTER_MIN_FILL_MS`) and 1 hour after the token was issued.
- `website` is a honeypot that real users never see; it must be absent or empty.
- Any failure returns the same `400 REGISTRATION_REJECTED`, so bots learn nothing. The specific reason is logged on the server.

### Lists

| Method | Path                                 | Role   | Body / notes                                           | Success                                                               |
| ------ | ------------------------------------ | ------ | ------------------------------------------------------ | --------------------------------------------------------------------- |
| GET    | `/api/lists`                         | any    | the caller's lists                                     | `200 ListSummary[]`                                                   |
| POST   | `/api/lists`                         | any    | `{ name (1–100) }`                                     | `201 ListSummary`                                                     |
| GET    | `/api/lists/:listId`                 | member | members + `activeInvitation` (owner only)              | `200 ListDetail`                                                      |
| DELETE | `/api/lists/:listId`                 | owner  | cascades to entries, members, invitations              | `204`                                                                 |
| GET    | `/api/lists/:listId/movies`          | member | newest first                                           | `200 ListEntry[]`                                                     |
| POST   | `/api/lists/:listId/movies`          | member | `{ tmdbId }`; metadata is always fetched by the server | `201 ListEntry`; 409 `ALREADY_IN_LIST`, 404 `MOVIE_NOT_FOUND`, 503    |
| PATCH  | `/api/lists/:listId/movies/:movieId` | member | `{ watched: boolean }`                                 | `200 ListEntry`; 404 `MOVIE_NOT_IN_LIST`                              |
| DELETE | `/api/lists/:listId/movies/:movieId` | member |                                                        | `204`; 404 `MOVIE_NOT_IN_LIST`                                        |
| DELETE | `/api/lists/:listId/members/:userId` | member | yourself = leave; another user = owner only            | `204`; 403 `OWNER_CANNOT_LEAVE` / `FORBIDDEN`, 404 `MEMBER_NOT_FOUND` |

```jsonc
// ListSummary
{ "id": "uuid", "name": "My watchlist", "role": "OWNER", "memberCount": 2, "movieCount": 12 }

// ListDetail
{
  "id": "uuid", "name": "My watchlist", "role": "OWNER",
  "members": [{ "userId": "uuid", "displayName": "Alex", "role": "OWNER" }],
  "activeInvitation": { "expiresAt": "2026-12-04T11:44:00.000Z", "createdAt": "…" } // owner only; null if none
}

// ListEntry
{
  "movie": {
    "id": "uuid", "tmdbId": 157336, "title": "Interstellar", "overview": "…",
    "releaseDate": "2014-11-05", "releaseYear": 2014, "posterPath": "/abc.jpg",
    "voteAverage": 8.5, "voteCount": 37000, "genres": ["Adventure", "Drama", "Science Fiction"]
  },
  "addedAt": "…", "addedBy": { "id": "uuid", "displayName": "Alex" },
  "watched": true, "watchedAt": "…", "watchedBy": { "id": "uuid", "displayName": "Maria" }
}
```

Notes on the shapes:

- `voteAverage` is `null` when a movie has no votes; it is never shown as "0/10".
- `addedBy` and `watchedBy` are `null` if that user's account was deleted.
- Display names are returned; other members' email addresses never are.

### Invitations

| Method | Path                             | Role      | Success                                                                        | Errors                                                                      |
| ------ | -------------------------------- | --------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| POST   | `/api/lists/:listId/invitations` | owner     | `201 { url, expiresAt }`; the previous link is revoked in the same transaction | 403, 404, 429                                                               |
| DELETE | `/api/lists/:listId/invitations` | owner     | `204`; every unrevoked link is revoked, existing members stay                  | 403, 404                                                                    |
| GET    | `/api/invitations/:token`        | logged in | `200 { listId, listName, ownerName, memberCount, alreadyMember, expiresAt }`   | 404 `INVITATION_NOT_FOUND`, 410 `INVITATION_EXPIRED` / `INVITATION_REVOKED` |
| POST   | `/api/invitations/:token/accept` | logged in | `200 { listId, joined }`; `joined: false` if already a member (safe to repeat) | 404, 410                                                                    |

- `url` is `${APP_ORIGIN}/invite/<token>`. The token is 32 random bytes in base64url. It appears only in this response: the database stores its SHA-256 hash, and logs show `[token]` instead.
- Link creation and invite preview responses are sent with `Cache-Control: no-store`.

### Movies (TMDB)

| Method | Path                          | Query                                            | Success                                            |
| ------ | ----------------------------- | ------------------------------------------------ | -------------------------------------------------- |
| GET    | `/api/movies/search`          | `query` (1–100 chars), `page` (1–500, default 1) | `200 Paginated<MovieSummary>`                      |
| GET    | `/api/movies/:tmdbId/reviews` | `page` (1–500, default 1)                        | `200 Paginated<Review>`, `Cache-Control: no-store` |

```jsonc
// Paginated<T>
{ "page": 1, "totalPages": 2, "totalResults": 22, "results": [/* T */] }

// MovieSummary: same as ListEntry.movie, without "id"

// Review (content is plain text; it is never parsed as HTML or Markdown)
{
  "id": "5463856c…", "author": "Reno", "rating": 9,
  "createdAt": "2014-11-12T16:06:04.000Z", "updatedAt": null,
  "content": "…", "url": "https://www.themoviedb.org/review/5463856c…"
}
```

Review fields are cleaned before they're returned:

- `rating` is `null` when it's missing or outside 0–10.
- `url` is kept only if it uses https and its hostname is `themoviedb.org` or a subdomain of it; otherwise it's `null`.
- `content` has its whitespace tidied and is capped at 20,000 characters.
- Reviews are never stored on the server; the web app caches them for 10 minutes.

## curl walkthrough

These examples target the Docker Compose app (`APP_ORIGIN=http://localhost:3000`). A cookie jar keeps the session between calls. Every request sends `Origin`, which the state-changing ones need.

```bash
API=http://localhost:3000/api
C=(-sS -b cookies.txt -c cookies.txt -H 'Origin: http://localhost:3000' -H 'Content-Type: application/json')

# Register (starts a session): get a form token, wait like a human (>= 2 s), submit
TOKEN=$(curl "${C[@]}" "$API/auth/register-token" | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
sleep 2
curl "${C[@]}" -X POST "$API/auth/register" \
  -d "{\"email\":\"alex@example.com\",\"password\":\"correct horse battery\",\"displayName\":\"Alex\",\"formToken\":\"$TOKEN\"}"

# The caller's lists ("My watchlist" is created on registration)
LIST=$(curl "${C[@]}" "$API/lists" | node -pe 'JSON.parse(require("fs").readFileSync(0))[0].id')

# Search TMDB, then add Interstellar (TMDB id 157336) by id
curl "${C[@]}" "$API/movies/search?query=interstellar" | head -c 300; echo
curl "${C[@]}" -X POST "$API/lists/$LIST/movies" -d '{"tmdbId":157336}'

# Adding it again -> 409 ALREADY_IN_LIST
curl "${C[@]}" -o /dev/null -w '%{http_code}\n' -X POST "$API/lists/$LIST/movies" -d '{"tmdbId":157336}'

# A state-changing request without Origin -> 403 CSRF_REJECTED
curl -sS -b cookies.txt -X POST "$API/lists" -H 'Content-Type: application/json' -d '{"name":"x"}'

# Create an invite link (owner only)
curl "${C[@]}" -X POST "$API/lists/$LIST/invitations"
```

`search` and adding an unknown movie need `TMDB_API_TOKEN`. Without it they return `503 TMDB_NOT_CONFIGURED`.
