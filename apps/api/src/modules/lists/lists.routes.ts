import { Router } from 'express';
import { currentUserId, requireAuth } from '../../middleware/requireAuth.js';
import * as listsService from './lists.service.js';

export const listsRouter = Router();

listsRouter.use(requireAuth);

listsRouter.get('/', async (req, res) => {
  res.json(await listsService.listsForUser(currentUserId(req)));
});
