import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { closeDb, prisma } from '../src/lib/db.js';
import {
  client,
  newUser,
  ORIGIN,
  registeredClient,
  registerRequest,
  resetDb,
} from './helpers/index.js';

// High limit for the shared app; the rate-limit test builds its own strict instance.
const app = createApp({ authRateLimit: 1000 });

beforeEach(resetDb);
afterAll(closeDb);

describe('POST /api/auth/register', () => {
  it('creates the user, a "My watchlist" owned list, and logs them in', async () => {
    const agent = client(app);
    const input = newUser({ email: '  Alice@Example.COM ' });

    const res = await registerRequest(agent, input);
    expect(res.status).toBe(201);

    expect(res.body.user).toEqual({
      id: expect.any(String),
      email: 'alice@example.com',
      displayName: input.displayName,
    });
    expect(res.body.user).not.toHaveProperty('passwordHash');

    const cookie = res.headers['set-cookie']?.[0] ?? '';
    expect(cookie).toMatch(/^mn\.sid=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);

    const lists = await agent.get('/api/lists').expect(200);
    expect(lists.body).toEqual([
      {
        id: expect.any(String),
        name: 'My watchlist',
        role: 'OWNER',
        memberCount: 1,
        movieCount: 0,
      },
    ]);
  });

  it('stores an argon2id hash, never the password', async () => {
    const input = newUser();
    expect((await registerRequest(client(app), input)).status).toBe(201);
    const row = await prisma.user.findUniqueOrThrow({ where: { email: input.email } });
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
    expect(row.passwordHash).not.toContain(input.password);
  });

  it('rejects a duplicate email (case-insensitive) with 409 and creates nothing', async () => {
    const input = newUser({ email: 'dup@example.com' });
    expect((await registerRequest(client(app), input)).status).toBe(201);

    const res = await registerRequest(client(app), { ...input, email: 'DUP@example.com' });
    expect(res.status).toBe(409);

    expect(res.body.error.code).toBe('EMAIL_TAKEN');
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.list.count()).toBe(1);
  });

  it.each([
    ['invalid email', { email: 'not-an-email' }],
    ['short password', { password: 'short' }],
    ['empty display name', { displayName: '   ' }],
    ['unknown field', { isAdmin: true }],
  ])('rejects %s with 400', async (_label, override) => {
    const res = await client(app)
      .post('/api/auth/register')
      .send({ ...newUser(), ...override })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with valid credentials and issues a fresh session id', async () => {
    const { user } = await registeredClient(app);
    const agent = client(app);

    const res = await agent
      .post('/api/auth/login')
      .send({ email: user.email.toUpperCase(), password: user.password })
      .expect(200);

    expect(res.body.user.email).toBe(user.email);
    await agent.get('/api/auth/me').expect(200);
  });

  it('regenerates the session id on login (session fixation)', async () => {
    const { agent, user } = await registeredClient(app);
    const before = await prisma.session.findMany({ select: { sid: true } });

    await agent.post('/api/auth/login').send({ email: user.email, password: user.password });

    const after = await prisma.session.findMany({ select: { sid: true } });
    expect(after).toHaveLength(1);
    expect(after[0]?.sid).not.toBe(before[0]?.sid);
  });

  it('returns the same generic 401 for a wrong password and an unknown email', async () => {
    const { user } = await registeredClient(app);

    const wrongPassword = await client(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'wrong password!' })
      .expect(401);
    const unknownEmail = await client(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever123' })
      .expect(401);

    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rate-limits repeated attempts', async () => {
    const limitedApp = createApp({ authRateLimit: 5 });
    const attempt = () =>
      client(limitedApp)
        .post('/api/auth/login')
        .send({ email: 'x@example.com', password: 'nope-nope' });

    for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});

describe('session lifecycle', () => {
  it('GET /me returns 401 without a session', async () => {
    const res = await request(app).get('/api/auth/me').expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('persists the session across requests', async () => {
    const { agent, user } = await registeredClient(app);
    const res = await agent.get('/api/auth/me').expect(200);
    expect(res.body.user.id).toBe(user.id);
  });

  it('logout destroys the server-side session and clears the cookie', async () => {
    const { agent } = await registeredClient(app);
    const res = await agent.post('/api/auth/logout').expect(204);

    expect(res.headers['set-cookie']?.[0]).toMatch(/mn\.sid=;/);
    expect(await prisma.session.count()).toBe(0);
    await agent.get('/api/auth/me').expect(401);
  });

  it('rejects protected routes without a session', async () => {
    await request(app).get('/api/lists').expect(401);
  });
});

describe('CSRF origin check', () => {
  it('rejects state-changing requests from another origin', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'a@example.com', password: 'whatever123' })
      .expect(403);
    expect(res.body.error.code).toBe('CSRF_REJECTED');
  });

  it('rejects requests with neither Origin nor same-origin Sec-Fetch-Site', async () => {
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@example.com', password: 'whatever123' })
      .expect(403);
  });

  it('rejects non-JSON bodies (HTML form posts)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .type('form')
      .send('email=a@example.com&password=whatever123')
      .expect(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });
});

