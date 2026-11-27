import { execSync } from 'node:child_process';
import { assertSafeTestDatabaseUrl } from './dbSafety.js';

// Apply migrations to the test database once per run (same command production uses).
export default function setup() {
  assertSafeTestDatabaseUrl(process.env.DIRECT_URL);
  assertSafeTestDatabaseUrl(process.env.DATABASE_URL);
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: process.env });
}
