import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { parseQuery } from '../../middleware/validate.js';
import { searchQuerySchema } from './movies.schemas.js';
import * as moviesService from './movies.service.js';

export const moviesRouter = Router();

// Authenticated: keeps our TMDB quota from being used as an open proxy.
moviesRouter.use(requireAuth);

moviesRouter.get('/search', async (req, res) => {
  const { query, page } = parseQuery(searchQuerySchema, req);
  res.json(await moviesService.searchMovies(query, page));
});
