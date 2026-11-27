import { describe, expect, it } from 'vitest';
import { ApiError } from './http';
import { isRetryable, retryUpTo } from './retryPolicy';

const api = (status: number, code: string) => new ApiError(status, code, 'x');

describe('retry policy', () => {
  it('never retries client errors or a TMDB rate limit', () => {
    expect(isRetryable(api(400, 'VALIDATION_ERROR'))).toBe(false);
    expect(isRetryable(api(404, 'LIST_NOT_FOUND'))).toBe(false);
    expect(isRetryable(api(503, 'EXTERNAL_RATE_LIMITED'))).toBe(false);
    expect(isRetryable(api(503, 'TMDB_NOT_CONFIGURED'))).toBe(false);
  });

  it('retries transient failures up to the limit', () => {
    const transient = api(503, 'EXTERNAL_SERVICE_UNAVAILABLE');
    expect(isRetryable(transient)).toBe(true);
    expect(isRetryable(api(0, 'NETWORK_ERROR'))).toBe(true);
    expect(retryUpTo(2)(1, transient)).toBe(true);
    expect(retryUpTo(2)(2, transient)).toBe(false);
  });
});
