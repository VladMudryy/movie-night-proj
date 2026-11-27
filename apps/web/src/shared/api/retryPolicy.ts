import { ApiError } from './http';

const NEVER_RETRY_CODES = new Set(['EXTERNAL_RATE_LIMITED', 'TMDB_NOT_CONFIGURED']);

export function isRetryable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  if (error.status >= 400 && error.status < 500) return false;
  return !NEVER_RETRY_CODES.has(error.code);
}

export const retryUpTo =
  (maxRetries: number) =>
  (failureCount: number, error: unknown): boolean =>
    failureCount < maxRetries && isRetryable(error);
