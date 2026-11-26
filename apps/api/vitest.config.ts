import { defineConfig } from 'vitest/config';

// Integration tests run against a dedicated, disposable Postgres database — never production.
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://movienight:movienight@localhost:5432/movienight_test';

// Also set on the main process so globalSetup (migrate deploy) targets the test DB.
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.DIRECT_URL = TEST_DATABASE_URL;

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/globalSetup.ts'],
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DATABASE_URL,
      DIRECT_URL: TEST_DATABASE_URL,
    },
  },
});
