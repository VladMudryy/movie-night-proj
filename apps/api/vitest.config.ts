import { defineConfig } from 'vitest/config';
import { assertSafeTestDatabaseUrl } from './tests/dbSafety.js';

// Integration tests run against a dedicated, disposable Postgres database — never production.
// Deliberately ignores DATABASE_URL/DIRECT_URL from the shell or .env: tests only ever
// read TEST_DATABASE_URL (or the local default), and the guard rejects non-local hosts.
const TEST_DATABASE_URL = assertSafeTestDatabaseUrl(
  process.env.TEST_DATABASE_URL ??
    'postgresql://movienight:movienight@localhost:5432/movienight_test',
);

// Also set on the main process so globalSetup (migrate deploy) targets the test DB.
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.DIRECT_URL = TEST_DATABASE_URL;

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/globalSetup.ts'],
    setupFiles: ['tests/setup.ts'],
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DATABASE_URL,
      DIRECT_URL: TEST_DATABASE_URL,
      SESSION_SECRET: 'test-session-secret-at-least-32-characters-long',
      APP_ORIGIN: 'http://localhost:3000',
      // Fake credential: tests must never call the real TMDB API (see tests/setup.ts).
      TMDB_API_TOKEN: 'test-tmdb-token-not-real',
    },
  },
});