describe('registration bot protection', () => {
  const strict = createApp({
    authRateLimit: 1000,
    registerRateLimit: 1000,
    registerMinFillMs: 2000,
  });
  const tokenFor = async (agent: ReturnType<typeof client>) =>
    (await agent.get('/api/auth/register-token').expect(200)).body.token as string;

  afterEach(() => vi.useRealTimers());

  it('issues an uncacheable signed form token', async () => {
    const res = await client(strict).get('/api/auth/register-token').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.token).toMatch(/^\d+\.[A-Za-z0-9_-]{43}$/);
  });

  it('accepts a human-paced submission', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const agent = client(strict);
    const formToken = await tokenFor(agent);
    vi.setSystemTime(Date.now() + 3000);
    await agent
      .post('/api/auth/register')
      .send({ ...newUser(), formToken })
      .expect(201);
  });

  it.each([
    ['missing token', async () => ({})],
    [
      'tampered token',
      async (t: string) => ({ formToken: `${t.split('.')[0]}.${'A'.repeat(43)}` }),
    ],
    ['filled honeypot', async (t: string) => ({ formToken: t, website: 'https://spam.example' })],
  ])('rejects a %s without creating anything', async (_label, extra) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const agent = client(strict);
    const token = await tokenFor(agent);
    vi.setSystemTime(Date.now() + 3000);

    const res = await agent
      .post('/api/auth/register')
      .send({ ...newUser(), ...(await extra(token)) })
      .expect(400);

    expect(res.body.error.code).toBe('REGISTRATION_REJECTED');
    expect(await prisma.user.count()).toBe(0);
  });

  it('rejects submissions that are too fast or use an expired token', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const agent = client(strict);
    const token = await tokenFor(agent);

    const fast = await agent.post('/api/auth/register').send({ ...newUser(), formToken: token });
    expect(fast.body.error.code).toBe('REGISTRATION_REJECTED');

    vi.setSystemTime(Date.now() + 61 * 60 * 1000);
    const late = await agent.post('/api/auth/register').send({ ...newUser(), formToken: token });
    expect(late.body.error.code).toBe('REGISTRATION_REJECTED');
    expect(await prisma.user.count()).toBe(0);
  });

  it('limits successful registrations per IP; failed attempts do not count', async () => {
    const limited = createApp({ authRateLimit: 1000, registerRateLimit: 2 });
    await client(limited).post('/api/auth/register').send({ email: 'bad' }).expect(400);
    expect((await registerRequest(client(limited), newUser())).status).toBe(201);
    expect((await registerRequest(client(limited), newUser())).status).toBe(201);
    const blocked = await registerRequest(client(limited), newUser());
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
