import type { Request, RequestHandler } from 'express';
import { cookieOptions, SESSION_COOKIE } from '../../lib/session.js';
import { AppError, unauthenticated } from '../../lib/errors.js';
import { currentUserId } from '../../middleware/requireAuth.js';
import { parseBody } from '../../middleware/validate.js';
import { loginSchema, registerRequestSchema } from './auth.schemas.js';
import { checkRegistration, issueFormToken } from './registrationGuard.js';
import * as authService from './auth.service.js';

async function startSession(req: Request, userId: string): Promise<void> {
  await new Promise<void>((resolve, reject) =>
    req.session.regenerate((err) => (err ? reject(err) : resolve())),
  );
  req.session.userId = userId;
  await new Promise<void>((resolve, reject) =>
    req.session.save((err) => (err ? reject(err) : resolve())),
  );
}

export function createRegisterHandler(minFillMs: number): RequestHandler {
  return async (req, res) => {
    const { formToken, website, ...input } = parseBody(registerRequestSchema, req);
    const check = checkRegistration({ formToken, website }, minFillMs);
    if (check !== 'ok') {
      req.log.warn({ reason: check }, 'Registration rejected by bot protection');
      throw new AppError(
        400,
        'REGISTRATION_REJECTED',
        'We could not create your account. Please wait a moment and try again.',
      );
    }
    const user = await authService.register(input);
    await startSession(req, user.id);
    res.status(201).json({ user });
  };
}

export const registerToken: RequestHandler = (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ token: issueFormToken() });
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
    req.session.destroy(() => undefined);
    throw unauthenticated();
  }
  res.json({ user });
};
