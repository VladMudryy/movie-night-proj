import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../shared/api/http';
import type { ListSummary } from '../../shared/api/types';

export const listsKeys = {
  all: ['lists'] as const,
};

export function useLists() {
  return useQuery({
    queryKey: listsKeys.all,
    queryFn: () => apiFetch<ListSummary[]>('/lists'),
  });
}
