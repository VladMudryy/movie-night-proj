import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const movies = JSON.parse(
  readFileSync(new URL('../apps/api/scripts/demo/movies.json', import.meta.url), 'utf8'),
);
const genreNames = [...new Set(movies.flatMap((m) => m.genres))];
const genreId = (name) => genreNames.indexOf(name) + 1;

const toTmdb = (m) => ({
  id: m.tmdbId,
  title: m.title,
  overview: m.overview,
  release_date: m.releaseDate ?? '',
  poster_path: null,
  vote_average: m.voteAverage ?? 0,
  vote_count: m.voteCount,
});

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

const port = Number(process.env.TMDB_STUB_PORT ?? 4010);

createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${port}`);
  const path = url.pathname.replace(/^\/3/, '');

  if (path === '/genre/movie/list') {
    return send(res, 200, { genres: genreNames.map((name) => ({ id: genreId(name), name })) });
  }
  if (path === '/search/movie') {
    const q = (url.searchParams.get('query') ?? '').toLowerCase();
    const results = movies
      .filter((m) => m.title.toLowerCase().includes(q))
      .map((m) => ({ ...toTmdb(m), genre_ids: m.genres.map(genreId) }));
    return send(res, 200, { page: 1, total_pages: 1, total_results: results.length, results });
  }
  const reviews = path.match(/^\/movie\/(\d+)\/reviews$/);
  if (reviews) return send(res, 200, { page: 1, total_pages: 1, total_results: 0, results: [] });
  const detail = path.match(/^\/movie\/(\d+)$/);
  if (detail) {
    const movie = movies.find((m) => m.tmdbId === Number(detail[1]));
    if (!movie) return send(res, 404, { status_message: 'not found' });
    return send(res, 200, {
      ...toTmdb(movie),
      genres: movie.genres.map((name) => ({ id: genreId(name), name })),
    });
  }
  return send(res, 404, { status_message: 'not found' });
}).listen(port, () => console.log(`TMDB stub listening on ${port}`));
