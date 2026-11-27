import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../shared/api/http';
import type { MovieSummary, Paginated, Review } from '../../shared/api/types';

export const MIN_QUERY_LENGTH = 2;

export function useMovieSearch(query: string) {
  const q = query.trim();
  return useInfiniteQuery({
    queryKey: ['search', q],
    queryFn: ({ pageParam, signal }) =>
      apiFetch<Paginated<MovieSummary>>(
        `/movies/search?${new URLSearchParams({ query: q, page: String(pageParam) })}`,
        { signal },
      ),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    enabled: q.length >= MIN_QUERY_LENGTH,
    staleTime: 5 * 60_000,
  });
}

export function movieReviewsQuery(tmdbId: number) {
  return infiniteQueryOptions({
    queryKey: ['movies', tmdbId, 'reviews'],
    queryFn: ({ pageParam, signal }) =>
      apiFetch<Paginated<Review>>(`/movies/${tmdbId}/reviews?page=${pageParam}`, { signal }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: (failureCount, error) =>
      failureCount < 1 &&
      !(error instanceof ApiError && (error.status < 500 || error.code === 'TMDB_NOT_CONFIGURED')),
  });
}

export function useMovieReviews(tmdbId: number) {
  return useInfiniteQuery(movieReviewsQuery(tmdbId));
}
