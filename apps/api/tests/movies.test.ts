import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as tmdb from '../src/integrations/tmdb/client.js';
import { AppError } from '../src/lib/errors.js';
import { closeDb } from '../src/lib/db.js';
import { arrival, interstellar } from './fixtures/movies.js';
import { registeredClient, resetDb } from './helpers/index.js';

vi.mock('../src/integrations/tmdb/client.js');

const app = createApp({ authRateLimit: 1000 });

beforeEach(async () => {
  await resetDb();
  vi.mocked(tmdb.searchMovies).mockReset();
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

  it('surfaces TMDB outages as 503 with a friendly message', async () => {
    const { agent } = await registeredClient(app);
    vi.mocked(tmdb.searchMovies).mockRejectedValue(
      new AppError(503, 'EXTERNAL_SERVICE_UNAVAILABLE', 'The movie database is not responding.'),
    );
    const res = await agent.get('/api/movies/search?query=alien').expect(503);
    expect(res.body.error.code).toBe('EXTERNAL_SERVICE_UNAVAILABLE');
  });
});
