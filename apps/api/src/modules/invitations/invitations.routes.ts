import { Router } from 'express';
import { requireAuth, currentUserId } from '../../middleware/requireAuth.js';
import { parseParams } from '../../middleware/validate.js';
import { tokenParamsSchema } from './invitations.schemas.js';
import * as invitations from './invitations.service.js';

export const invitationsRouter = Router();

invitationsRouter.use(requireAuth);

invitationsRouter.get('/:token', async (req, res) => {
  const { token } = parseParams(tokenParamsSchema, req);
  res.set('Cache-Control', 'no-store');
  res.json(await invitations.previewInvitation(token, currentUserId(req)));
});

invitationsRouter.post('/:token/accept', async (req, res) => {
  const { token } = parseParams(tokenParamsSchema, req);
  res.json(await invitations.acceptInvitation(token, currentUserId(req)));
});
