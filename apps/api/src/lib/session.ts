import connectPgSimple from 'connect-pg-simple';
import session from 'express-session';
import { env, isSecureOrigin } from '../config/env.js';
import { pool } from './db.js';

const PgStore = connectPgSimple(session);

export const SESSION_COOKIE = 'mn.sid';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: isSecureOrigin, // Secure whenever served over HTTPS (production)
  path: '/',
};

export function createSessionMiddleware() {
  return session({
    name: SESSION_COOKIE,
    secret: env.SESSION_SECRET,
    store: new PgStore({
      pool, // shared with Prisma
      tableName: 'session', // created by Prisma migrations
      createTableIfMissing: false,
      pruneSessionInterval: env.NODE_ENV === 'test' ? false : 15 * 60,
    }),
    resave: false,
    saveUninitialized: false, // no cookie until login/register
    rolling: true, // sliding 7-day expiry
    cookie: { ...cookieOptions, maxAge: SEVEN_DAYS_MS },
  });
}
