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
  movieCount: number;
}

export interface ListDetail {
  id: string;
  name: string;
  role: ListRole;
  members: { userId: string; displayName: string; role: ListRole }[];
}

export interface MovieSummary {
  tmdbId: number;
  title: string;
  overview: string | null;
  releaseDate: string | null;
  releaseYear: number | null;
  posterPath: string | null;
  voteAverage: number | null;
  voteCount: number;
  genres: string[];
}

/** A movie stored locally (has our own id). */
export interface Movie extends MovieSummary {
  id: string;
}

export interface ListEntry {
  movie: Movie;
  addedAt: string;
  addedBy: { id: string; displayName: string } | null;
  watched: boolean;
  watchedAt: string | null;
  watchedBy: { id: string; displayName: string } | null;
}

export interface Paginated<T> {
  page: number;
  totalPages: number;
  totalResults: number;
  results: T[];
}
