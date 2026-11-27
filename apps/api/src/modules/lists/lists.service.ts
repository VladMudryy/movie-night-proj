import type { ListRole } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { AppError, isUniqueViolation, notFound } from '../../lib/errors.js';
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
}

export interface ListEntryDto {
  movie: MovieDto;
  addedAt: Date;
  addedBy: { id: string; displayName: string } | null;
  watched: boolean;
  watchedAt: Date | null;
}

/** Every list the user belongs to (owned or joined) — one indexed query on list_members.user_id. */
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
  // Nested create = one transaction: a list never exists without its owner.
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
  return {
    id: list.id,
    name: list.name,
    role,
    members: list.members.map((m) => ({
      userId: m.user.id,
      displayName: m.user.displayName,
      role: m.role,
    })),
  };
}

export async function deleteList(listId: string): Promise<void> {
  // FK cascades remove memberships and list entries (movies themselves are shared and kept).
  await prisma.list.delete({ where: { id: listId } });
}

export async function listEntries(listId: string): Promise<ListEntryDto[]> {
  const rows = await prisma.listMovie.findMany({
    where: { listId },
    include: { movie: true, addedBy: { select: { id: true, displayName: true } } },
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

  // Cheap pre-check avoids a TMDB round-trip; the primary key still guards against races.
  const existing = await prisma.listMovie.findFirst({ where: { listId, movie: { tmdbId } } });
  if (existing) throw alreadyInList();

  const movie = await ensureMovie(tmdbId);
  try {
    const row = await prisma.listMovie.create({
      data: { listId, movieId: movie.id, addedById: userId },
      include: { movie: true, addedBy: { select: { id: true, displayName: true } } },
    });
    return toEntryDto(row);
  } catch (err) {
    if (isUniqueViolation(err)) throw alreadyInList();
    throw err;
  }
}

export async function removeMovie(listId: string, movieId: string): Promise<void> {
  // Scoped by listId: an id from another list can never be touched (IDOR guard).
  const { count } = await prisma.listMovie.deleteMany({ where: { listId, movieId } });
  if (count === 0) throw notFound('This movie is not in the list', 'MOVIE_NOT_IN_LIST');
}

function toEntryDto(row: {
  movie: Parameters<typeof toMovieDto>[0];
  addedAt: Date;
  addedBy: { id: string; displayName: string } | null;
  watched: boolean;
  watchedAt: Date | null;
}): ListEntryDto {
  return {
    movie: toMovieDto(row.movie),
    addedAt: row.addedAt,
    addedBy: row.addedBy,
    watched: row.watched,
    watchedAt: row.watchedAt,
  };
}
