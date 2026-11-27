import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import { logger } from './lib/logger.js';
import { redactInviteTokens } from './lib/redact.js';
import { createSessionMiddleware } from './lib/session.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { originCheck } from './middleware/originCheck.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { invitationsRouter } from './modules/invitations/invitations.routes.js';
import { createListsRouter } from './modules/lists/lists.routes.js';
import { moviesRouter } from './modules/movies/movies.routes.js';

const WEB_DIST = path.resolve(import.meta.dirname, '../../web/dist');

export interface AppOptions {
  authRateLimit?: number;
  registerRateLimit?: number;
  registerMinFillMs?: number;
  inviteRateLimit?: number;
  logger?: Logger;
}

export function createApp(options: AppOptions = {}) {
  const app = express();

  app.disable('x-powered-by');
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
      logger: options.logger ?? logger,
      autoLogging: { ignore: (req) => req.url === '/api/health' },
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: redactInviteTokens(req.url),
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(express.json({ limit: '10kb' }));

  const api = express.Router();
  api.use('/health', healthRouter);
  api.use(originCheck);
  api.use(createSessionMiddleware());
  api.use('/auth', createAuthRouter(options));
  api.use('/lists', createListsRouter(options));
  api.use('/invitations', invitationsRouter);
  api.use('/movies', moviesRouter);
  api.use(notFoundHandler);
  app.use('/api', api);

  if (existsSync(WEB_DIST)) {
    app.use(express.static(WEB_DIST, { index: false, maxAge: '1h' }));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(WEB_DIST, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
