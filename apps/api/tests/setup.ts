import { afterEach, beforeEach, vi } from 'vitest';

/**
 * Network guard: automated tests must never reach real external services (TMDB).
 * Any fetch that a test did not explicitly stub fails loudly.
 */
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown) => {
      throw new Error(`Unexpected real network request in tests: ${String(input)}`);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});
