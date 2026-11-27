import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
// Upper bound protects the server from hashing huge inputs (hash-DoS).
const password = z.string().min(8, 'Password must be at least 8 characters').max(128);

export const registerSchema = z.strictObject({
  email,
  password,
  displayName: z.string().trim().min(1, 'Display name is required').max(50),
});

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1).max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
