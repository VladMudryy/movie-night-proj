import type { ListEntry } from '../../shared/api/types';

/**
 * List filters and sort live in the URL (?genre=Thriller&from=1980&to=1999&minRating=7&status=unwatched&sort=rating)
 * so a filtered view survives reloads and can be shared. Filtering happens on the client:
 * lists hold tens to hundreds of movies, already fully loaded.
 * Invalid or unknown values are ignored, never an error.
 */
export const WATCH_STATUSES = ['all', 'unwatched', 'watched'] as const;
export type WatchStatus = (typeof WATCH_STATUSES)[number];

export const SORT_OPTIONS = [
  { value: 'added', label: 'Recently added' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'year', label: 'Newest release' },
  { value: 'title', label: 'Title (A–Z)' },
] as const;
export type SortKey = (typeof SORT_OPTIONS)[number]['value'];

export const MIN_RATINGS = [5, 6, 7, 8] as const;

export interface ListFilters {
  genre: string | null;
  from: number | null;
  to: number | null;
  minRating: number | null;
  status: WatchStatus;
  sort: SortKey;
}

export const DEFAULT_FILTERS: ListFilters = {
  genre: null,
  from: null,
  to: null,
  minRating: null,
  status: 'all',
  sort: 'added',
};

const oneOf = <T extends string>(values: readonly T[], raw: string | null): T | undefined =>
  values.find((v) => v === raw);

function year(raw: string | null): number | null {
  if (!raw || !/^\d{4}$/.test(raw)) return null;
  return Number(raw);
}

export function parseFilters(params: URLSearchParams): ListFilters {
  const rating = Number(params.get('minRating'));
  return {
    genre: params.get('genre')?.trim().slice(0, 50) || null,
    from: year(params.get('from')),
    to: year(params.get('to')),
    minRating: MIN_RATINGS.find((r) => r === rating) ?? null,
    status: oneOf(WATCH_STATUSES, params.get('status')) ?? DEFAULT_FILTERS.status,
    sort:
      oneOf(
        SORT_OPTIONS.map((o) => o.value),
        params.get('sort'),
      ) ?? DEFAULT_FILTERS.sort,
  };
}

/** Writes filters back to the URL, omitting defaults to keep links short. Keeps unrelated params. */
export function writeFilters(prev: URLSearchParams, filters: ListFilters): URLSearchParams {
  const next = new URLSearchParams(prev);
  const set = (key: keyof ListFilters, value: string | number | null) => {
    if (value === null || value === DEFAULT_FILTERS[key]) next.delete(key);
    else next.set(key, String(value));
  };
  set('genre', filters.genre);
  set('from', filters.from);
  set('to', filters.to);
  set('minRating', filters.minRating);
  set('status', filters.status);
  set('sort', filters.sort);
  return next;
}

/** True when any filter (not the sort order) narrows the list. */
export function hasActiveFilters(f: ListFilters): boolean {
  return (
    f.genre !== null ||
    f.from !== null ||
    f.to !== null ||
    f.minRating !== null ||
    f.status !== 'all'
  );
}

/** Nulls (no rating / no release year) always sort last. */
const desc = (a: number | null, b: number | null) => (b ?? -Infinity) - (a ?? -Infinity);

export function applyFilters(entries: ListEntry[], f: ListFilters): ListEntry[] {
  const visible = entries.filter(({ movie, watched }) => {
    if (f.status === 'watched' && !watched) return false;
    if (f.status === 'unwatched' && watched) return false;
    if (f.genre && !movie.genres.includes(f.genre)) return false;
    if (f.minRating !== null && (movie.voteAverage ?? 0) < f.minRating) return false;
    if (f.from !== null && (movie.releaseYear === null || movie.releaseYear < f.from)) return false;
    if (f.to !== null && (movie.releaseYear === null || movie.releaseYear > f.to)) return false;
    return true;
  });

  // Entries arrive newest-first from the API; Array#sort is stable, so ties keep that order.
  switch (f.sort) {
    case 'rating':
      return visible.sort((a, b) => desc(a.movie.voteAverage, b.movie.voteAverage));
    case 'year':
      return visible.sort((a, b) => desc(a.movie.releaseYear, b.movie.releaseYear));
    case 'title':
      return visible.sort((a, b) => a.movie.title.localeCompare(b.movie.title, 'en'));
    case 'added':
      return visible;
  }
}

/** Filter options come from the movies actually in the list — no dead-end choices. */
export function filterOptions(entries: ListEntry[]) {
  const genres = new Set<string>();
  const years = new Set<number>();
  for (const { movie } of entries) {
    movie.genres.forEach((g) => genres.add(g));
    if (movie.releaseYear !== null) years.add(movie.releaseYear);
  }
  return {
    genres: [...genres].sort((a, b) => a.localeCompare(b, 'en')),
    years: [...years].sort((a, b) => a - b),
  };
}
