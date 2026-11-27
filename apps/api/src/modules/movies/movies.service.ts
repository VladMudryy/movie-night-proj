import * as tmdb from '../../integrations/tmdb/client.js';
import type { Movie } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import type { MovieSummary } from './movies.types.js';

export interface MovieDto extends MovieSummary {
  id: string;
}

export const searchMovies = (query: string, page: number) => tmdb.searchMovies(query, page);

export const getReviews = (tmdbId: number, page: number) => tmdb.getMovieReviews(tmdbId, page);

function toRow(m: MovieSummary) {
  return {
    title: m.title,
    overview: m.overview,
    releaseDate: m.releaseDate ? new Date(`${m.releaseDate}T00:00:00Z`) : null,
    releaseYear: m.releaseYear,
    posterPath: m.posterPath,
    voteAverage: m.voteAverage,
    voteCount: m.voteCount,
    genres: m.genres,
    metadataUpdatedAt: new Date(),
  };
}

export function toMovieDto(row: Movie): MovieDto {
  return {
    id: row.id,
    tmdbId: row.tmdbId,
    title: row.title,
    overview: row.overview,
    releaseDate: row.releaseDate ? row.releaseDate.toISOString().slice(0, 10) : null,
    releaseYear: row.releaseYear,
    posterPath: row.posterPath,
    voteAverage: row.voteAverage,
    voteCount: row.voteCount,
    genres: row.genres,
  };
}

export async function ensureMovie(tmdbId: number): Promise<Movie> {
  try {
    const data = toRow(await tmdb.getMovie(tmdbId));
    // TMDB runs before, never inside, a transaction. This upsert compiles to INSERT … ON CONFLICT (tmdb_id), so concurrent first adds are race-safe.
    return await prisma.movie.upsert({
      where: { tmdbId },
      create: { tmdbId, ...data },
      update: data,
    });
  } catch (err) {
    if (err instanceof AppError && err.status === 503) {
      const local = await prisma.movie.findUnique({ where: { tmdbId } });
      if (local) return local;
    }
    throw err;
  }
}
