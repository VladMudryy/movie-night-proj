import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireListRole } from '../../middleware/requireListRole.js';
import * as lists from './lists.controller.js';

export const listsRouter = Router();

listsRouter.use(requireAuth);

listsRouter.get('/', lists.getMyLists);
listsRouter.post('/', lists.createList);

listsRouter.get('/:listId', requireListRole('MEMBER'), lists.getList);
listsRouter.delete('/:listId', requireListRole('OWNER'), lists.deleteList);

listsRouter.get('/:listId/movies', requireListRole('MEMBER'), lists.getEntries);
listsRouter.post('/:listId/movies', requireListRole('MEMBER'), lists.addMovie);
listsRouter.patch('/:listId/movies/:movieId', requireListRole('MEMBER'), lists.setWatched);
listsRouter.delete('/:listId/movies/:movieId', requireListRole('MEMBER'), lists.removeMovie);
