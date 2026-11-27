import type { Express } from 'express';
import request from 'supertest';
import { prisma } from '../../src/lib/db.js';
import { assertSafeTestDatabaseUrl } from '../dbSafety.js';

export const ORIGIN = 'http://localhost:3000';

/** Wipe all application data between tests (keeps the schema). */
export async function resetDb(): Promise<void> {
  assertSafeTestDatabaseUrl(process.env.DATABASE_URL); // defence in depth before TRUNCATE
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "list_members", "lists", "users", "session" RESTART IDENTITY CASCADE',
  );
}

/** A cookie-keeping client that behaves like our own browser frontend (same Origin). */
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

/** Registers a user and returns a logged-in agent. */
export async function registeredClient(app: Express, overrides = {}) {
  const agent = client(app);
  const user = newUser(overrides);
  const res = await agent.post('/api/auth/register').send(user).expect(201);
  return { agent, user: { ...user, id: res.body.user.id as string } };
}
