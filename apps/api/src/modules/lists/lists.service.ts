import type { ListRole } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';

export interface ListSummary {
  id: string;
  name: string;
  role: ListRole;
  memberCount: number;
}

/** Every list the user belongs to (owned or joined) — one indexed query on list_members.user_id. */
export async function listsForUser(userId: string): Promise<ListSummary[]> {
  const memberships = await prisma.listMember.findMany({
    where: { userId },
    select: {
      role: true,
      list: { select: { id: true, name: true, _count: { select: { members: true } } } },
    },
    orderBy: { list: { createdAt: 'asc' } },
  });

  return memberships.map(({ role, list }) => ({
    id: list.id,
    name: list.name,
    role,
    memberCount: list._count.members,
  }));
}
