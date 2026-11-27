import type { Express } from 'express';
import request from 'supertest';
import { prisma } from '../../src/lib/db.js';
import { assertSafeTestDatabaseUrl } from '../dbSafety.js';

export const ORIGIN = 'http://localhost:3000';

export async function resetDb(): Promise<void> {
  assertSafeTestDatabaseUrl(process.env.DATABASE_URL); // defence in depth before TRUNCATE
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "list_invitations", "list_movies", "movies", "list_members", "lists", "users", "session" CASCADE',
  );
}

export function client(app: Express) {
  return request.agent(app).set('Origin', ORIGIN);
}

let counter = 0;
export function newUser(
  overrides: Partial<{ email: string; password: string; displayName: string }> = {},
) {
  counter += 1;
  return {
    email: `user${counter}@example.com`,
    password: 'correct horse battery',
    displayName: `User ${counter}`,
    ...overrides,
  };
}

export async function registerRequest(agent: ReturnType<typeof client>, body: object) {
  const tokenRes = await agent.get('/api/auth/register-token').expect(200);
  return agent.post('/api/auth/register').send({ ...body, formToken: tokenRes.body.token });
}

export async function registeredClient(app: Express, overrides = {}) {
  const agent = client(app);
  const user = newUser(overrides);
  const res = await registerRequest(agent, user);
  if (res.status !== 201) throw new Error(`register failed: ${res.status}`);
  return { agent, user: { ...user, id: res.body.user.id as string } };
}

export async function firstListId(userId: string): Promise<string> {
  const m = await prisma.listMember.findFirstOrThrow({
    where: { userId },
    orderBy: { joinedAt: 'asc' },
  });
  return m.listId;
}

export async function addMember(listId: string, userId: string): Promise<void> {
  await prisma.listMember.create({ data: { listId, userId, role: 'MEMBER' } });
}
