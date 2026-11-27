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
