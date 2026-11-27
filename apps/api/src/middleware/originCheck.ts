import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence for a same-origin, cookie-authenticated JSON API
 * (OWASP: "verifying origin with standard headers" + SameSite=Lax cookies):
 *  - state-changing requests must come from our own origin;
 *  - bodies must be JSON, which a cross-site HTML form cannot send.
 */
export const originCheck: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.get('origin');
  const fetchSite = req.get('sec-fetch-site');
  const sameOrigin = origin ? origin === env.APP_ORIGIN : fetchSite === 'same-origin';
  if (!sameOrigin) {
    throw new AppError(403, 'CSRF_REJECTED', 'Cross-origin request rejected');
  }

  const hasBody = Number(req.get('content-length') ?? 0) > 0 || req.get('transfer-encoding');
  if (hasBody && !req.is('application/json')) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Request body must be JSON');
  }
  next();
};
