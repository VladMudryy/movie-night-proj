import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closeDb, prisma } from '../src/lib/db.js';
import { redactInviteTokens } from '../src/lib/redact.js';
import { addMember, firstListId, registeredClient, resetDb } from './helpers/index.js';

const app = createApp({ authRateLimit: 1000, inviteRateLimit: 1000 });
const DAY = 24 * 60 * 60 * 1000;

beforeEach(resetDb);
afterAll(closeDb);

const tokenOf = (url: string) => url.split('/invite/')[1] ?? '';
type Client = Awaited<ReturnType<typeof registeredClient>>;

async function ownerWithLink() {
  const owner = await registeredClient(app);
  const listId = await firstListId(owner.user.id);
  const res = await owner.agent.post(`/api/lists/${listId}/invitations`).expect(201);
  return { owner, listId, token: tokenOf(res.body.url), res };
}

const accept = (c: Client, token: string) => c.agent.post(`/api/invitations/${token}/accept`);
const memberships = (listId: string) => prisma.listMember.count({ where: { listId } });

describe('creating invite links', () => {
  it('returns a one-time URL; only the SHA-256 hash is stored', async () => {
    const { listId, token, res } = await ownerWithLink();

    expect(res.body.url).toMatch(/^http:\/\/localhost:3000\/invite\/[A-Za-z0-9_-]{43}$/);
    expect(res.headers['cache-control']).toBe('no-store');
    const ttl = Date.parse(res.body.expiresAt) - Date.now();
    expect(ttl).toBeGreaterThan(7 * DAY - 60_000);
    expect(ttl).toBeLessThanOrEqual(7 * DAY);

    const rows = await prisma.listInvitation.findMany({ where: { listId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('only the owner can create or revoke links', async () => {
    const { listId } = await ownerWithLink();
    const member = await registeredClient(app);
    const outsider = await registeredClient(app);
    await addMember(listId, member.user.id);

    await member.agent.post(`/api/lists/${listId}/invitations`).expect(403);
    await member.agent.delete(`/api/lists/${listId}/invitations`).expect(403);
    await outsider.agent.post(`/api/lists/${listId}/invitations`).expect(404);
    await outsider.agent.delete(`/api/lists/${listId}/invitations`).expect(404);
    await request(app)
      .post(`/api/lists/${listId}/invitations`)
      .set('Origin', 'http://localhost:3000')
      .expect(401);
  });

  it('a new link replaces the previous one; existing members keep access', async () => {
    const { owner, listId, token: first } = await ownerWithLink();
    const friend = await registeredClient(app);
    await accept(friend, first).expect(200);

    const res = await owner.agent.post(`/api/lists/${listId}/invitations`).expect(201);
    const second = tokenOf(res.body.url);

    const old = await friend.agent.get(`/api/invitations/${first}`).expect(410);
    expect(old.body.error.code).toBe('INVITATION_REVOKED');
    await friend.agent.get(`/api/invitations/${second}`).expect(200);
    await friend.agent.get(`/api/lists/${listId}`).expect(200);
    expect(await prisma.listInvitation.count({ where: { listId, revokedAt: null } })).toBe(1);
  });

  it('concurrent creation still leaves exactly one active link', async () => {
    const owner = await registeredClient(app);
    const listId = await firstListId(owner.user.id);

    const results = await Promise.all(
      Array.from({ length: 6 }, () => owner.agent.post(`/api/lists/${listId}/invitations`)),
    );

    expect(results.map((r) => r.status)).toEqual(results.map(() => 201));
    expect(await prisma.listInvitation.count({ where: { listId, revokedAt: null } })).toBe(1);
    const previews = await Promise.all(
      results.map((r) => owner.agent.get(`/api/invitations/${tokenOf(r.body.url)}`)),
    );
    expect(previews.filter((p) => p.status === 200)).toHaveLength(1);
    expect(previews.filter((p) => p.status === 410)).toHaveLength(results.length - 1);
  });

  it('owners see whether a link is active; members do not', async () => {
    const { owner, listId, res } = await ownerWithLink();
    const member = await registeredClient(app);
    await addMember(listId, member.user.id);

    const detail = await owner.agent.get(`/api/lists/${listId}`).expect(200);
    expect(detail.body.activeInvitation.expiresAt).toBe(res.body.expiresAt);
    const memberView = await member.agent.get(`/api/lists/${listId}`).expect(200);
    expect(memberView.body).not.toHaveProperty('activeInvitation');

    await owner.agent.delete(`/api/lists/${listId}/invitations`).expect(204);
    const after = await owner.agent.get(`/api/lists/${listId}`).expect(200);
    expect(after.body.activeInvitation).toBeNull();
  });

  it('revoking blocks new joins but keeps existing members', async () => {
    const { owner, listId, token } = await ownerWithLink();
    const early = await registeredClient(app);
    const late = await registeredClient(app);
    await accept(early, token).expect(200);

    await owner.agent.delete(`/api/lists/${listId}/invitations`).expect(204);

    const res = await accept(late, token).expect(410);
    expect(res.body.error.code).toBe('INVITATION_REVOKED');
    await early.agent.get(`/api/lists/${listId}`).expect(200);
    expect(await memberships(listId)).toBe(2);
  });

  it('is rate limited per user', async () => {
    const strict = createApp({ authRateLimit: 1000, inviteRateLimit: 2 });
    const owner = await registeredClient(strict);
    const listId = await firstListId(owner.user.id);
    await owner.agent.post(`/api/lists/${listId}/invitations`).expect(201);
    await owner.agent.post(`/api/lists/${listId}/invitations`).expect(201);
    const res = await owner.agent.post(`/api/lists/${listId}/invitations`).expect(429);
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});

describe('previewing an invite', () => {
  it('shows list name, owner display name and member count — never emails', async () => {
    const { owner, listId, token } = await ownerWithLink();
    const friend = await registeredClient(app);

    const res = await friend.agent.get(`/api/invitations/${token}`).expect(200);
    expect(res.body).toMatchObject({
      listId,
      listName: 'My watchlist',
      ownerName: owner.user.displayName,
      memberCount: 1,
      alreadyMember: false,
    });
    expect(JSON.stringify(res.body)).not.toContain('@');

    const own = await owner.agent.get(`/api/invitations/${token}`).expect(200);
    expect(own.body.alreadyMember).toBe(true);
  });

  it('distinguishes unknown (404), expired (410) and revoked (410) links', async () => {
    const { owner, listId, token } = await ownerWithLink();
    const friend = await registeredClient(app);

    for (const bad of ['x'.repeat(43), 'short', `${token}x`]) {
      const res = await friend.agent.get(`/api/invitations/${bad}`).expect(404);
      expect(res.body.error.code).toBe('INVITATION_NOT_FOUND');
    }

    await prisma.listInvitation.updateMany({
      where: { listId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await friend.agent.get(`/api/invitations/${token}`).expect(410);
    expect(expired.body.error.code).toBe('INVITATION_EXPIRED');
    await accept(friend, token).expect(410);

    await owner.agent.delete(`/api/lists/${listId}/invitations`).expect(204);
    const revoked = await friend.agent.get(`/api/invitations/${token}`).expect(410);
    expect(revoked.body.error.code).toBe('INVITATION_REVOKED');
    expect(await memberships(listId)).toBe(1);
  });

  it('requires login', async () => {
    const { token } = await ownerWithLink();
    await request(app).get(`/api/invitations/${token}`).expect(401);
    await request(app)
      .post(`/api/invitations/${token}/accept`)
      .set('Origin', 'http://localhost:3000')
      .expect(401);
  });
});

describe('accepting an invite', () => {
  it('joins as a member and is idempotent', async () => {
    const { listId, token } = await ownerWithLink();
    const friend = await registeredClient(app);

    expect((await accept(friend, token).expect(200)).body).toEqual({ listId, joined: true });
    expect((await accept(friend, token).expect(200)).body).toEqual({ listId, joined: false });

    const lists = await friend.agent.get('/api/lists').expect(200);
    expect(lists.body).toContainEqual(
      expect.objectContaining({ id: listId, role: 'MEMBER', memberCount: 2 }),
    );
  });

  it('the owner accepting their own link changes nothing', async () => {
    const { owner, listId, token } = await ownerWithLink();
    expect((await accept(owner, token).expect(200)).body.joined).toBe(false);
    const m = await prisma.listMember.findMany({ where: { listId } });
    expect(m.map((x) => x.role)).toEqual(['OWNER']);
  });

  it('one link works for many people', async () => {
    const { listId, token } = await ownerWithLink();
    const friends = await Promise.all([1, 2, 3].map(() => registeredClient(app)));
    const results = await Promise.all(friends.map((f) => accept(f, token)));
    expect(results.map((r) => r.body.joined)).toEqual([true, true, true]);
    expect(await memberships(listId)).toBe(4);
  });

  it('concurrent accepts by the same user create one membership', async () => {
    const { listId, token } = await ownerWithLink();
    const friend = await registeredClient(app);
    const results = await Promise.all(Array.from({ length: 5 }, () => accept(friend, token)));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(results.filter((r) => r.body.joined)).toHaveLength(1);
    expect(await memberships(listId)).toBe(2);
  });

  it('accept racing a revoke never joins through a link that was already revoked', async () => {
    for (let i = 0; i < 5; i++) {
      const { owner, listId, token } = await ownerWithLink();
      const friend = await registeredClient(app);
      const [accepted] = await Promise.all([
        accept(friend, token),
        owner.agent.delete(`/api/lists/${listId}/invitations`),
      ]);
      const isMember = (await memberships(listId)) === 2;
      expect([200, 410]).toContain(accepted.status);
      expect(isMember).toBe(accepted.status === 200);
    }
  });

  it('a removed member can rejoin with a valid link', async () => {
    const { owner, listId, token } = await ownerWithLink();
    const friend = await registeredClient(app);
    await accept(friend, token).expect(200);
    await owner.agent.delete(`/api/lists/${listId}/members/${friend.user.id}`).expect(204);
    await friend.agent.get(`/api/lists/${listId}`).expect(404);

    expect((await accept(friend, token).expect(200)).body.joined).toBe(true);
    await friend.agent.get(`/api/lists/${listId}`).expect(200);
  });
});

describe('token redaction', () => {
  const token = 'AbC_dEf-123456789012345678901234567890abcde';

  it.each([
    [`/invite/${token}`, '/invite/[token]'],
    [`/api/invitations/${token}`, '/api/invitations/[token]'],
    [`/api/invitations/${token}/accept`, '/api/invitations/[token]/accept'],
    [`/login?next=%2Finvite%2F${token}`, '/login?next=%2Finvite%2F[token]'],
    [`/register?next=%2finvite%2f${token}&x=1`, '/register?next=%2finvite%2f[token]&x=1'],
    [`/login?next=/invite/${token}`, '/login?next=/invite/[token]'],
  ])('redacts %s', (url, expected) => {
    expect(redactInviteTokens(url)).toBe(expected);
  });

  it('leaves token-free URLs alone', () => {
    const url = '/api/lists/7f1c1b0e-2f7e-4c1a-9a40-4d0f3f9f0a11/invitations';
    expect(redactInviteTokens(url)).toBe(url);
  });
});
