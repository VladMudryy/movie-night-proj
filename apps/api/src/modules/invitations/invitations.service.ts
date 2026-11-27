import { createHash, randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/db.js';
import { AppError, notFound } from '../../lib/errors.js';
import { listNotFound } from '../../middleware/requireListRole.js';

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const invitationNotFound = () =>
  notFound(
    'This invite link is not valid. Check that you copied all of it.',
    'INVITATION_NOT_FOUND',
  );

interface InvitationState {
  listId: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

function assertUsable(invitation: InvitationState | null | undefined): InvitationState {
  if (!invitation) throw invitationNotFound();
  if (invitation.revokedAt) {
    throw new AppError(
      410,
      'INVITATION_REVOKED',
      'This invite link has been replaced or revoked. Ask the list owner for a new one.',
    );
  }
  if (invitation.expiresAt <= new Date()) {
    throw new AppError(
      410,
      'INVITATION_EXPIRED',
      'This invite link has expired. Ask the list owner for a new one.',
    );
  }
  return invitation;
}

function tokenHashOrThrow(token: string): string {
  if (!TOKEN_RE.test(token)) throw invitationNotFound();
  return hashToken(token);
}

export async function createInvitation(listId: string, userId: string) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

  await prisma.$transaction(async (tx) => {
    // Serialises link creation per list. NO KEY UPDATE, not UPDATE, so FK inserts (KEY SHARE on lists) are not blocked.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM lists WHERE id = ${listId}::uuid FOR NO KEY UPDATE`;
    if (locked.length === 0) throw listNotFound();
    await tx.listInvitation.updateMany({
      where: { listId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.listInvitation.create({
      data: { listId, tokenHash: hashToken(token), createdById: userId, expiresAt },
    });
  });

  return { url: `${env.APP_ORIGIN}/invite/${token}`, expiresAt };
}

export async function revokeInvitations(listId: string): Promise<void> {
  await prisma.listInvitation.updateMany({
    where: { listId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function previewInvitation(token: string, userId: string) {
  const invitation = await prisma.listInvitation.findUnique({
    where: { tokenHash: tokenHashOrThrow(token) },
    select: {
      listId: true,
      expiresAt: true,
      revokedAt: true,
      list: {
        select: {
          name: true,
          _count: { select: { members: true } },
          members: {
            where: { role: 'OWNER' },
            select: { user: { select: { displayName: true } } },
          },
        },
      },
    },
  });
  assertUsable(invitation);
  const { list, listId, expiresAt } = invitation!;
  const membership = await prisma.listMember.findUnique({
    where: { listId_userId: { listId, userId } },
    select: { role: true },
  });
  return {
    listId,
    listName: list.name,
    ownerName: list.members[0]?.user.displayName ?? null,
    memberCount: list._count.members,
    alreadyMember: membership !== null,
    expiresAt,
  };
}

export async function acceptInvitation(token: string, userId: string) {
  const tokenHash = tokenHashOrThrow(token);
  return prisma.$transaction(async (tx) => {
    // FOR SHARE conflicts with the revoke UPDATE, so an accept never succeeds through a link revoked concurrently.
    const rows = await tx.$queryRaw<
      { list_id: string; expires_at: Date; revoked_at: Date | null }[]
    >`
      SELECT list_id, expires_at, revoked_at FROM list_invitations
      WHERE token_hash = ${tokenHash}
      FOR SHARE`;
    const row = rows[0];
    const { listId } = assertUsable(
      row && { listId: row.list_id, expiresAt: row.expires_at, revokedAt: row.revoked_at },
    );
    const { count } = await tx.listMember.createMany({
      data: [{ listId, userId, role: 'MEMBER' }],
      skipDuplicates: true,
    });
    return { listId, joined: count === 1 };
  });
}
