import type { RequestHandler } from 'express';
import { currentUserId } from '../../middleware/requireAuth.js';
import { getMembership } from '../../middleware/requireListRole.js';
import { parseBody } from '../../middleware/validate.js';
import { notFound } from '../../lib/errors.js';
import { addMovieSchema, listNameSchema, movieParamsSchema } from './lists.schemas.js';
import * as listsService from './lists.service.js';

export const getMyLists: RequestHandler = async (req, res) => {
  res.json(await listsService.listsForUser(currentUserId(req)));
};

export const createList: RequestHandler = async (req, res) => {
  const { name } = parseBody(listNameSchema, req);
  res.status(201).json(await listsService.createList(currentUserId(req), name));
};

export const getList: RequestHandler = async (req, res) => {
  const { listId, role } = getMembership(req);
  res.json(await listsService.getListDetail(listId, role));
};

export const deleteList: RequestHandler = async (req, res) => {
  await listsService.deleteList(getMembership(req).listId);
  res.status(204).end();
};

export const getEntries: RequestHandler = async (req, res) => {
  res.json(await listsService.listEntries(getMembership(req).listId));
};

export const addMovie: RequestHandler = async (req, res) => {
  const { listId, userId } = getMembership(req);
  const { tmdbId } = parseBody(addMovieSchema, req);
  res.status(201).json(await listsService.addMovie(listId, userId, tmdbId));
};

export const removeMovie: RequestHandler = async (req, res) => {
  const parsed = movieParamsSchema.safeParse(req.params);
  if (!parsed.success) throw notFound('This movie is not in the list', 'MOVIE_NOT_IN_LIST');
  await listsService.removeMovie(getMembership(req).listId, parsed.data.movieId);
  res.status(204).end();
};
