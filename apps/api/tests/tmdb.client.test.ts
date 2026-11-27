import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import {
  getMovie,
  getMovieReviews,
  parseRetryAfter,
  resetGenreCache,
  searchMovies,
} from '../src/integrations/tmdb/client.js';
import { normalizeReviewContent, REVIEW_MAX_LENGTH } from '../src/integrations/tmdb/mapper.js';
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

describe('TMDB client — reviews', () => {
  const review = (overrides: Record<string, unknown> = {}) => ({
    id: 'r1',
    author: 'janec',
    author_details: { name: 'Jane Critic', username: 'janec', avatar_path: '/a.jpg', rating: 8 },
    content: 'Great.',
    created_at: '2015-01-02T10:00:00.000Z',
    updated_at: '2015-01-03T10:00:00.000Z',
    url: 'https://www.themoviedb.org/review/r1',
    iso_639_1: 'en',
    ...overrides,
  });

  it('maps reviews to our shape and requests the right page', async () => {
    const fetchMock = stubTmdb({
      '/movie/157336/reviews': () =>
        json({ id: 157336, page: 2, total_pages: 700, total_results: 3, results: [review()] }),
    });

    const page = await getMovieReviews(157336, 2);

    expect(page).toEqual({
      page: 2,
      totalPages: 500,
      totalResults: 3,
      results: [
        {
          id: 'r1',
          author: 'Jane Critic',
          rating: 8,
          createdAt: '2015-01-02T10:00:00.000Z',
          updatedAt: '2015-01-03T10:00:00.000Z',
          content: 'Great.',
          url: 'https://www.themoviedb.org/review/r1',
        },
      ],
    });
    expect(new URL(String(fetchMock.mock.calls[0]?.[0])).searchParams.get('page')).toBe('2');
  });

  it('falls back sensibly for missing author name, rating and dates', async () => {
    stubTmdb({
      '/movie/1/reviews': () =>
        json({
          page: 1,
          total_pages: 1,
          total_results: 3,
          results: [
            review({ author_details: { name: '', username: 'janec', rating: null } }),
            review({ id: 'r2', author: '', author_details: null, created_at: 'not a date' }),
            review({ id: 'r3', author_details: { name: 'X', rating: 11 } }),
          ],
        }),
    });
    const { results } = await getMovieReviews(1, 1);
    expect(results.map((r) => [r.author, r.rating, r.createdAt])).toEqual([
      ['janec', null, '2015-01-02T10:00:00.000Z'],
      ['Anonymous', null, null],
      ['X', null, '2015-01-02T10:00:00.000Z'],
    ]);
  });

  it('keeps markup as literal text, drops unsafe links and malformed or empty reviews', async () => {
    const markup = '<script>alert(1)</script> **bold** <img src=x onerror=alert(1)>';
    stubTmdb({
      '/movie/1/reviews': () =>
        json({
          page: 1,
          total_pages: 1,
          total_results: 10,
          results: [
            review({ content: markup, url: 'javascript:alert(1)' }),
            review({ id: 'r2', url: 'http://www.themoviedb.org/review/r2' }),
            review({ id: 'r3', url: 'https://evil.example/themoviedb.org' }),
            review({ id: 'r4', url: 'https://themoviedb.org.evil.example/review/r4' }),
            review({ id: 'r5', url: 'https://evil-themoviedb.org/review/r5' }),
            review({ id: 'r6', url: 'https://www.themoviedb.org@evil.example/review/r6' }),
            review({ id: 'r7', url: 'https://evil.example/?next=www.themoviedb.org' }),
            review({ id: 'r8', url: 'not a url' }),
            review({ id: 'empty', content: '  \n\n ' }),
            { id: 'malformed' },
          ],
        }),
    });
    const { results } = await getMovieReviews(1, 1);
    expect(results.map((r) => r.id)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8']);
    expect(results[0]).toMatchObject({ content: markup, url: null });
    expect(results.every((r) => r.url === null)).toBe(true);
  });

  it('accepts https links on themoviedb.org and its subdomains', async () => {
    stubTmdb({
      '/movie/1/reviews': () =>
        json({
          page: 1,
          total_pages: 1,
          total_results: 2,
          results: [
            review({ url: 'https://themoviedb.org/review/r1' }),
            review({ id: 'r2', url: 'https://www.themoviedb.org/review/r2' }),
          ],
        }),
    });
    const { results } = await getMovieReviews(1, 1);
    expect(results.map((r) => r.url)).toEqual([
      'https://themoviedb.org/review/r1',
      'https://www.themoviedb.org/review/r2',
    ]);
  });

  it('normalizes whitespace and caps very long content', () => {
    expect(normalizeReviewContent('  Line one  \r\n\r\n\r\n\r\nLine two\t\r\nend  ')).toBe(
      'Line one\n\nLine two\nend',
    );
    const long = normalizeReviewContent('word '.repeat(REVIEW_MAX_LENGTH));
    expect(long.length).toBeLessThanOrEqual(REVIEW_MAX_LENGTH + 1);
    expect(long.endsWith('…')).toBe(true);
  });

  it('maps TMDB failures like every other call', async () => {
    stubTmdb({ '/movie/1/reviews': () => json({}, 404) });
    await expect(getMovieReviews(1, 1)).rejects.toMatchObject({ code: 'MOVIE_NOT_FOUND' });
    stubTmdb({ '/movie/1/reviews': () => json({}, 500) });
    await expect(getMovieReviews(1, 1)).rejects.toMatchObject({
      status: 503,
      code: 'EXTERNAL_SERVICE_UNAVAILABLE',
    });
  });
});

describe('TMDB client — failure mapping', () => {
  it.each([
    ['a 500', () => json({}, 500)],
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

  it('turns a 429 into EXTERNAL_RATE_LIMITED and passes Retry-After on', async () => {
    stubTmdb({
      '/movie/1': () => new Response('{}', { status: 429, headers: { 'Retry-After': '12' } }),
    });
    await expect(getMovie(1)).rejects.toMatchObject({
      status: 503,
      code: 'EXTERNAL_RATE_LIMITED',
      retryAfterSeconds: 12,
    });
    stubTmdb({ '/movie/1': () => json({}, 429) });
    await expect(getMovie(1)).rejects.toMatchObject({
      code: 'EXTERNAL_RATE_LIMITED',
      retryAfterSeconds: undefined,
    });
  });

  it('parses Retry-After as seconds or an HTTP date, clamped to 1–300 s', () => {
    const now = Date.parse('2026-11-27T12:00:00Z');
    expect(parseRetryAfter('7', now)).toBe(7);
    expect(parseRetryAfter('0', now)).toBe(1);
    expect(parseRetryAfter('99999', now)).toBe(300);
    expect(parseRetryAfter('Fri, 27 Nov 2026 12:00:30 GMT', now)).toBe(30);
    expect(parseRetryAfter('Fri, 27 Nov 2026 11:00:00 GMT', now)).toBeUndefined();
    expect(parseRetryAfter('soon', now)).toBeUndefined();
    expect(parseRetryAfter(null, now)).toBeUndefined();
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
