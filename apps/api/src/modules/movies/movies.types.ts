/** Movie metadata in our own shape (TMDB field names never leak to clients). */
export interface MovieSummary {
  tmdbId: number;
  title: string;
  overview: string | null;
  releaseDate: string | null; // YYYY-MM-DD
  releaseYear: number | null;
  posterPath: string | null;
  voteAverage: number | null;
  voteCount: number;
  genres: string[];
}

export interface Paginated<T> {
  page: number;
  totalPages: number;
  totalResults: number;
  results: T[];
}
