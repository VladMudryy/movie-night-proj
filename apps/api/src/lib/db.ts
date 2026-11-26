import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from '../config/env.js';

// One pg pool for the whole process: shared by Prisma (driver adapter)
// and, later, by the connect-pg-simple session store.
export const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 10 });

export const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

export async function closeDb(): Promise<void> {
  await prisma.$disconnect();
  await pool.end();
}
