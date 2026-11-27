import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as tmdb from '../src/integrations/tmdb/client.js';
import { closeDb, pool, prisma } from '../src/lib/db.js';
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

const settlesWithin = (p: Promise<unknown>, ms: number) =>
  Promise.race([p.then(() => true), new Promise((r) => setTimeout(() => r(false), ms))]);

describe('membership changes vs. protected writes', () => {
  async function ownerAndMember() {
    const owner = await registeredClient(app);
    const member = await registeredClient(app);
    const listId = await firstListId(owner.user.id);
    await addMember(listId, member.user.id);
    return { owner, member, listId };
  }

  it('a member removed while their add waits for TMDB cannot modify the list afterwards', async () => {
    const { owner, member, listId } = await ownerAndMember();
    let release!: () => void;
    let entered!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const tmdbCalled = new Promise<void>((r) => (entered = r));
    vi.mocked(tmdb.getMovie).mockImplementation(async () => {
      entered();
      await gate;
      return interstellar;
    });

    const adding = member.agent
      .post(`/api/lists/${listId}/movies`)
      .send({ tmdbId: interstellar.tmdbId })
      .then((r) => r);
    await tmdbCalled;
    await owner.agent.delete(`/api/lists/${listId}/members/${member.user.id}`).expect(204);
    release();

    const res = await adding;
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('LIST_NOT_FOUND');
    expect(await prisma.listMovie.count()).toBe(0);
  });

  it('removal waits for an in-flight protected write to commit', async () => {
    const { owner, member, listId } = await ownerAndMember();
    const tx = await pool.connect();
    try {
      await tx.query('BEGIN');
      await tx.query('SELECT 1 FROM list_members WHERE list_id = $1 AND user_id = $2 FOR SHARE', [
        listId,
        member.user.id,
      ]);

      const removing = owner.agent
        .delete(`/api/lists/${listId}/members/${member.user.id}`)
        .then((r) => r);
      expect(await settlesWithin(removing, 300)).toBe(false);

      await tx.query('COMMIT');
      expect((await removing).status).toBe(204);
    } finally {
      tx.release();
    }
  });

  it('an accept that waits on an in-progress revoke fails once the revoke commits', async () => {
    const owner = await registeredClient(app);
    const friend = await registeredClient(app);
    const listId = await firstListId(owner.user.id);
    const created = await owner.agent.post(`/api/lists/${listId}/invitations`).expect(201);
    const token = String(created.body.url).split('/invite/')[1];

    const tx = await pool.connect();
    try {
      await tx.query('BEGIN');
      await tx.query('UPDATE list_invitations SET revoked_at = now() WHERE list_id = $1', [listId]);

      const accepting = friend.agent.post(`/api/invitations/${token}/accept`).then((r) => r);
      expect(await settlesWithin(accepting, 300)).toBe(false);

      await tx.query('COMMIT');
      const res = await accepting;
      expect(res.status).toBe(410);
      expect(res.body.error.code).toBe('INVITATION_REVOKED');
      expect(await prisma.listMember.count({ where: { listId } })).toBe(1);
    } finally {
      tx.release();
    }
  });
});
