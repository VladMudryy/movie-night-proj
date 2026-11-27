import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { parseParams, parseQuery } from '../../middleware/validate.js';
import { reviewsQuerySchema, searchQuerySchema, tmdbIdParamsSchema } from './movies.schemas.js';
import * as moviesService from './movies.service.js';

export const moviesRouter = Router();

moviesRouter.use(requireAuth);

moviesRouter.get('/search', async (req, res) => {
  const { query, page } = parseQuery(searchQuerySchema, req);
  res.json(await moviesService.searchMovies(query, page));
});

moviesRouter.get('/:tmdbId/reviews', async (req, res) => {
  const { tmdbId } = parseParams(tmdbIdParamsSchema, req);
  const { page } = parseQuery(reviewsQuerySchema, req);
  const reviews = await moviesService.getReviews(tmdbId, page);
  res.set('Cache-Control', 'no-store').json(reviews);
});
