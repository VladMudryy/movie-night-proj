import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as tmdb from '../src/integrations/tmdb/client.js';
import { AppError } from '../src/lib/errors.js';
import { closeDb, prisma } from '../src/lib/db.js';
import { arrival, interstellar } from './fixtures/movies.js';
import { addMember, firstListId, registeredClient, resetDb } from './helpers/index.js';

vi.mock('../src/integrations/tmdb/client.js');

const app = createApp({ authRateLimit: 1000 });
const tmdbDown = () =>
  new AppError(503, 'EXTERNAL_SERVICE_UNAVAILABLE', 'The movie database is not responding.');

beforeEach(async () => {
  await resetDb();
  vi.mocked(tmdb.getMovie).mockReset();
  vi.mocked(tmdb.getMovie).mockImplementation(async (id) => {
    if (id === interstellar.tmdbId) return interstellar;
    if (id === arrival.tmdbId) return arrival;
    throw new AppError(404, 'MOVIE_NOT_FOUND', 'Movie not found');
  });
});
afterAll(closeDb);

describe('list management', () => {
  it('creates a list owned by the caller', async () => {
    const { agent } = await registeredClient(app);

    const created = await agent.post('/api/lists').send({ name: '  Office sci-fi ' }).expect(201);
    expect(created.body).toMatchObject({ name: 'Office sci-fi', role: 'OWNER', memberCount: 1 });

    const lists = await agent.get('/api/lists').expect(200);
    expect(lists.body.map((l: { name: string }) => l.name)).toEqual([
      'My watchlist',
      'Office sci-fi',
    ]);
  });

  it.each([[{ name: '' }], [{ name: 'x'.repeat(101) }], [{}], [{ name: 'ok', extra: 1 }]])(
    'rejects invalid list input %j',
    async (body) => {
      const { agent } = await registeredClient(app);
      await agent.post('/api/lists').send(body).expect(400);
    },
  );

  it('returns list details with members (display names, never emails)', async () => {
    const { agent, user } = await registeredClient(app);
    const listId = await firstListId(user.id);

    const res = await agent.get(`/api/lists/${listId}`).expect(200);
    expect(res.body).toEqual({
      id: listId,
      name: 'My watchlist',
      role: 'OWNER',
      members: [{ userId: user.id, displayName: user.displayName, role: 'OWNER' }],
    });
  });

  it('deleting a list cascades to entries and memberships but keeps shared movie metadata', async () => {
    const { agent, user } = await registeredClient(app);
    const listId = await firstListId(user.id);
    await agent
      .post(`/api/lists/${listId}/movies`)
      .send({ tmdbId: interstellar.tmdbId })
      .expect(201);

    await agent.delete(`/api/lists/${listId}`).expect(204);

    expect(await prisma.list.count()).toBe(0);
    expect(await prisma.listMember.count()).toBe(0);
    expect(await prisma.listMovie.count()).toBe(0);
    expect(await prisma.movie.count()).toBe(1);
    await agent.get(`/api/lists/${listId}`).expect(404);
  });
});

