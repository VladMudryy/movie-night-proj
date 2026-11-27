import * as tmdb from '../../integrations/tmdb/client.js';
import type { Movie } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import type { MovieSummary } from './movies.types.js';

export interface MovieDto extends MovieSummary {
  /** Local id (used in list routes); tmdbId identifies the movie externally. */
  id: string;
}

export const searchMovies = (query: string, page: number) => tmdb.searchMovies(query, page);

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

/**
 * Returns the local movie row for a TMDB id, refreshing metadata from TMDB.
 * Metadata always comes from TMDB on the server — never from the client.
 * If TMDB is unavailable but we already know the movie, the stored copy is used.
 */
export async function ensureMovie(tmdbId: number): Promise<Movie> {
  try {
    const data = toRow(await tmdb.getMovie(tmdbId));
    // Race-safe: Prisma compiles this to a native INSERT … ON CONFLICT ("tmdb_id") DO UPDATE
    // (single unique field in `where`, same value in `create`, no nested writes — keep it so).
    // Covered by tests/concurrency.test.ts. The TMDB call above runs outside any transaction.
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
