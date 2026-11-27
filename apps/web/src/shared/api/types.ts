// DTOs mirrored from the API (kept small and duplicated on purpose; see docs/decisions.md).
export interface User {
  id: string;
  email: string;
  displayName: string;
}

export type ListRole = 'OWNER' | 'MEMBER';

export interface ListSummary {
  id: string;
  name: string;
  role: ListRole;
  memberCount: number;
}
