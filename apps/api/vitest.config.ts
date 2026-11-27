import { defineConfig } from 'vitest/config';
import { assertSafeTestDatabaseUrl } from './tests/dbSafety.js';

const TEST_DATABASE_URL = assertSafeTestDatabaseUrl(
  process.env.TEST_DATABASE_URL ??
    'postgresql://movienight:movienight@localhost:5432/movienight_test',
);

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
      TMDB_API_TOKEN: 'test-tmdb-token-not-real',
      REGISTER_RATE_LIMIT_MAX: '1000',
      REGISTER_MIN_FILL_MS: '0',
    },
  },
});