describe('list movies', () => {
  it('adds a movie with server-fetched metadata and attribution', async () => {
    const { agent, user } = await registeredClient(app);
    const listId = await firstListId(user.id);

    const res = await agent
      .post(`/api/lists/${listId}/movies`)
      .send({ tmdbId: interstellar.tmdbId })
      .expect(201);

    expect(res.body).toMatchObject({
      movie: { ...interstellar, id: expect.any(String) },
      addedBy: { id: user.id, displayName: user.displayName },
      watched: false,
      watchedAt: null,
    });
    const entries = await agent.get(`/api/lists/${listId}/movies`).expect(200);
    expect(entries.body).toHaveLength(1);
    expect((await agent.get('/api/lists')).body[0].movieCount).toBe(1);
  });

  it('ignores client-supplied metadata (only tmdbId is accepted)', async () => {
    const { agent, user } = await registeredClient(app);
    const listId = await firstListId(user.id);
    await agent
      .post(`/api/lists/${listId}/movies`)
      .send({ tmdbId: interstellar.tmdbId, title: 'Hacked title' })
      .expect(400);
  });

  it('prevents duplicates in the same list but allows the movie in other lists', async () => {
    const { agent, user } = await registeredClient(app);
    const listId = await firstListId(user.id);
    const other = (await agent.post('/api/lists').send({ name: 'Friday night' })).body.id;
    const add = (id: string) =>
      agent.post(`/api/lists/${id}/movies`).send({ tmdbId: interstellar.tmdbId });

    expect((await add(listId)).status).toBe(201);
    const dup = await add(listId);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('ALREADY_IN_LIST');
    expect((await add(other)).status).toBe(201);
    expect(await prisma.movie.count()).toBe(1); // metadata stored once
  });

  it('returns 404 for a TMDB id that does not exist', async () => {
    const { agent, user } = await registeredClient(app);
    const listId = await firstListId(user.id);
    const res = await agent.post(`/api/lists/${listId}/movies`).send({ tmdbId: 1 }).expect(404);
    expect(res.body.error.code).toBe('MOVIE_NOT_FOUND');
  });

  it('removes a movie from one list only', async () => {
    const { agent, user } = await registeredClient(app);
    const listId = await firstListId(user.id);
    const other = (await agent.post('/api/lists').send({ name: 'Other' })).body.id;
    const entry = await agent.post(`/api/lists/${listId}/movies`).send({ tmdbId: arrival.tmdbId });
    await agent.post(`/api/lists/${other}/movies`).send({ tmdbId: arrival.tmdbId });
    const movieId = entry.body.movie.id;

    await agent.delete(`/api/lists/${listId}/movies/${movieId}`).expect(204);
    await agent.delete(`/api/lists/${listId}/movies/${movieId}`).expect(404);
    expect((await agent.get(`/api/lists/${other}/movies`)).body).toHaveLength(1);
  });

  describe('when TMDB is unavailable', () => {
    it('adding an unknown movie fails with 503', async () => {
      const { agent, user } = await registeredClient(app);
      const listId = await firstListId(user.id);
      vi.mocked(tmdb.getMovie).mockRejectedValue(tmdbDown());

      const res = await agent
        .post(`/api/lists/${listId}/movies`)
        .send({ tmdbId: interstellar.tmdbId })
        .expect(503);
      expect(res.body.error.code).toBe('EXTERNAL_SERVICE_UNAVAILABLE');
    });

    it('adding an already-known movie still works from stored metadata', async () => {
      const { agent, user } = await registeredClient(app);
      const listId = await firstListId(user.id);
      const other = (await agent.post('/api/lists').send({ name: 'Other' })).body.id;
      await agent
        .post(`/api/lists/${listId}/movies`)
        .send({ tmdbId: interstellar.tmdbId })
        .expect(201);

      vi.mocked(tmdb.getMovie).mockRejectedValue(tmdbDown());
      const res = await agent
        .post(`/api/lists/${other}/movies`)
        .send({ tmdbId: interstellar.tmdbId })
        .expect(201);
      expect(res.body.movie.title).toBe('Interstellar');
    });

    it('saved lists remain fully readable', async () => {
      const { agent, user } = await registeredClient(app);
      const listId = await firstListId(user.id);
      await agent.post(`/api/lists/${listId}/movies`).send({ tmdbId: interstellar.tmdbId });

      vi.mocked(tmdb.getMovie).mockRejectedValue(tmdbDown());
      vi.mocked(tmdb.searchMovies).mockRejectedValue(tmdbDown());

      const res = await agent.get(`/api/lists/${listId}/movies`).expect(200);
      expect(res.body[0].movie.title).toBe('Interstellar');
    });
  });
});

describe('watched status', () => {
  async function listWithMovie() {
    const ctx = await registeredClient(app);
    const listId = await firstListId(ctx.user.id);
    const res = await ctx.agent
      .post(`/api/lists/${listId}/movies`)
      .send({ tmdbId: interstellar.tmdbId })
      .expect(201);
    return { ...ctx, listId, movieId: res.body.movie.id as string };
  }

  it('marks a movie watched (who and when) and unwatched again', async () => {
    const { agent, user, listId, movieId } = await listWithMovie();

    const marked = await agent
      .patch(`/api/lists/${listId}/movies/${movieId}`)
      .send({ watched: true })
      .expect(200);
    expect(marked.body).toMatchObject({
      watched: true,
      watchedBy: { id: user.id, displayName: user.displayName },
      movie: { id: movieId, title: interstellar.title },
    });
    expect(Date.parse(marked.body.watchedAt)).not.toBeNaN();

    const unmarked = await agent
      .patch(`/api/lists/${listId}/movies/${movieId}`)
      .send({ watched: false })
      .expect(200);
    expect(unmarked.body).toMatchObject({ watched: false, watchedAt: null, watchedBy: null });

    const entries = await agent.get(`/api/lists/${listId}/movies`).expect(200);
    expect(entries.body[0]).toMatchObject({ watched: false, watchedBy: null });
  });

  it('is independent per list for the same movie', async () => {
    const { agent, listId, movieId } = await listWithMovie();
    const other = await agent.post('/api/lists').send({ name: 'With friends' }).expect(201);
    await agent
      .post(`/api/lists/${other.body.id}/movies`)
      .send({ tmdbId: interstellar.tmdbId })
      .expect(201);

    await agent.patch(`/api/lists/${listId}/movies/${movieId}`).send({ watched: true }).expect(200);

    const mine = await agent.get(`/api/lists/${listId}/movies`).expect(200);
    const friends = await agent.get(`/api/lists/${other.body.id}/movies`).expect(200);
    expect(mine.body[0].watched).toBe(true);
    expect(friends.body[0].watched).toBe(false);
  });

  it.each([[{}], [{ watched: 'yes' }], [{ watched: true, watchedAt: '2020-01-01' }]])(
    'rejects invalid body %j',
    async (body) => {
      const { agent, listId, movieId } = await listWithMovie();
      await agent.patch(`/api/lists/${listId}/movies/${movieId}`).send(body).expect(400);
    },
  );

  it('returns 404 for a movie that is not in the list', async () => {
    const { agent, listId } = await listWithMovie();
    for (const id of [randomUUID(), 'not-a-uuid']) {
      const res = await agent
        .patch(`/api/lists/${listId}/movies/${id}`)
        .send({ watched: true })
        .expect(404);
      expect(res.body.error.code).toBe('MOVIE_NOT_IN_LIST');
    }
  });
});

