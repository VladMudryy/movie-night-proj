import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  // Public origin of the app (scheme://host[:port]). Used for the CSRF origin check,
  // invitation links and to decide whether cookies are marked Secure.
  APP_ORIGIN: z.url({ protocol: /^https?$/ }).transform((u) => new URL(u).origin),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  // TMDB v4 "API Read Access Token". Optional: without it the app runs, search is disabled.
  TMDB_API_TOKEN: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined)),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // Fail fast at boot with a readable message; never print secret values.
    console.error('Invalid environment configuration:\n' + z.prettifyError(parsed.error));
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === 'production';
export const isSecureOrigin = env.APP_ORIGIN.startsWith('https://');
