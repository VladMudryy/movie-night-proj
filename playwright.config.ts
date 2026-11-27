import { defineConfig, devices } from '@playwright/test';
import { assertSafeTestDatabaseUrl } from './apps/api/tests/dbSafety.js';

const PORT = 3100;
const STUB_PORT = 4010;
const DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  'postgresql://movienight:movienight@localhost:5432/movienight_test';
assertSafeTestDatabaseUrl(DATABASE_URL);

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/tmdb-stub.mjs',
      url: `http://localhost:${STUB_PORT}/3/genre/movie/list`,
      env: { TMDB_STUB_PORT: String(STUB_PORT) },
      reuseExistingServer: false,
    },
    {
      command: 'npm run build && npm run db:deploy && node apps/api/dist/server.js',
      url: `http://localhost:${PORT}/api/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'production',
        PORT: String(PORT),
        LOG_LEVEL: 'warn',
        DATABASE_URL,
        DIRECT_URL: DATABASE_URL,
        SESSION_SECRET: 'e2e-session-secret-at-least-32-characters',
        APP_ORIGIN: `http://localhost:${PORT}`,
        TMDB_API_TOKEN: 'e2e-fake-token',
        TMDB_API_BASE_URL: `http://localhost:${STUB_PORT}/3`,
      },
    },
  ],
});
