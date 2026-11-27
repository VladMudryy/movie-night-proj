import { z } from 'zod';

const nullableString = z.string().nullish().catch(null);

const baseMovie = {
  id: z.number().int().positive(),
  title: z.string().min(1),
  overview: nullableString,
  release_date: nullableString,
  poster_path: nullableString,
  vote_average: z.number().nullish().catch(null),
  vote_count: z.number().int().nonnegative().nullish().catch(0),
};

export const tmdbSearchResultSchema = z.object({
  ...baseMovie,
  genre_ids: z.array(z.number()).catch([]),
});

function paginated<T extends z.ZodType>(item: T) {
  return z.object({
    page: z.number().int(),
    total_pages: z.number().int(),
    total_results: z.number().int(),
    results: z.array(z.unknown()).transform((items) =>
      items.flatMap((raw) => {
        const parsed = item.safeParse(raw);
        return parsed.success ? [parsed.data as z.infer<T>] : [];
      }),
    ),
  });
}

export const tmdbSearchResponseSchema = paginated(tmdbSearchResultSchema);

export const tmdbMovieDetailsSchema = z.object({
  ...baseMovie,
  genres: z.array(z.object({ id: z.number(), name: z.string() })).catch([]),
});

export const tmdbReviewSchema = z.object({
  id: z.string().min(1),
  author: nullableString,
  author_details: z
    .object({
      name: nullableString,
      username: nullableString,
      rating: z.number().nullish().catch(null),
    })
    .nullish()
    .catch(null),
  content: z.string(),
  created_at: nullableString,
  updated_at: nullableString,
  url: nullableString,
});

export const tmdbReviewsResponseSchema = paginated(tmdbReviewSchema);

export const tmdbGenreListSchema = z.object({
  genres: z.array(z.object({ id: z.number(), name: z.string() })),
});

export type TmdbSearchResult = z.infer<typeof tmdbSearchResultSchema>;
export type TmdbSearchResponse = z.infer<typeof tmdbSearchResponseSchema>;
export type TmdbMovieDetails = z.infer<typeof tmdbMovieDetailsSchema>;
export type TmdbReview = z.infer<typeof tmdbReviewSchema>;
export type TmdbReviewsResponse = z.infer<typeof tmdbReviewsResponseSchema>;
