import type { ListRole } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import {
  AppError,
  forbidden,
  isRecordNotFound,
  isUniqueViolation,
  notFound,
} from '../../lib/errors.js';
import { lockMembership } from '../../middleware/requireListRole.js';
import { ensureMovie, toMovieDto, type MovieDto } from '../movies/movies.service.js';

export interface ListSummary {
  id: string;
  name: string;
  role: ListRole;
  memberCount: number;
  movieCount: number;
}

export interface ListDetail {
  id: string;
  name: string;
  role: ListRole;
  members: { userId: string; displayName: string; role: ListRole }[];
  activeInvitation?: { expiresAt: Date; createdAt: Date } | null;
}

export interface ListEntryDto {
  movie: MovieDto;
  addedAt: Date;
  addedBy: { id: string; displayName: string } | null;
  watched: boolean;
  watchedAt: Date | null;
  watchedBy: { id: string; displayName: string } | null;
}

const userRef = { select: { id: true, displayName: true } } as const;
const entryInclude = { movie: true, addedBy: userRef, watchedBy: userRef } as const;
const movieNotInList = () => notFound('This movie is not in the list', 'MOVIE_NOT_IN_LIST');

export async function listsForUser(userId: string): Promise<ListSummary[]> {
  const memberships = await prisma.listMember.findMany({
    where: { userId },
    select: {
      role: true,
      list: {
        select: { id: true, name: true, _count: { select: { members: true, movies: true } } },
      },
    },
    orderBy: { list: { createdAt: 'asc' } },
  });

  return memberships.map(({ role, list }) => ({
    id: list.id,
    name: list.name,
    role,
    memberCount: list._count.members,
    movieCount: list._count.movies,
  }));
}

export async function createList(userId: string, name: string): Promise<ListSummary> {
  const list = await prisma.list.create({
    data: { name, members: { create: { userId, role: 'OWNER' } } },
  });
  return { id: list.id, name: list.name, role: 'OWNER', memberCount: 1, movieCount: 0 };
}

export async function getListDetail(listId: string, role: ListRole): Promise<ListDetail> {
  const list = await prisma.list.findUniqueOrThrow({
    where: { id: listId },
    select: {
      id: true,
      name: true,
      members: {
        select: { role: true, user: { select: { id: true, displayName: true } } },
        orderBy: { joinedAt: 'asc' },
      },
    },
  });
  const detail: ListDetail = {
    id: list.id,
    name: list.name,
    role,
    members: list.members.map((m) => ({
      userId: m.user.id,
      displayName: m.user.displayName,
      role: m.role,
    })),
  };
  if (role === 'OWNER') {
    detail.activeInvitation = await prisma.listInvitation.findFirst({
      where: { listId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { expiresAt: true, createdAt: true },
    });
  }
  return detail;
}

export async function deleteList(listId: string): Promise<void> {
  await prisma.list.delete({ where: { id: listId } });
}

export async function listEntries(listId: string): Promise<ListEntryDto[]> {
  const rows = await prisma.listMovie.findMany({
    where: { listId },
    include: entryInclude,
    orderBy: { addedAt: 'desc' },
  });
  return rows.map(toEntryDto);
}

export async function addMovie(
  listId: string,
  userId: string,
  tmdbId: number,
): Promise<ListEntryDto> {
  const alreadyInList = () =>
    new AppError(409, 'ALREADY_IN_LIST', 'This movie is already in the list');

  // Only saves a TMDB call. The (list_id, movie_id) primary key is the real duplicate guard.
  const existing = await prisma.listMovie.findFirst({ where: { listId, movie: { tmdbId } } });
  if (existing) throw alreadyInList();

  const movie = await ensureMovie(tmdbId);
  try {
    const row = await prisma.$transaction(async (tx) => {
      await lockMembership(tx, listId, userId);
      return tx.listMovie.create({
        data: { listId, movieId: movie.id, addedById: userId },
        include: entryInclude,
      });
    });
    return toEntryDto(row);
  } catch (err) {
    if (isUniqueViolation(err)) throw alreadyInList();
    throw err;
  }
}

export async function setWatched(
  listId: string,
  movieId: string,
  userId: string,
  watched: boolean,
): Promise<ListEntryDto> {
  try {
    const row = await prisma.$transaction(async (tx) => {
      await lockMembership(tx, listId, userId);
      return tx.listMovie.update({
        where: { listId_movieId: { listId, movieId } },
        data: watched
          ? { watched: true, watchedAt: new Date(), watchedById: userId }
          : { watched: false, watchedAt: null, watchedById: null },
        include: entryInclude,
      });
    });
    return toEntryDto(row);
  } catch (err) {
    if (isRecordNotFound(err)) throw movieNotInList();
    throw err;
  }
}

export async function removeMovie(listId: string, userId: string, movieId: string): Promise<void> {
  const { count } = await prisma.$transaction(async (tx) => {
    await lockMembership(tx, listId, userId);
    return tx.listMovie.deleteMany({ where: { listId, movieId } });
  });
  if (count === 0) throw movieNotInList();
}

export async function removeMember(
  listId: string,
  actor: { userId: string; role: ListRole },
  targetUserId: string,
): Promise<void> {
  const leaving = actor.userId === targetUserId;
  if (leaving && actor.role === 'OWNER') {
    throw new AppError(
      403,
      'OWNER_CANNOT_LEAVE',
      'The owner cannot leave the list. Delete the list instead.',
    );
  }
  if (!leaving && actor.role !== 'OWNER') throw forbidden('Only the list owner can remove members');

  const { count } = await prisma.listMember.deleteMany({
    where: { listId, userId: targetUserId, role: 'MEMBER' },
  });
  if (count === 0) throw notFound('This person is not a member of the list', 'MEMBER_NOT_FOUND');
}

function toEntryDto(row: {
  movie: Parameters<typeof toMovieDto>[0];
  addedAt: Date;
  addedBy: { id: string; displayName: string } | null;
  watched: boolean;
  watchedAt: Date | null;
  watchedBy: { id: string; displayName: string } | null;
}): ListEntryDto {
  return {
    movie: toMovieDto(row.movie),
    addedAt: row.addedAt,
    addedBy: row.addedBy,
    watched: row.watched,
    watchedAt: row.watchedAt,
    watchedBy: row.watchedBy,
  };
}
