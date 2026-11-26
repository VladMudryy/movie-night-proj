import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { logger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRouter } from './modules/health/health.routes.js';

// Compiled SPA location: apps/web/dist relative to apps/api/{src,dist}.
const WEB_DIST = path.resolve(import.meta.dirname, '../../web/dist');

export function createApp() {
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
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));
  app.use(express.json({ limit: '10kb' }));

  const api = express.Router();
  api.use('/health', healthRouter);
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
