import { Writable } from 'node:stream';
import { pino } from 'pino';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { closeDb } from '../src/lib/db.js';
import * as invitations from '../src/modules/invitations/invitations.service.js';
import { client, registeredClient, resetDb } from './helpers/index.js';

vi.mock('../src/modules/invitations/invitations.service.js');

const lines: string[] = [];
const sink = new Writable({
  write(chunk, _enc, done) {
    lines.push(String(chunk));
    done();
  },
});
const app = createApp({ authRateLimit: 1000, logger: pino({ level: 'info' }, sink) });
const token = 'SeCrEtToKeN_0123456789-abcdefghijklmnopqrs';

beforeEach(async () => {
  await resetDb();
  lines.length = 0;
});
afterAll(closeDb);

describe('request and error logs', () => {
  it('never contain raw invite tokens', async () => {
    vi.mocked(invitations.previewInvitation).mockRejectedValue(new Error('database exploded'));
    vi.mocked(invitations.acceptInvitation).mockRejectedValue(new Error('database exploded'));
    const { agent } = await registeredClient(app);

    await agent.get(`/api/invitations/${token}`).expect(500);
    await agent.post(`/api/invitations/${token}/accept`).expect(500);
    await client(app).get(`/invite/${token}`);
    await client(app).get(`/login?next=%2Finvite%2F${token}`);
    await client(app).get(`/register?next=/invite/${token}`);

    const log = lines.join('');
    expect(log).toContain('Unhandled error');
    expect(log).toContain('/invite/[token]');
    expect(log).toContain('/api/invitations/[token]/accept');
    expect(log).not.toContain(token);
  });
});
