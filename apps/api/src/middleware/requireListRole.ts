import type { Request, RequestHandler } from 'express';
import { z } from 'zod';
import type { ListRole } from '../generated/prisma/client.js';
import { prisma } from '../lib/db.js';
import { forbidden, notFound } from '../lib/errors.js';
import { currentUserId } from './requireAuth.js';

const listIdSchema = z.uuid();
const listNotFound = () => notFound('List not found', 'LIST_NOT_FOUND');

/**
 * Resource-level authorization for /lists/:listId/** routes.
 * - not a member (or malformed id) → 404: never reveal that a private list exists
 * - member without the required role → 403
 */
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
