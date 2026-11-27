import { Router } from 'express';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { createAuthRateLimiter, createRegisterRateLimiter } from '../../middleware/rateLimit.js';
import * as auth from './auth.controller.js';

export interface AuthRouterOptions {
  authRateLimit?: number;
  registerRateLimit?: number;
  registerMinFillMs?: number;
}

export function createAuthRouter(options: AuthRouterOptions = {}) {
  const router = Router();
  const limiter = createAuthRateLimiter(options.authRateLimit);
  const registerLimiter = createRegisterRateLimiter(options.registerRateLimit);
  const minFillMs = options.registerMinFillMs ?? env.REGISTER_MIN_FILL_MS;

  router.get('/register-token', auth.registerToken);
  router.post('/register', limiter, registerLimiter, auth.createRegisterHandler(minFillMs));
  router.post('/login', limiter, auth.login);
  router.post('/logout', auth.logout);
  router.get('/me', requireAuth, auth.me);
  return router;
}
