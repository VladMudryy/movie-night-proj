import { useInfiniteQuery } from '@tanstack/react-query';
import { apiFetch } from '../../shared/api/http';
import type { MovieSummary, Paginated } from '../../shared/api/types';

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
