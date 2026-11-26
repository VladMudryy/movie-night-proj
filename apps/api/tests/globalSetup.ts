import { execSync } from 'node:child_process';

// Apply migrations to the test database once per run (same command production uses).
export default function setup() {
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: process.env });
}
