import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as tmdb from '../src/integrations/tmdb/client.js';
import { AppError } from '../src/lib/errors.js';
import { closeDb, prisma } from '../src/lib/db.js';
import { arrival, interstellar, reviewsPage } from './fixtures/movies.js';
import { firstListId, registeredClient, resetDb } from './helpers/index.js';

vi.mock('../src/integrations/tmdb/client.js');

const app = createApp({ authRateLimit: 1000 });

beforeEach(async () => {
  await resetDb();
  vi.mocked(tmdb.searchMovies).mockReset();
  vi.mocked(tmdb.getMovieReviews).mockReset();
  vi.mocked(tmdb.getMovie).mockReset();
});
afterAll(closeDb);

describe('GET /api/movies/search', () => {
  it('requires authentication', async () => {
    await request(app).get('/api/movies/search?query=alien').expect(401);
    expect(tmdb.searchMovies).not.toHaveBeenCalled();
  });

  it('returns mapped TMDB results', async () => {
    const { agent } = await registeredClient(app);
    const page = { page: 2, totalPages: 3, totalResults: 41, results: [interstellar, arrival] };
    vi.mocked(tmdb.searchMovies).mockResolvedValue(page);

    const res = await agent
      .get('/api/movies/search')
      .query({ query: '  space  ', page: 2 })
      .expect(200);

    expect(res.body).toEqual(page);
    expect(tmdb.searchMovies).toHaveBeenCalledWith('space', 2);
  });

  it.each([
    ['missing query', {}],
    ['blank query', { query: '   ' }],
    ['too long query', { query: 'x'.repeat(101) }],
    ['page 0', { query: 'a', page: 0 }],
    ['page over 500', { query: 'a', page: 501 }],
    ['unknown param', { query: 'a', admin: 1 }],
  ])('rejects %s with 400', async (_label, query) => {
    const { agent } = await registeredClient(app);
    const res = await agent.get('/api/movies/search').query(query).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('passes a TMDB rate limit on as 503 EXTERNAL_RATE_LIMITED with Retry-After', async () => {
    const { agent } = await registeredClient(app);
    vi.mocked(tmdb.searchMovies).mockRejectedValue(
      new AppError(503, 'EXTERNAL_RATE_LIMITED', 'busy', undefined, 9),
    );
    const res = await agent.get('/api/movies/search?query=alien').expect(503);
    expect(res.body.error.code).toBe('EXTERNAL_RATE_LIMITED');
    expect(res.headers['retry-after']).toBe('9');
  });

  it('surfaces TMDB outages as 503 with a friendly message', async () => {
    const { agent } = await registeredClient(app);
    vi.mocked(tmdb.searchMovies).mockRejectedValue(
      new AppError(503, 'EXTERNAL_SERVICE_UNAVAILABLE', 'The movie database is not responding.'),
    );
    const res = await agent.get('/api/movies/search?query=alien').expect(503);
    expect(res.body.error.code).toBe('EXTERNAL_SERVICE_UNAVAILABLE');
  });
});

describe('GET /api/movies/:tmdbId/reviews', () => {
  const tmdbDown = () =>
    new AppError(503, 'EXTERNAL_SERVICE_UNAVAILABLE', 'The movie database is not responding.');

  it('requires authentication', async () => {
    await request(app).get('/api/movies/157336/reviews').expect(401);
    expect(tmdb.getMovieReviews).not.toHaveBeenCalled();
  });

  it('returns mapped reviews, defaults to page 1 and is never stored by HTTP caches', async () => {
    const { agent } = await registeredClient(app);
    vi.mocked(tmdb.getMovieReviews).mockResolvedValue(reviewsPage);

    const res = await agent.get('/api/movies/157336/reviews').expect(200);

    expect(res.body).toEqual(reviewsPage);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(tmdb.getMovieReviews).toHaveBeenCalledWith(157336, 1);
  });

  it('passes the requested page through', async () => {
    const { agent } = await registeredClient(app);
    vi.mocked(tmdb.getMovieReviews).mockResolvedValue({ ...reviewsPage, page: 2 });
    await agent.get('/api/movies/157336/reviews?page=2').expect(200);
    expect(tmdb.getMovieReviews).toHaveBeenCalledWith(157336, 2);
  });

  it.each([
    ['a non-numeric id', '/api/movies/abc/reviews'],
    ['a negative id', '/api/movies/-5/reviews'],
    ['an id above int4', '/api/movies/9999999999/reviews'],
    ['page 0', '/api/movies/1/reviews?page=0'],
    ['page over 500', '/api/movies/1/reviews?page=501'],
    ['an unknown param', '/api/movies/1/reviews?sort=new'],
  ])('rejects %s with 400', async (_label, url) => {
    const { agent } = await registeredClient(app);
    const res = await agent.get(url).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(tmdb.getMovieReviews).not.toHaveBeenCalled();
  });

  it('returns 404 for a movie TMDB does not know', async () => {
    const { agent } = await registeredClient(app);
    vi.mocked(tmdb.getMovieReviews).mockRejectedValue(
      new AppError(404, 'MOVIE_NOT_FOUND', 'Movie not found'),
    );
    const res = await agent.get('/api/movies/1/reviews').expect(404);
    expect(res.body.error.code).toBe('MOVIE_NOT_FOUND');
  });

  it('surfaces TMDB outages as 503 while saved lists keep working', async () => {
    const { agent, user } = await registeredClient(app);
    vi.mocked(tmdb.getMovie).mockResolvedValue(interstellar);
    const listId = await firstListId(user.id);
    await agent
      .post(`/api/lists/${listId}/movies`)
      .send({ tmdbId: interstellar.tmdbId })
      .expect(201);
    vi.mocked(tmdb.getMovie).mockRejectedValue(tmdbDown());
    vi.mocked(tmdb.getMovieReviews).mockRejectedValue(tmdbDown());

    const res = await agent.get(`/api/movies/${interstellar.tmdbId}/reviews`).expect(503);
    expect(res.body.error.code).toBe('EXTERNAL_SERVICE_UNAVAILABLE');

    const entries = await agent.get(`/api/lists/${listId}/movies`).expect(200);
    expect(entries.body).toHaveLength(1);
  });

  it('never stores reviews or movies', async () => {
    const { agent } = await registeredClient(app);
    vi.mocked(tmdb.getMovieReviews).mockResolvedValue(reviewsPage);
    await agent.get('/api/movies/157336/reviews').expect(200);
    expect(await prisma.movie.count()).toBe(0);
  });
});
