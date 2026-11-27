import { randomBytes } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { DEMO_USERS, seedDemo } from './seedDemo.js';

function fail(message: string): never {
  console.error(`Demo seed aborted: ${message}`);
  process.exit(1);
}

const url = process.env.SEED_DATABASE_URL;
if (!url) fail('set SEED_DATABASE_URL to the target database connection string.');

let host: string;
try {
  host = new URL(url).hostname;
} catch {
  fail('SEED_DATABASE_URL is not a valid URL.');
}
if (process.env.SEED_CONFIRM_HOST !== host) {
  fail(`set SEED_CONFIRM_HOST=${host} to confirm the target database.`);
}

const provided = process.env.SEED_DEMO_PASSWORD;
if (provided !== undefined && provided.length < 12) {
  fail('SEED_DEMO_PASSWORD must be at least 12 characters.');
}
const password = provided ?? randomBytes(12).toString('base64url');

const pool = new pg.Pool({ connectionString: url, max: 2 });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

try {
  await seedDemo(prisma, password);
  console.log(`Demo data seeded on ${host}.`);
  console.log('Accounts (all share one password):');
  for (const user of Object.values(DEMO_USERS)) console.log(`  ${user.displayName}: ${user.email}`);
  if (provided === undefined) {
    console.log(`Generated password (shown once, not stored): ${password}`);
  }
} finally {
  await prisma.$disconnect();
  await pool.end();
}
