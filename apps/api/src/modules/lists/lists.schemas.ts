import { z } from 'zod';

export const listNameSchema = z.strictObject({
  name: z.string().trim().min(1, 'Name is required').max(100),
});

export const addMovieSchema = z.strictObject({
  tmdbId: z.number().int().positive(),
});

export const movieParamsSchema = z.object({
  listId: z.uuid(),
  movieId: z.uuid({ error: 'Movie not found' }),
});

export const setWatchedSchema = z.strictObject({
  watched: z.boolean(),
});

export const memberParamsSchema = z.object({
  listId: z.uuid(),
  userId: z.uuid(),
});
