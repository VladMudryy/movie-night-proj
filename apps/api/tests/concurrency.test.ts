import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as tmdb from '../src/integrations/tmdb/client.js';
import { closeDb, prisma } from '../src/lib/db.js';
import { interstellar } from './fixtures/movies.js';
import { addMember, firstListId, registeredClient, resetDb } from './helpers/index.js';

vi.mock('../src/integrations/tmdb/client.js');

const app = createApp({ authRateLimit: 1000 });

/**
 * Holds every TMDB lookup until `release()` is called, so all concurrent requests pass the
 * application-level duplicate pre-check and hit the database at (nearly) the same moment.
 */
function gateTmdb(expectedCalls: number) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let calls = 0;
  vi.mocked(tmdb.getMovie).mockImplementation(async () => {
    calls += 1;
    if (calls === expectedCalls) release();
    await gate;
    return interstellar;
  });
}

beforeEach(async () => {
  await resetDb();
  vi.mocked(tmdb.getMovie).mockReset();
});
afterAll(closeDb);

describe('concurrent additions', () => {
  it('two members adding the same movie to the same list: exactly one 201, one 409', async () => {
    const owner = await registeredClient(app);
    const member = await registeredClient(app);
    const listId = await firstListId(owner.user.id);
    await addMember(listId, member.user.id);
    gateTmdb(2);

    const results = await Promise.all(
      [owner, member].map(({ agent }) =>
        agent.post(`/api/lists/${listId}/movies`).send({ tmdbId: interstellar.tmdbId }),
      ),
    );

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)?.body.error.code).toBe('ALREADY_IN_LIST');
    expect(await prisma.listMovie.count()).toBe(1);
    expect(await prisma.movie.count()).toBe(1);
  });

  it('many users adding a previously unknown movie to different lists: all succeed, one movie row', async () => {
    const users = await Promise.all(Array.from({ length: 6 }, () => registeredClient(app)));
    const listIds = await Promise.all(users.map((u) => firstListId(u.user.id)));
    gateTmdb(users.length);

    const results = await Promise.all(
      users.map(({ agent }, i) =>
        agent.post(`/api/lists/${listIds[i]}/movies`).send({ tmdbId: interstellar.tmdbId }),
      ),
    );

    expect(results.map((r) => r.status)).toEqual(users.map(() => 201));
    expect(await prisma.movie.count()).toBe(1); // movies.tmdb_id is unique; upsert is race-safe
    expect(await prisma.listMovie.count()).toBe(users.length);
    const movieIds = new Set(results.map((r) => r.body.movie.id));
    expect(movieIds.size).toBe(1);
  });
});
