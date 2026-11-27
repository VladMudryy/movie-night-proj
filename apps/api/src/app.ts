import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { logger } from './lib/logger.js';
import { createSessionMiddleware } from './lib/session.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { originCheck } from './middleware/originCheck.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { listsRouter } from './modules/lists/lists.routes.js';
import { moviesRouter } from './modules/movies/movies.routes.js';

// Compiled SPA location: apps/web/dist relative to apps/api/{src,dist}.
const WEB_DIST = path.resolve(import.meta.dirname, '../../web/dist');

export interface AppOptions {
  /** Max auth attempts per IP per 15 min (defaults to AUTH_RATE_LIMIT_MAX). */
  authRateLimit?: number;
}

export function createApp(options: AppOptions = {}) {
  const app = express();

  app.disable('x-powered-by');
  // Render (and most PaaS) terminate TLS at a proxy; needed for Secure cookies and req.ip.
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:', 'https://image.tmdb.org'],
          'connect-src': ["'self'"],
        },
      },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/api/health' },
      // Concise request logs: no headers/cookies; invitation tokens are stripped from URLs.
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url.replace(/\/invitations\/[^/?]+/, '/invitations/[token]'),
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(express.json({ limit: '10kb' }));

  const api = express.Router();
  api.use('/health', healthRouter); // before session: no DB session lookup for probes
  api.use(originCheck);
  api.use(createSessionMiddleware());
  api.use('/auth', createAuthRouter(options));
  api.use('/lists', listsRouter);
  api.use('/movies', moviesRouter);
  api.use(notFoundHandler);
  app.use('/api', api);

  // Production: Express serves the compiled React app (same origin as the API).
  if (existsSync(WEB_DIST)) {
    app.use(express.static(WEB_DIST, { index: false, maxAge: '1h' }));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(WEB_DIST, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
