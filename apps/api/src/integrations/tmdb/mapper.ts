import type { MovieSummary, Paginated } from '../../modules/movies/movies.types.js';
import type { TmdbMovieDetails, TmdbSearchResponse, TmdbSearchResult } from './schemas.js';

/** TMDB only serves the first 500 pages of any result set. */
export const TMDB_MAX_PAGE = 500;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function common(raw: TmdbSearchResult | TmdbMovieDetails, genres: string[]): MovieSummary {
  const releaseDate = raw.release_date && DATE_RE.test(raw.release_date) ? raw.release_date : null;
  return {
    tmdbId: raw.id,
    title: raw.title,
    overview: raw.overview?.trim() || null,
    releaseDate,
    releaseYear: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    posterPath: raw.poster_path || null,
    // TMDB reports 0 for "no votes yet"; that is "unrated", not a rating of zero.
    voteAverage: raw.vote_count && raw.vote_average ? Math.round(raw.vote_average * 10) / 10 : null,
    voteCount: raw.vote_count ?? 0,
    genres,
  };
}

export function toMovieSummary(raw: TmdbSearchResult, genreMap: Map<number, string>): MovieSummary {
  const genres = raw.genre_ids.flatMap((id) => genreMap.get(id) ?? []);
  return common(raw, genres);
}

export function toMovieFromDetails(raw: TmdbMovieDetails): MovieSummary {
  return common(
    raw,
    raw.genres.map((g) => g.name),
  );
}

export function toSearchPage(
  raw: TmdbSearchResponse,
  genreMap: Map<number, string>,
): Paginated<MovieSummary> {
  return {
    page: raw.page,
    totalPages: Math.min(raw.total_pages, TMDB_MAX_PAGE),
    totalResults: raw.total_results,
    results: raw.results.map((r) => toMovieSummary(r, genreMap)),
  };
}
