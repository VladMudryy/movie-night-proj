import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';

export const FORM_TOKEN_MAX_AGE_MS = 60 * 60 * 1000;

export type FormCheck = 'ok' | 'honeypot' | 'invalid_token' | 'too_fast' | 'expired';

const sign = (issuedAt: string) =>
  createHmac('sha256', env.SESSION_SECRET).update(`register-form:${issuedAt}`).digest('base64url');

export function issueFormToken(now = Date.now()): string {
  const issuedAt = String(now);
  return `${issuedAt}.${sign(issuedAt)}`;
}

export function checkRegistration(
  input: { formToken?: string | undefined; website?: string | undefined },
  minFillMs: number,
  now = Date.now(),
): FormCheck {
  if (input.website) return 'honeypot';
  const [issuedAt, signature, ...rest] = (input.formToken ?? '').split('.');
  if (!issuedAt || !signature || rest.length > 0 || !/^\d{1,15}$/.test(issuedAt)) {
    return 'invalid_token';
  }
  const expected = Buffer.from(sign(issuedAt));
  const given = Buffer.from(signature);
  // Constant-time comparison: the signature can't be guessed byte by byte from response timing.
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return 'invalid_token';
  const age = now - Number(issuedAt);
  if (age < minFillMs) return 'too_fast';
  if (age > FORM_TOKEN_MAX_AGE_MS) return 'expired';
  return 'ok';
}
