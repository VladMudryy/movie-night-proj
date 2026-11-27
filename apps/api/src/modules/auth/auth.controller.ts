import type { Request, RequestHandler } from 'express';
import { cookieOptions, SESSION_COOKIE } from '../../lib/session.js';
import { unauthenticated } from '../../lib/errors.js';
import { currentUserId } from '../../middleware/requireAuth.js';
import { parseBody } from '../../middleware/validate.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import * as authService from './auth.service.js';

/** New session ID on every privilege change — prevents session fixation. */
async function startSession(req: Request, userId: string): Promise<void> {
  await new Promise<void>((resolve, reject) =>
    req.session.regenerate((err) => (err ? reject(err) : resolve())),
  );
  req.session.userId = userId;
  await new Promise<void>((resolve, reject) =>
    req.session.save((err) => (err ? reject(err) : resolve())),
  );
}

export const register: RequestHandler = async (req, res) => {
  const user = await authService.register(parseBody(registerSchema, req));
  await startSession(req, user.id);
  res.status(201).json({ user });
};

export const login: RequestHandler = async (req, res) => {
  const user = await authService.login(parseBody(loginSchema, req));
  await startSession(req, user.id);
  res.json({ user });
};

export const logout: RequestHandler = async (req, res) => {
  await new Promise<void>((resolve, reject) =>
    req.session.destroy((err) => (err ? reject(err) : resolve())),
  );
  res.clearCookie(SESSION_COOKIE, cookieOptions);
  res.status(204).end();
};

export const me: RequestHandler = async (req, res) => {
  const user = await authService.findUser(currentUserId(req));
  if (!user) {
    // Session points at a user that no longer exists.
    req.session.destroy(() => undefined);
    throw unauthenticated();
  }
  res.json({ user });
};
