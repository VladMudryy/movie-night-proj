import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../shared/api/http';
import type { User } from '../../shared/api/types';

export const ME_QUERY_KEY = ['me'] as const;

export function useMe() {
  return useQuery<User | null>({
    queryKey: ME_QUERY_KEY,
    queryFn: async () => {
      try {
        return (await apiFetch<{ user: User }>('/auth/me')).user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: Infinity,
  });
}

export interface LoginInput {
  email: string;
  password: string;
}
export interface RegisterInput extends LoginInput {
  displayName: string;
  formToken?: string;
  website?: string;
}

export const REGISTER_TOKEN_KEY = ['auth', 'registerToken'] as const;

export function useRegisterToken() {
  return useQuery({
    queryKey: REGISTER_TOKEN_KEY,
    queryFn: async () => (await apiFetch<{ token: string }>('/auth/register-token')).token,
    staleTime: 30 * 60_000,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

function useAuthMutation<TInput>(path: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) =>
      apiFetch<{ user: User }>(path, { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: ({ user }) => {
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_QUERY_KEY[0] });
      queryClient.setQueryData(ME_QUERY_KEY, user);
    },
  });
}

export const useLogin = () => useAuthMutation<LoginInput>('/auth/login');
export const useRegister = () => useAuthMutation<RegisterInput>('/auth/register');

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<void>('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(ME_QUERY_KEY, null);
    },
  });
}
