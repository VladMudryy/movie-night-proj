import { z } from 'zod';
import { TMDB_MAX_PAGE } from '../../integrations/tmdb/mapper.js';

export const searchQuerySchema = z.strictObject({
  query: z.string().trim().min(1, 'Enter a search term').max(100),
  page: z.coerce.number().int().min(1).max(TMDB_MAX_PAGE).default(1),
});

export const tmdbIdParamsSchema = z.object({
  tmdbId: z.coerce.number().int().positive().max(2_147_483_647),
});

export const reviewsQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(TMDB_MAX_PAGE).default(1),
});
