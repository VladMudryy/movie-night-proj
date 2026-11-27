import { Router } from 'express';
import { createInviteRateLimiter } from '../../middleware/rateLimit.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { getMembership, requireListRole } from '../../middleware/requireListRole.js';
import * as invitations from '../invitations/invitations.service.js';
import * as lists from './lists.controller.js';

export function createListsRouter(options: { inviteRateLimit?: number } = {}) {
  const listsRouter = Router();
  const inviteLimiter = createInviteRateLimiter(options.inviteRateLimit);

  listsRouter.use(requireAuth);

  listsRouter.get('/', lists.getMyLists);
  listsRouter.post('/', lists.createList);

  listsRouter.get('/:listId', requireListRole('MEMBER'), lists.getList);
  listsRouter.delete('/:listId', requireListRole('OWNER'), lists.deleteList);

  listsRouter.get('/:listId/movies', requireListRole('MEMBER'), lists.getEntries);
  listsRouter.post('/:listId/movies', requireListRole('MEMBER'), lists.addMovie);
  listsRouter.patch('/:listId/movies/:movieId', requireListRole('MEMBER'), lists.setWatched);
  listsRouter.delete('/:listId/movies/:movieId', requireListRole('MEMBER'), lists.removeMovie);

  listsRouter.delete('/:listId/members/:userId', requireListRole('MEMBER'), lists.removeMember);

  listsRouter.post(
    '/:listId/invitations',
    requireListRole('OWNER'),
    inviteLimiter,
    async (req, res) => {
      const { listId, userId } = getMembership(req);
      res.set('Cache-Control', 'no-store');
      res.status(201).json(await invitations.createInvitation(listId, userId));
    },
  );
  listsRouter.delete('/:listId/invitations', requireListRole('OWNER'), async (req, res) => {
    await invitations.revokeInvitations(getMembership(req).listId);
    res.status(204).end();
  });

  return listsRouter;
}
