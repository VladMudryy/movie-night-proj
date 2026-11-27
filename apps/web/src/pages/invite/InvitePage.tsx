import GroupAddIcon from '@mui/icons-material/GroupAdd';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../shared/api/http';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { useNotify } from '../../shared/ui/notify/useNotify';
import { useAcceptInvitation, useInvitation } from '../../features/invitations/api';

export function InvitePage() {
  useDocumentTitle('Join a list');
  const { token = '' } = useParams();
  const invitation = useInvitation(token);
  const acceptInvitation = useAcceptInvitation(token);
  const navigate = useNavigate();
  const notify = useNotify();

  if (invitation.isPending) {
    return (
      <Paper variant="outlined" sx={{ p: 4, maxWidth: 640 }} aria-busy>
        <Skeleton variant="text" width="60%" height={48} />
        <Skeleton variant="text" width="80%" />
      </Paper>
    );
  }

  if (invitation.isError) {
    const err = invitation.error;
    const known = err instanceof ApiError && (err.status === 404 || err.status === 410);
    return (
      <Stack spacing={2} sx={{ maxWidth: 640 }}>
        <Typography variant="h4" component="h1">
          Invite link
        </Typography>
        <Alert
          severity={known ? 'warning' : 'error'}
          action={
            !known && (
              <Button color="inherit" onClick={() => invitation.refetch()}>
                Retry
              </Button>
            )
          }
        >
          {err.message}
        </Alert>
        <Link component={RouterLink} to="/">
          Go to your lists
        </Link>
      </Stack>
    );
  }

  const { listId, listName, ownerName, memberCount, alreadyMember } = invitation.data;
  const openList = () => navigate(`/lists/${listId}`, { replace: true });
  const join = () =>
    acceptInvitation.mutate(undefined, {
      onSuccess: () => {
        notify(`You joined “${listName}”`);
        openList();
      },
      onError: (err) => notify(err.message, 'error'),
    });

  return (
    <Paper variant="outlined" sx={{ p: { xs: 3, sm: 4 }, maxWidth: 640 }}>
      <Typography variant="h4" component="h1" gutterBottom>
        Join “{listName}”?
      </Typography>
      <Typography sx={{ mb: 3 }}>
        {ownerName ? `${ownerName} invited you to this list.` : 'You were invited to this list.'} It
        has {memberCount} member{memberCount === 1 ? '' : 's'}. Members can add movies, mark them
        watched and see who added what.
      </Typography>
      {alreadyMember ? (
        <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
          <Alert severity="info">You’re already a member of this list.</Alert>
          <Button variant="contained" size="large" onClick={openList}>
            Open list
          </Button>
        </Stack>
      ) : (
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          <Button
            variant="contained"
            size="large"
            startIcon={<GroupAddIcon />}
            loading={acceptInvitation.isPending}
            onClick={join}
          >
            Join list
          </Button>
          <Button component={RouterLink} to="/">
            Not now
          </Button>
        </Stack>
      )}
    </Paper>
  );
}
