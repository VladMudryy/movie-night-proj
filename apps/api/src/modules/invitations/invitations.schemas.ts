import { z } from 'zod';

export const tokenParamsSchema = z.object({ token: z.string().max(200) });
