import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closeDb, prisma } from '../src/lib/db.js';
import { DEMO_LISTS, DEMO_USERS, loadDemoMovies, seedDemo } from '../scripts/demo/seedDemo.js';
import { client, firstListId, registeredClient, resetDb } from './helpers/index.js';

const app = createApp({ authRateLimit: 1000 });
const PASSWORD = 'demo-password-for-tests';

beforeEach(resetDb);
afterAll(closeDb);

const demoEntryCount = DEMO_LISTS.reduce((n, l) => n + l.entries.length, 0);

describe('demo seed', () => {
  it('creates the demo users, lists and entries; users can log in', async () => {
    await seedDemo(prisma, PASSWORD);

    expect(await prisma.user.count()).toBe(Object.keys(DEMO_USERS).length);
    expect(await prisma.list.count()).toBe(DEMO_LISTS.length);
    expect(await prisma.listMovie.count()).toBe(demoEntryCount);
    expect(await prisma.movie.count()).toBe(loadDemoMovies().length);

    const alex = client(app);
    await alex
      .post('/api/auth/login')
      .send({ email: DEMO_USERS.alex.email, password: PASSWORD })
      .expect(200);
    const lists = await alex.get('/api/lists').expect(200);
    expect(
      lists.body.map((l: { name: string; role: string }) => `${l.name}:${l.role}`).sort(),
    ).toEqual([
      'Date night:OWNER',
      'High-school comedies:MEMBER',
      'My watchlist:OWNER',
      'Office sci-fi:MEMBER',
    ]);
  });

  it('is idempotent and never touches real users or their lists', async () => {
    const real = await registeredClient(app);
    const realListId = await firstListId(real.user.id);

    await seedDemo(prisma, PASSWORD);
    await seedDemo(prisma, PASSWORD);

    expect(await prisma.user.count()).toBe(Object.keys(DEMO_USERS).length + 1);
    expect(await prisma.list.count()).toBe(DEMO_LISTS.length + 1);
    expect(await prisma.listMovie.count()).toBe(demoEntryCount);
    await real.agent.get(`/api/lists/${realListId}`).expect(200);
  });

  it('keeps every demo list with exactly one owner', async () => {
    await seedDemo(prisma, PASSWORD);
    const owners = await prisma.listMember.groupBy({
      by: ['listId'],
      where: { role: 'OWNER' },
      _count: { _all: true },
    });
    expect(owners).toHaveLength(DEMO_LISTS.length);
    expect(owners.every((o) => o._count._all === 1)).toBe(true);
  });
});
