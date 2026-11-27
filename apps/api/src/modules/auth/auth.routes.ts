import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { createAuthRateLimiter } from '../../middleware/rateLimit.js';
import * as auth from './auth.controller.js';

export function createAuthRouter(options: { authRateLimit?: number } = {}) {
  const router = Router();
  const limiter = createAuthRateLimiter(options.authRateLimit);

  router.post('/register', limiter, auth.register);
  router.post('/login', limiter, auth.login);
  router.post('/logout', auth.logout);
  router.get('/me', requireAuth, auth.me);
  return router;
}
