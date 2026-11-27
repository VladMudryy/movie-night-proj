import { rateLimit, type Options } from 'express-rate-limit';
import { env } from '../config/env.js';
import { currentUserId } from './requireAuth.js';

const base = (message: string): Partial<Options> => ({
  windowMs: 15 * 60 * 1000,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({ error: { code: 'TOO_MANY_REQUESTS', message } });
  },
});

export const createAuthRateLimiter = (limit = env.AUTH_RATE_LIMIT_MAX) =>
  rateLimit({ ...base('Too many attempts. Try again later.'), limit });

export const createRegisterRateLimiter = (limit = env.REGISTER_RATE_LIMIT_MAX) =>
  rateLimit({
    ...base('Too many accounts created from this network. Try again later.'),
    windowMs: 60 * 60 * 1000,
    limit,
    skipFailedRequests: true,
  });

export const DEFAULT_INVITE_RATE_LIMIT = 20;

export const createInviteRateLimiter = (limit = DEFAULT_INVITE_RATE_LIMIT) =>
  rateLimit({
    ...base('Too many invite links created. Try again later.'),
    limit,
    keyGenerator: (req) => currentUserId(req),
  });
