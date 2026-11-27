import argon2 from 'argon2';
import { prisma } from '../../lib/db.js';
import { AppError, isUniqueViolation } from '../../lib/errors.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';

export const DEFAULT_LIST_NAME = 'My watchlist';

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
}

const publicUserSelect = { id: true, email: true, displayName: true } as const;

// Verified against when the email is unknown, so response time doesn't reveal
// whether an account exists (timing-based user enumeration).
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= argon2.hash('timing-equaliser-not-a-password'));

export async function register(input: RegisterInput): Promise<PublicUser> {
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });

  try {
    // Account and its initial list are created atomically: never a user without a list.
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: input.email, displayName: input.displayName, passwordHash },
        select: publicUserSelect,
      });
      await tx.list.create({
        data: { name: DEFAULT_LIST_NAME, members: { create: { userId: user.id, role: 'OWNER' } } },
      });
      return user;
    });
  } catch (err) {
    // Unique index is the source of truth (race-safe), not a pre-check.
    if (isUniqueViolation(err)) {
      throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
    }
    throw err;
  }
}

export async function login(input: LoginInput): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const valid = user
    ? await argon2.verify(user.passwordHash, input.password)
    : (await argon2.verify(await getDummyHash(), input.password), false);

  if (!user || !valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }
  return { id: user.id, email: user.email, displayName: user.displayName };
}

export async function findUser(userId: string): Promise<PublicUser | null> {
  return prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect });
}
