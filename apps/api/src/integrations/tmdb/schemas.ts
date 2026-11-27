import { z } from 'zod';

// TMDB responses are untrusted external data: validate the fields we use, tolerate
// nulls/empties, and ignore everything else.
const nullableString = z.string().nullish().catch(null);

const baseMovie = {
  id: z.number().int().positive(),
  title: z.string().min(1),
  overview: nullableString,
  release_date: nullableString, // "" when unknown
  poster_path: nullableString,
  vote_average: z.number().nullish().catch(null),
  vote_count: z.number().int().nonnegative().nullish().catch(0),
};

export const tmdbSearchResultSchema = z.object({
  ...baseMovie,
  genre_ids: z.array(z.number()).catch([]),
});

export const tmdbSearchResponseSchema = z.object({
  page: z.number().int(),
  total_pages: z.number().int(),
  total_results: z.number().int(),
  // Drop individual malformed items instead of failing the whole search.
  results: z.array(z.unknown()).transform((items) =>
    items.flatMap((item) => {
      const parsed = tmdbSearchResultSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }),
  ),
});

export const tmdbMovieDetailsSchema = z.object({
  ...baseMovie,
  genres: z.array(z.object({ id: z.number(), name: z.string() })).catch([]),
});

export const tmdbGenreListSchema = z.object({
  genres: z.array(z.object({ id: z.number(), name: z.string() })),
});

export type TmdbSearchResult = z.infer<typeof tmdbSearchResultSchema>;
export type TmdbSearchResponse = z.infer<typeof tmdbSearchResponseSchema>;
export type TmdbMovieDetails = z.infer<typeof tmdbMovieDetailsSchema>;
