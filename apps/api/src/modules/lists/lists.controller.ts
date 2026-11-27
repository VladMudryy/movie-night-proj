import type { RequestHandler } from 'express';
import { currentUserId } from '../../middleware/requireAuth.js';
import { getMembership } from '../../middleware/requireListRole.js';
import { parseBody } from '../../middleware/validate.js';
import { notFound } from '../../lib/errors.js';
import {
  addMovieSchema,
  listNameSchema,
  memberParamsSchema,
  movieParamsSchema,
  setWatchedSchema,
} from './lists.schemas.js';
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

function movieIdParam(req: Parameters<RequestHandler>[0]): string {
  const parsed = movieParamsSchema.safeParse(req.params);
  if (!parsed.success) throw notFound('This movie is not in the list', 'MOVIE_NOT_IN_LIST');
  return parsed.data.movieId;
}

export const setWatched: RequestHandler = async (req, res) => {
  const { listId, userId } = getMembership(req);
  const movieId = movieIdParam(req);
  const { watched } = parseBody(setWatchedSchema, req);
  res.json(await listsService.setWatched(listId, movieId, userId, watched));
};

export const removeMovie: RequestHandler = async (req, res) => {
  const { listId, userId } = getMembership(req);
  await listsService.removeMovie(listId, userId, movieIdParam(req));
  res.status(204).end();
};

export const removeMember: RequestHandler = async (req, res) => {
  const { listId, userId, role } = getMembership(req);
  const parsed = memberParamsSchema.safeParse(req.params);
  if (!parsed.success)
    throw notFound('This person is not a member of the list', 'MEMBER_NOT_FOUND');
  await listsService.removeMember(listId, { userId, role }, parsed.data.userId);
  res.status(204).end();
};
