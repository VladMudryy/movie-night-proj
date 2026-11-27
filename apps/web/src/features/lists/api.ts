import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../shared/api/http';
import type { ListDetail, ListEntry, ListSummary } from '../../shared/api/types';

export const listsKeys = {
  all: ['lists'] as const,
  detail: (listId: string) => ['lists', listId] as const,
  entries: (listId: string) => ['lists', listId, 'movies'] as const,
};

export function useLists() {
  return useQuery({
    queryKey: listsKeys.all,
    queryFn: () => apiFetch<ListSummary[]>('/lists'),
  });
}

export function useList(listId: string) {
  return useQuery({
    queryKey: listsKeys.detail(listId),
    queryFn: () => apiFetch<ListDetail>(`/lists/${listId}`),
  });
}

export function useListEntries(listId: string) {
  return useQuery({
    queryKey: listsKeys.entries(listId),
    queryFn: () => apiFetch<ListEntry[]>(`/lists/${listId}/movies`),
  });
}

export function useCreateList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      apiFetch<ListSummary>('/lists', { method: 'POST', body: JSON.stringify({ name }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listsKeys.all, exact: true }),
  });
}

export function useDeleteList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (listId: string) => apiFetch<void>(`/lists/${listId}`, { method: 'DELETE' }),
    onSuccess: (_data, listId) => {
      queryClient.removeQueries({ queryKey: listsKeys.detail(listId) });
      return queryClient.invalidateQueries({ queryKey: listsKeys.all, exact: true });
    },
  });
}

export function useAddMovie() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ listId, tmdbId }: { listId: string; tmdbId: number }) =>
      apiFetch<ListEntry>(`/lists/${listId}/movies`, {
        method: 'POST',
        body: JSON.stringify({ tmdbId }),
      }),
    onSuccess: (_entry, { listId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listsKeys.entries(listId) }),
        queryClient.invalidateQueries({ queryKey: listsKeys.all, exact: true }),
      ]),
  });
}

export function useRemoveMovie(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (movieId: string) =>
      apiFetch<void>(`/lists/${listId}/movies/${movieId}`, { method: 'DELETE' }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listsKeys.entries(listId) }),
        queryClient.invalidateQueries({ queryKey: listsKeys.all, exact: true }),
      ]),
  });
}

/**
 * Optimistic: the card flips immediately, the server response then replaces the entry.
 * On error only the affected entry is reverted (a full snapshot rollback would also undo
 * other toggles still in flight).
 */
export function useSetWatched(listId: string) {
  const queryClient = useQueryClient();
  const key = listsKeys.entries(listId);
  const mutationKey = ['setWatched', listId];
  const patchEntry = (movieId: string, patch: (e: ListEntry) => ListEntry) =>
    queryClient.setQueryData<ListEntry[]>(key, (old) =>
      old?.map((e) => (e.movie.id === movieId ? patch(e) : e)),
    );

  return useMutation({
    mutationKey,
    mutationFn: ({ movieId, watched }: { movieId: string; watched: boolean }) =>
      apiFetch<ListEntry>(`/lists/${listId}/movies/${movieId}`, {
        method: 'PATCH',
        body: JSON.stringify({ watched }),
      }),
    onMutate: async ({ movieId, watched }) => {
      await queryClient.cancelQueries({ queryKey: key }); // an in-flight refetch must not overwrite us
      patchEntry(movieId, (e) => ({ ...e, watched }));
    },
    onSuccess: (entry) => patchEntry(entry.movie.id, () => entry),
    onError: (_err, { movieId, watched }) =>
      patchEntry(movieId, (e) => ({ ...e, watched: !watched })),
    onSettled: () => {
      // Refetch once the last concurrent toggle settles, to pick up other members' changes.
      if (queryClient.isMutating({ mutationKey }) === 1) {
        return queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}