describe('authorization matrix', () => {
  // owner, member, outsider × every list route
  async function setup() {
    const owner = await registeredClient(app);
    const member = await registeredClient(app);
    const outsider = await registeredClient(app);
    const listId = await firstListId(owner.user.id);
    await addMember(listId, member.user.id);
    const entry = await owner.agent
      .post(`/api/lists/${listId}/movies`)
      .send({ tmdbId: interstellar.tmdbId });
    return { owner, member, outsider, listId, movieId: entry.body.movie.id as string };
  }

  it('members can read and edit list movies, but not delete the list', async () => {
    const { member, listId, movieId } = await setup();

    await member.agent.get(`/api/lists/${listId}`).expect(200);
    await member.agent.get(`/api/lists/${listId}/movies`).expect(200);
    await member.agent
      .post(`/api/lists/${listId}/movies`)
      .send({ tmdbId: arrival.tmdbId })
      .expect(201);
    await member.agent
      .patch(`/api/lists/${listId}/movies/${movieId}`)
      .send({ watched: true })
      .expect(200);
    await member.agent.delete(`/api/lists/${listId}/movies/${movieId}`).expect(204);

    const res = await member.agent.delete(`/api/lists/${listId}`).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('a member sees the list as shared, with their own role', async () => {
    const { member, listId } = await setup();
    const lists = await member.agent.get('/api/lists').expect(200);
    expect(lists.body).toContainEqual(
      expect.objectContaining({ id: listId, role: 'MEMBER', memberCount: 2, movieCount: 1 }),
    );
  });

  it('outsiders get 404 on every route — the list is indistinguishable from a missing one', async () => {
    const { outsider, listId, movieId } = await setup();
    const a = outsider.agent;
    const responses = await Promise.all([
      a.get(`/api/lists/${listId}`),
      a.delete(`/api/lists/${listId}`),
      a.get(`/api/lists/${listId}/movies`),
      a.post(`/api/lists/${listId}/movies`).send({ tmdbId: arrival.tmdbId }),
      a.patch(`/api/lists/${listId}/movies/${movieId}`).send({ watched: true }),
      a.delete(`/api/lists/${listId}/movies/${movieId}`),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('LIST_NOT_FOUND');
    }
    expect(await prisma.listMovie.count()).toBe(1); // nothing changed
    expect(await prisma.listMovie.count({ where: { watched: true } })).toBe(0);
    expect(await prisma.list.count()).toBe(3);
  });

  it('non-existent and malformed list ids also return 404', async () => {
    const { owner } = await setup();
    await owner.agent.get(`/api/lists/${randomUUID()}`).expect(404);
    await owner.agent.get('/api/lists/not-a-uuid').expect(404);
  });

  it('cannot touch a movie of another list through a list the caller does own (IDOR)', async () => {
    const { outsider, movieId } = await setup();
    const outsiderListId = await firstListId(outsider.user.id);
    await outsider.agent
      .patch(`/api/lists/${outsiderListId}/movies/${movieId}`)
      .send({ watched: true })
      .expect(404);
    await outsider.agent.delete(`/api/lists/${outsiderListId}/movies/${movieId}`).expect(404);
    expect(await prisma.listMovie.count()).toBe(1);
    expect(await prisma.listMovie.count({ where: { watched: true } })).toBe(0);
  });

  it('unauthenticated requests are rejected', async () => {
    const { listId } = await setup();
    const { default: request } = await import('supertest');
    await request(app).get(`/api/lists/${listId}`).expect(401);
  });
});
