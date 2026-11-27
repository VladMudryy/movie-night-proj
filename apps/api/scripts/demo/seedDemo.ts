import { readFileSync } from 'node:fs';
import argon2 from 'argon2';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { MovieSummary } from '../../src/modules/movies/movies.types.js';

type UserKey = 'alex' | 'maria' | 'sam' | 'jordan' | 'chris';

export const DEMO_USERS: Record<UserKey, { email: string; displayName: string }> = {
  alex: { email: 'alex.demo@example.com', displayName: 'Alex' },
  maria: { email: 'maria.demo@example.com', displayName: 'Maria' },
  sam: { email: 'sam.demo@example.com', displayName: 'Sam' },
  jordan: { email: 'jordan.demo@example.com', displayName: 'Jordan' },
  chris: { email: 'chris.demo@example.com', displayName: 'Chris' },
};

interface DemoEntry {
  tmdbId: number;
  addedBy: UserKey;
  daysAgo: number;
  watchedBy?: UserKey;
}

interface DemoList {
  name: string;
  owner: UserKey;
  members: UserKey[];
  entries: DemoEntry[];
}

const e = (tmdbId: number, addedBy: UserKey, daysAgo: number, watchedBy?: UserKey): DemoEntry =>
  watchedBy ? { tmdbId, addedBy, daysAgo, watchedBy } : { tmdbId, addedBy, daysAgo };

export const DEMO_LISTS: DemoList[] = [
  {
    name: 'My watchlist',
    owner: 'alex',
    members: [],
    entries: [
      e(550, 'alex', 40, 'alex'),
      e(155, 'alex', 35),
      e(496243, 'alex', 30),
      e(129, 'alex', 28, 'alex'),
      e(244786, 'alex', 21),
      e(120, 'alex', 14),
      e(76341, 'alex', 9),
      e(546554, 'alex', 5),
      e(157336, 'alex', 2, 'alex'),
    ],
  },
  {
    name: 'Date night',
    owner: 'alex',
    members: ['maria'],
    entries: [
      e(313369, 'maria', 33, 'maria'),
      e(76, 'alex', 30),
      e(38, 'maria', 26),
      e(4348, 'maria', 20),
      e(122906, 'alex', 16, 'alex'),
      e(152601, 'alex', 11),
      e(666277, 'maria', 6),
      e(194, 'maria', 3, 'maria'),
    ],
  },
  {
    name: 'Office sci-fi',
    owner: 'sam',
    members: ['alex', 'jordan'],
    entries: [
      e(329865, 'sam', 45),
      e(78, 'jordan', 41, 'sam'),
      e(335984, 'alex', 37),
      e(603, 'sam', 32, 'jordan'),
      e(27205, 'jordan', 25),
      e(348, 'sam', 19),
      e(438631, 'alex', 12),
      e(264660, 'jordan', 8),
      e(286217, 'sam', 6),
      e(62, 'jordan', 4),
      e(157336, 'alex', 1),
    ],
  },
  {
    name: 'High-school comedies',
    owner: 'maria',
    members: ['alex', 'chris'],
    entries: [
      e(8363, 'chris', 29, 'chris'),
      e(18785, 'chris', 24),
      e(12133, 'alex', 22),
      e(8467, 'maria', 18),
      e(8699, 'chris', 13),
      e(10625, 'maria', 10, 'maria'),
      e(4638, 'alex', 7),
      e(747, 'chris', 2),
    ],
  },
  {
    name: 'Old favourites to rewatch',
    owner: 'jordan',
    members: [],
    entries: [
      e(238, 'jordan', 60, 'jordan'),
      e(289, 'jordan', 55, 'jordan'),
      e(680, 'jordan', 50, 'jordan'),
      e(105, 'jordan', 44),
      e(329, 'jordan', 38, 'jordan'),
      e(278, 'jordan', 31),
      e(85, 'jordan', 15),
    ],
  },
  { name: 'My watchlist', owner: 'maria', members: [], entries: [e(666277, 'maria', 12)] },
  { name: 'My watchlist', owner: 'sam', members: [], entries: [e(438631, 'sam', 20)] },
  { name: 'My watchlist', owner: 'jordan', members: [], entries: [] },
  { name: 'My watchlist', owner: 'chris', members: [], entries: [e(747, 'chris', 9)] },
];

const DAY = 24 * 60 * 60 * 1000;

export function loadDemoMovies(): MovieSummary[] {
  return JSON.parse(readFileSync(new URL('./movies.json', import.meta.url), 'utf8'));
}

export async function seedDemo(prisma: PrismaClient, password: string): Promise<void> {
  const movies = loadDemoMovies();
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const emails = Object.values(DEMO_USERS).map((u) => u.email);
  const now = Date.now();
  const ago = (days: number) => new Date(now - days * DAY);

  await prisma.$transaction(
    async (tx) => {
      const existing = await tx.user.findMany({
        where: { email: { in: emails } },
        select: { id: true },
      });
      const existingIds = existing.map((u) => u.id);
      await tx.list.deleteMany({
        where: { members: { some: { userId: { in: existingIds }, role: 'OWNER' } } },
      });
      await tx.user.deleteMany({ where: { id: { in: existingIds } } });

      const movieIds = new Map<number, string>();
      for (const m of movies) {
        const row = await tx.movie.upsert({
          where: { tmdbId: m.tmdbId },
          create: {
            tmdbId: m.tmdbId,
            title: m.title,
            overview: m.overview,
            releaseDate: m.releaseDate ? new Date(`${m.releaseDate}T00:00:00Z`) : null,
            releaseYear: m.releaseYear,
            posterPath: m.posterPath,
            voteAverage: m.voteAverage,
            voteCount: m.voteCount,
            genres: m.genres,
            metadataUpdatedAt: new Date(now),
          },
          update: {},
          select: { id: true },
        });
        movieIds.set(m.tmdbId, row.id);
      }

      const userIds = {} as Record<UserKey, string>;
      for (const [key, user] of Object.entries(DEMO_USERS) as [
        UserKey,
        (typeof DEMO_USERS)[UserKey],
      ][]) {
        const created = await tx.user.create({
          data: { email: user.email, displayName: user.displayName, passwordHash },
          select: { id: true },
        });
        userIds[key] = created.id;
      }

      for (const [index, list] of DEMO_LISTS.entries()) {
        const oldest = Math.max(0, ...list.entries.map((x) => x.daysAgo)) + 1;
        await tx.list.create({
          data: {
            name: list.name,
            createdAt: ago(oldest + index / 100),
            members: {
              create: [
                { userId: userIds[list.owner], role: 'OWNER', joinedAt: ago(oldest) },
                ...list.members.map((m) => ({
                  userId: userIds[m],
                  role: 'MEMBER' as const,
                  joinedAt: ago(oldest - 0.5),
                })),
              ],
            },
            movies: {
              create: list.entries.map((entry) => {
                const movieId = movieIds.get(entry.tmdbId);
                if (!movieId)
                  throw new Error(`Demo movie ${entry.tmdbId} missing from movies.json`);
                return {
                  movieId,
                  addedById: userIds[entry.addedBy],
                  addedAt: ago(entry.daysAgo),
                  watched: Boolean(entry.watchedBy),
                  watchedAt: entry.watchedBy ? ago(Math.max(0, entry.daysAgo - 1)) : null,
                  watchedById: entry.watchedBy ? userIds[entry.watchedBy] : null,
                };
              }),
            },
          },
        });
      }
    },
    { timeout: 120_000, maxWait: 20_000 },
  );
}
