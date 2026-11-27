import { writeFileSync } from 'node:fs';
import { getMovie } from '../../src/integrations/tmdb/client.js';

const IDS = [
  157336, 329865, 78, 335984, 603, 27205, 348, 438631, 264660, 286217, 62, 313369, 76, 38, 4348,
  122906, 152601, 666277, 194, 8363, 18785, 12133, 8467, 8699, 10625, 4638, 747, 238, 289, 680, 105,
  329, 278, 85, 550, 155, 496243, 129, 244786, 120, 76341, 546554,
];

const movies = [];
for (const id of IDS) {
  const movie = await getMovie(id);
  movies.push(movie);
  console.log(id, movie.title, movie.releaseYear);
}
writeFileSync(new URL('./movies.json', import.meta.url), JSON.stringify(movies, null, 2) + '\n');
console.log(`wrote ${movies.length} movies`);
