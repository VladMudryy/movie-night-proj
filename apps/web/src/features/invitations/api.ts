import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../shared/api/http';
import type { CreatedInvitation, InvitationPreview } from '../../shared/api/types';
import { listsKeys } from '../lists/api';

export function useCreateInvitation(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<CreatedInvitation>(`/lists/${listId}/invitations`, { method: 'POST' }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: listsKeys.detail(listId), exact: true }),
  });
}

export function useRevokeInvitation(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<void>(`/lists/${listId}/invitations`, { method: 'DELETE' }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: listsKeys.detail(listId), exact: true }),
  });
}

export function useInvitation(token: string) {
  return useQuery({
    queryKey: ['invitations', token],
    queryFn: () => apiFetch<InvitationPreview>(`/invitations/${encodeURIComponent(token)}`),
    staleTime: 0,
  });
}

export function useAcceptInvitation(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<{ listId: string; joined: boolean }>(
        `/invitations/${encodeURIComponent(token)}/accept`,
        { method: 'POST' },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listsKeys.all, exact: true }),
  });
}
