import type { MovieSummary } from '../../src/modules/movies/movies.types.js';

export const interstellar: MovieSummary = {
  tmdbId: 157336,
  title: 'Interstellar',
  overview: 'The adventures of a group of explorers who make use of a newly discovered wormhole.',
  releaseDate: '2014-11-05',
  releaseYear: 2014,
  posterPath: '/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
  voteAverage: 8.5,
  voteCount: 37000,
  genres: ['Adventure', 'Drama', 'Science Fiction'],
};

export const arrival: MovieSummary = {
  tmdbId: 329865,
  title: 'Arrival',
  overview: 'Taking place after alien crafts land around the world.',
  releaseDate: '2016-11-10',
  releaseYear: 2016,
  posterPath: '/x2FJsf1ElAgr63Y3PNPtJrcmpoe.jpg',
  voteAverage: 7.6,
  voteCount: 19000,
  genres: ['Drama', 'Science Fiction', 'Mystery'],
};

export const reviewsPage = {
  page: 1,
  totalPages: 2,
  totalResults: 3,
  results: [
    {
      id: '5a1b2c',
      author: 'Jane Critic',
      rating: 8,
      createdAt: '2015-01-02T10:00:00.000Z',
      updatedAt: null,
      content: 'A stunning <b>space</b> epic with **real** heart.',
      url: 'https://www.themoviedb.org/review/5a1b2c',
    },
  ],
};
