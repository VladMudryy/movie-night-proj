import type { z } from 'zod';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import type { MovieSummary, Paginated, Review } from '../../modules/movies/movies.types.js';
import { toMovieFromDetails, toReviewsPage, toSearchPage } from './mapper.js';
import {
  tmdbGenreListSchema,
  tmdbMovieDetailsSchema,
  tmdbReviewsResponseSchema,
  tmdbSearchResponseSchema,
} from './schemas.js';

const BASE_URL = 'https://api.themoviedb.org/3';
const TIMEOUT_MS = 5_000;
const GENRE_TTL_MS = 24 * 60 * 60 * 1000;

const unavailable = () =>
  new AppError(
    503,
    'EXTERNAL_SERVICE_UNAVAILABLE',
    'The movie database is not responding right now. Please try again in a moment.',
  );

type FailureReason =
  'timeout' | 'network' | 'auth' | 'rate_limited' | 'upstream_error' | 'invalid_response';

function logFailure(reason: FailureReason, fields: Record<string, unknown>) {
  const level = reason === 'auth' ? 'error' : 'warn';
  logger[level]({ integration: 'tmdb', reason, ...fields }, `TMDB request failed: ${reason}`);
}

async function tmdbGet<S extends z.ZodType>(
  path: string,
  params: Record<string, string | number>,
  schema: S,
): Promise<z.infer<S>> {
  if (!env.TMDB_API_TOKEN) {
    throw new AppError(
      503,
      'TMDB_NOT_CONFIGURED',
      'The movie database is not configured on this server.',
    );
  }

  const url = new URL(BASE_URL + path);
  url.searchParams.set('language', 'en-US');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${env.TMDB_API_TOKEN}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const e = err as { name?: string; cause?: { code?: string } };
    if (e.name === 'TimeoutError' || e.name === 'AbortError') {
      logFailure('timeout', { path, timeoutMs: TIMEOUT_MS });
    } else {
      logFailure('network', { path, errorName: e.name, errorCode: e.cause?.code });
    }
    throw unavailable();
  }

  if (res.status === 404) throw new AppError(404, 'MOVIE_NOT_FOUND', 'Movie not found');
  if (!res.ok) {
    if (res.status === 401) {
      logFailure('auth', { path, status: 401, hint: 'Check the TMDB_API_TOKEN configuration' });
    } else if (res.status === 429) {
      logFailure('rate_limited', { path, status: 429, retryAfter: res.headers.get('retry-after') });
    } else {
      logFailure('upstream_error', { path, status: res.status });
    }
    throw unavailable();
  }

  const parsed = schema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) {
    logFailure('invalid_response', {
      path,
      issues: parsed.error.issues
        .slice(0, 3)
        .map((i) => ({ path: i.path.join('.'), code: i.code })),
    });
    throw unavailable();
  }
  return parsed.data;
}

let genreCache: { map: Map<number, string>; expiresAt: number } | undefined;
let genreInFlight: Promise<Map<number, string>> | undefined;

export async function getGenreMap(): Promise<Map<number, string>> {
  if (genreCache && genreCache.expiresAt > Date.now()) return genreCache.map;
  genreInFlight ??= tmdbGet('/genre/movie/list', {}, tmdbGenreListSchema)
    .then(({ genres }) => {
      const map = new Map(genres.map((g) => [g.id, g.name]));
      genreCache = { map, expiresAt: Date.now() + GENRE_TTL_MS };
      return map;
    })
    .finally(() => {
      genreInFlight = undefined;
    });
  return genreInFlight;
}

export function resetGenreCache() {
  genreCache = undefined;
}

export async function searchMovies(query: string, page: number): Promise<Paginated<MovieSummary>> {
  const [raw, genreMap] = await Promise.all([
    tmdbGet('/search/movie', { query, page, include_adult: 'false' }, tmdbSearchResponseSchema),
    getGenreMap(),
  ]);
  return toSearchPage(raw, genreMap);
}

export async function getMovie(tmdbId: number): Promise<MovieSummary> {
  return toMovieFromDetails(await tmdbGet(`/movie/${tmdbId}`, {}, tmdbMovieDetailsSchema));
}

export async function getMovieReviews(tmdbId: number, page: number): Promise<Paginated<Review>> {
  return toReviewsPage(
    await tmdbGet(`/movie/${tmdbId}/reviews`, { page }, tmdbReviewsResponseSchema),
  );
}
