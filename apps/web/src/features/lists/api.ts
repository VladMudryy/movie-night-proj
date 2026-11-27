import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
  type Mutation,
} from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../shared/api/http';
import type { ListDetail, ListEntry, ListSummary } from '../../shared/api/types';
import { useNotify } from '../../shared/ui/notify/useNotify';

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

export function useListEntries(listId: string | undefined) {
  return useQuery({
    queryKey: listsKeys.entries(listId ?? ''),
    queryFn: () => apiFetch<ListEntry[]>(`/lists/${listId}/movies`),
    enabled: Boolean(listId),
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
    onError: (err, { listId }) => {
      if (err instanceof ApiError && err.code === 'ALREADY_IN_LIST') {
        return queryClient.invalidateQueries({ queryKey: listsKeys.entries(listId) });
      }
    },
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

export function useSetWatched(listId: string) {
  const queryClient = useQueryClient();
  const notify = useNotify();
  const key = listsKeys.entries(listId);
  const mutationKey = ['setWatched', listId];
  const patchEntry = (movieId: string, patch: (e: ListEntry) => ListEntry) =>
    queryClient.setQueryData<ListEntry[]>(key, (old) =>
      old?.map((e) => (e.movie.id === movieId ? patch(e) : e)),
    );
  const mutation = useMutation({
    mutationKey,
    mutationFn: ({ movieId, watched }: WatchedVars) =>
      apiFetch<ListEntry>(`/lists/${listId}/movies/${movieId}`, {
        method: 'PATCH',
        body: JSON.stringify({ watched }),
      }),
    onMutate: async ({ movieId, watched }) => {
      await queryClient.cancelQueries({ queryKey: key });
      patchEntry(movieId, (e) => ({ ...e, watched }));
    },
    onSuccess: (entry, { movieId }) => patchEntry(movieId, () => entry),
    onError: (err, { movieId, watched }) => {
      patchEntry(movieId, (e) => ({ ...e, watched: !watched }));
      notify(`Could not update the watched status: ${err.message}`, 'error');
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey }) === 1) {
        return queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });

  const toggle = (movieId: string, watched: boolean) => {
    // One request per movie at a time: overlapping PATCHes could reach the database out of order.
    if (queryClient.isMutating({ mutationKey, predicate: isFor(movieId) }) > 0) return;
    mutation.mutate({ movieId, watched });
  };
  return { toggle };
}

const isFor = (movieId: string) => (m: Mutation<unknown, Error, unknown, unknown>) =>
  (m.state.variables as WatchedVars | undefined)?.movieId === movieId;

export function useWatchedPending(listId: string, movieId: string) {
  return useIsMutating({ mutationKey: ['setWatched', listId], predicate: isFor(movieId) }) > 0;
}

interface WatchedVars {
  movieId: string;
  watched: boolean;
}

export function useRemoveMember(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId }: { userId: string; self: boolean }) =>
      apiFetch<void>(`/lists/${listId}/members/${userId}`, { method: 'DELETE' }),
    onSuccess: (_data, { self }) => {
      if (self) {
        queryClient.removeQueries({ queryKey: listsKeys.detail(listId) });
        return queryClient.invalidateQueries({ queryKey: listsKeys.all, exact: true });
      }
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: listsKeys.detail(listId), exact: true }),
        queryClient.invalidateQueries({ queryKey: listsKeys.all, exact: true }),
      ]);
    },
  });
}
