import type { MovieSummary, Paginated, Review } from '../../modules/movies/movies.types.js';
import type {
  TmdbMovieDetails,
  TmdbReview,
  TmdbReviewsResponse,
  TmdbSearchResponse,
  TmdbSearchResult,
} from './schemas.js';

export const TMDB_MAX_PAGE = 500;
export const REVIEW_MAX_LENGTH = 20_000;
const AUTHOR_MAX_LENGTH = 100;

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

export function normalizeReviewContent(raw: string): string {
  const text = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > REVIEW_MAX_LENGTH ? `${text.slice(0, REVIEW_MAX_LENGTH).trimEnd()}…` : text;
}

function safeReviewUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname;
    const tmdbHost = host === 'themoviedb.org' || host.endsWith('.themoviedb.org');
    return url.protocol === 'https:' && tmdbHost ? url.toString() : null;
  } catch {
    return null;
  }
}

function isoDate(raw: string | null | undefined): string | null {
  const time = raw ? Date.parse(raw) : NaN;
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export function toReview(raw: TmdbReview): Review | null {
  const content = normalizeReviewContent(raw.content);
  if (!content) return null;
  const details = raw.author_details;
  const author =
    details?.name?.trim() || raw.author?.trim() || details?.username?.trim() || 'Anonymous';
  const rating = details?.rating;
  return {
    id: raw.id,
    author: author.slice(0, AUTHOR_MAX_LENGTH),
    rating: typeof rating === 'number' && rating >= 0 && rating <= 10 ? rating : null,
    createdAt: isoDate(raw.created_at),
    updatedAt: isoDate(raw.updated_at),
    content,
    url: safeReviewUrl(raw.url),
  };
}

export function toReviewsPage(raw: TmdbReviewsResponse): Paginated<Review> {
  return {
    page: raw.page,
    totalPages: Math.min(raw.total_pages, TMDB_MAX_PAGE),
    totalResults: raw.total_results,
    results: raw.results.flatMap((r) => toReview(r) ?? []),
  };
}
