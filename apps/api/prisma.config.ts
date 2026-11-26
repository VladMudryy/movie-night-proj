import { defineConfig } from 'prisma/config';

// Load the repo-root .env for local CLI usage; in containers env comes from the platform.
try {
  process.loadEnvFile('../../.env');
} catch {
  // no .env file — rely on the real environment
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // Migrations must use a direct (non-pooled) connection on Neon.
    // `prisma generate` needs no connection, so a placeholder keeps builds env-free.
    url:
      process.env.DIRECT_URL ??
      process.env.DATABASE_URL ??
      'postgresql://placeholder:placeholder@localhost:5432/placeholder',
  },
});
