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

export interface Paginated<T> {
  page: number;
  totalPages: number;
  totalResults: number;
  results: T[];
}

export interface Review {
  id: string;
  author: string;
  rating: number | null;
  createdAt: string | null;
  updatedAt: string | null;
  content: string;
  url: string | null;
}
