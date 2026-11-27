import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import { getMovie, resetGenreCache, searchMovies } from '../src/integrations/tmdb/client.js';
import { closeDb } from '../src/lib/db.js';

afterAll(closeDb);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const genreList = {
  genres: [
    { id: 878, name: 'Science Fiction' },
    { id: 18, name: 'Drama' },
  ],
};

/** Routes stubbed fetch calls by TMDB path. */
function stubTmdb(routes: Record<string, () => Response | Promise<Response>>) {
  const fetchMock = vi.fn(async (input: URL | string) => {
    const url = new URL(String(input));
    const handler = routes[url.pathname.replace('/3', '')];
    if (!handler) throw new Error(`unexpected TMDB path ${url.pathname}`);
    return handler();
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => resetGenreCache());

describe('TMDB client — mapping', () => {
  it('maps search results to our shape, resolving genre ids and dropping unknown fields', async () => {
    const fetchMock = stubTmdb({
      '/genre/movie/list': () => json(genreList),
      '/search/movie': () =>
        json({
          page: 1,
          total_pages: 900,
          total_results: 2,
          results: [
            {
              id: 157336,
              title: 'Interstellar',
              overview: ' Space. ',
              release_date: '2014-11-05',
              poster_path: '/p.jpg',
              vote_average: 8.456,
              vote_count: 37000,
              genre_ids: [878, 18, 999],
              adult: false,
              popularity: 123,
            },
            {
              id: 2,
              title: 'Unreleased',
              release_date: '',
              poster_path: null,
              vote_average: 0,
              vote_count: 0,
              genre_ids: [],
            },
            { title: 'Malformed — no id' },
          ],
        }),
    });

    const page = await searchMovies('interstellar', 1);

    expect(page.totalPages).toBe(500); // TMDB caps paging at 500
    expect(page.results).toEqual([
      {
        tmdbId: 157336,
        title: 'Interstellar',
        overview: 'Space.',
        releaseDate: '2014-11-05',
        releaseYear: 2014,
        posterPath: '/p.jpg',
        voteAverage: 8.5,
        voteCount: 37000,
        genres: ['Science Fiction', 'Drama'],
      },
      {
        tmdbId: 2,
        title: 'Unreleased',
        overview: null,
        releaseDate: null,
        releaseYear: null,
        posterPath: null,
        voteAverage: null, // 0 votes = unrated, not "0/10"
        voteCount: 0,
        genres: [],
      },
    ]);

    const searchCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/search/movie'));
    const init = (searchCall as unknown as [URL, RequestInit])[1];
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-tmdb-token-not-real');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('maps movie details (genres as objects)', async () => {
    stubTmdb({
      '/movie/157336': () =>
        json({
          id: 157336,
          title: 'Interstellar',
          release_date: '2014-11-05',
          vote_average: 8.4,
          vote_count: 10,
          genres: [{ id: 878, name: 'Science Fiction' }],
        }),
    });
    const movie = await getMovie(157336);
    expect(movie).toMatchObject({ tmdbId: 157336, genres: ['Science Fiction'], releaseYear: 2014 });
  });

  it('caches the genre list between searches', async () => {
    const search = () => json({ page: 1, total_pages: 1, total_results: 0, results: [] });
    const fetchMock = stubTmdb({
      '/genre/movie/list': () => json(genreList),
      '/search/movie': search,
    });
    await searchMovies('a', 1);
    await searchMovies('b', 1);
    const genreCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes('/genre/'));
    expect(genreCalls).toHaveLength(1);
  });
});

describe('TMDB client — failure mapping', () => {
  it.each([
    ['a 500', () => json({}, 500)],
    ['a 429 rate limit', () => json({}, 429)],
    ['a 401 bad token', () => json({}, 401)],
    ['an unexpected body', () => json({ nope: true })],
    ['a timeout', () => Promise.reject(new DOMException('timed out', 'TimeoutError'))],
    ['a network error', () => Promise.reject(new TypeError('fetch failed'))],
  ])('turns %s into 503 EXTERNAL_SERVICE_UNAVAILABLE', async (_label, response) => {
    stubTmdb({ '/movie/1': response });
    await expect(getMovie(1)).rejects.toMatchObject({
      status: 503,
      code: 'EXTERNAL_SERVICE_UNAVAILABLE',
    });
  });

  it('turns a 404 into MOVIE_NOT_FOUND', async () => {
    stubTmdb({ '/movie/1': () => json({}, 404) });
    await expect(getMovie(1)).rejects.toMatchObject({ status: 404, code: 'MOVIE_NOT_FOUND' });
  });

  it('reports TMDB_NOT_CONFIGURED without calling the network when no token is set', async () => {
    const fetchMock = stubTmdb({});
    const original = env.TMDB_API_TOKEN;
    env.TMDB_API_TOKEN = undefined;
    try {
      await expect(getMovie(1)).rejects.toMatchObject({ status: 503, code: 'TMDB_NOT_CONFIGURED' });
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      env.TMDB_API_TOKEN = original;
    }
  });
});

describe('TMDB client — failure logging', () => {
  async function capture(response: () => Response | Promise<Response>) {
    const { logger } = await import('../src/lib/logger.js');
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    stubTmdb({ '/search/movie': response, '/genre/movie/list': () => json(genreList) });
    await searchMovies('my secret search', 1).catch(() => undefined);
    const calls = [...warn.mock.calls, ...error.mock.calls].map(
      ([fields]) => fields as Record<string, unknown>,
    );
    const level = error.mock.calls.length > 0 ? 'error' : 'warn';
    warn.mockRestore();
    error.mockRestore();
    return { fields: calls[0] ?? {}, serialized: JSON.stringify(calls), level };
  }

  it.each([
    ['auth', 'error', () => json({ status_message: 'Invalid API key' }, 401)],
    [
      'rate_limited',
      'warn',
      () => new Response('{}', { status: 429, headers: { 'Retry-After': '10' } }),
    ],
    ['upstream_error', 'warn', () => json({}, 502)],
    ['timeout', 'warn', () => Promise.reject(new DOMException('timed out', 'TimeoutError'))],
    [
      'network',
      'warn',
      () => Promise.reject(new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } })),
    ],
    ['invalid_response', 'warn', () => json({ unexpected: true })],
  ])('logs reason "%s" at %s level', async (reason, expectedLevel, response) => {
    const { fields, serialized, level } = await capture(response);

    expect(fields).toMatchObject({ integration: 'tmdb', reason, path: '/search/movie' });
    expect(level).toBe(expectedLevel);
    // Never log credentials or the user's search terms.
    expect(serialized).not.toContain('test-tmdb-token-not-real');
    expect(serialized).not.toContain('Bearer');
    expect(serialized).not.toContain('my secret search');
  });

  it('includes useful diagnostics: retry-after for 429, error code for network failures', async () => {
    expect(
      (await capture(() => new Response('{}', { status: 429, headers: { 'Retry-After': '10' } })))
        .fields,
    ).toMatchObject({ retryAfter: '10' });
    expect(
      (
        await capture(() =>
          Promise.reject(new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } })),
        )
      ).fields,
    ).toMatchObject({ errorCode: 'ENOTFOUND' });
  });
});
