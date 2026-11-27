import type { ListRole } from '../generated/prisma/client.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireListRole: the caller's membership in :listId. */
      membership?: { listId: string; userId: string; role: ListRole };
    }
  }
}

export {};
