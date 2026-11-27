import type { Request, RequestHandler } from 'express';
import { z } from 'zod';
import type { ListRole, Prisma } from '../generated/prisma/client.js';
import { prisma } from '../lib/db.js';
import { forbidden, notFound } from '../lib/errors.js';
import { currentUserId } from './requireAuth.js';

const listIdSchema = z.uuid();
export const listNotFound = () => notFound('List not found', 'LIST_NOT_FOUND');

export function requireListRole(required: ListRole): RequestHandler {
  return async (req, _res, next) => {
    const userId = currentUserId(req);
    const parsed = listIdSchema.safeParse(req.params.listId);
    if (!parsed.success) throw listNotFound();

    const membership = await prisma.listMember.findUnique({
      where: { listId_userId: { listId: parsed.data, userId } },
      select: { listId: true, userId: true, role: true },
    });
    if (!membership) throw listNotFound();
    if (required === 'OWNER' && membership.role !== 'OWNER') {
      throw forbidden('Only the list owner can do this');
    }

    req.membership = membership;
    next();
  };
}

export function getMembership(req: Request) {
  if (!req.membership) throw new Error('requireListRole must run before this handler');
  return req.membership;
}

export async function lockMembership(
  tx: Prisma.TransactionClient,
  listId: string,
  userId: string,
): Promise<ListRole> {
  // FOR SHARE conflicts with the DELETE that removes a member: a removal waits for this write, or this write sees the membership gone.
  const rows = await tx.$queryRaw<{ role: ListRole }[]>`
    SELECT role::text AS role FROM list_members
    WHERE list_id = ${listId}::uuid AND user_id = ${userId}::uuid
    FOR SHARE`;
  const row = rows[0];
  if (!row) throw listNotFound();
  return row.role;
}
