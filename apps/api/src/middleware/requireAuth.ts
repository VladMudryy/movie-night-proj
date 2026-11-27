import type { RequestHandler } from 'express';
import { unauthenticated } from '../lib/errors.js';

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.session.userId) throw unauthenticated();
  next();
};

/** Typed accessor for handlers mounted behind requireAuth. */
export function currentUserId(req: Express.Request): string {
  const id = req.session.userId;
  if (!id) throw unauthenticated();
  return id;
}
