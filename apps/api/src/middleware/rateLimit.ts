import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

/**
 * Brute-force protection for credential endpoints. In-memory store: correct for a
 * single instance; multiple instances would need a shared store (Redis/Postgres).
 * Created per app instance so tests stay isolated.
 */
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
