import type { ListRole } from '../generated/prisma/client.js';

declare global {
  namespace Express {
    interface Request {
      membership?: { listId: string; userId: string; role: ListRole };
    }
  }
}

export {};
