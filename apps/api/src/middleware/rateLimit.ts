import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

export const createAuthRateLimiter = (limit = env.AUTH_RATE_LIMIT_MAX) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Try again later.' },
      });
    },
  });
