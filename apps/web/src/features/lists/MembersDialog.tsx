import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import type { ListDetail } from '../../shared/api/types';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';
import { useNotify } from '../../shared/ui/notify/useNotify';
import { useRemoveMember } from './api';

type Member = ListDetail['members'][number];

interface Props {
  open: boolean;
  list: ListDetail;
  meId: string | undefined;
  onClose: () => void;
}

export function MembersDialog({ open, list, meId, onClose }: Props) {
  const titleId = useId();
  const notify = useNotify();
  const navigate = useNavigate();
  const removeMember = useRemoveMember(list.id);
  const [toRemove, setToRemove] = useState<Member | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const isOwner = list.role === 'OWNER';

  const leave = () => {
    if (!meId) return;
    removeMember.mutate(
      { userId: meId, self: true },
      {
        onSuccess: () => {
          notify(`You left “${list.name}”`);
          navigate('/', { replace: true });
        },
        onError: (err) => notify(err.message, 'error'),
        onSettled: () => setConfirmLeave(false),
      },
    );
  };

  const remove = () => {
    if (!toRemove) return;
    removeMember.mutate(
      { userId: toRemove.userId, self: false },
      {
        onSuccess: () => notify(`Removed ${toRemove.displayName} from “${list.name}”`),
        onError: (err) => notify(err.message, 'error'),
        onSettled: () => setToRemove(null),
      },
    );
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} aria-labelledby={titleId} fullWidth maxWidth="xs">
        <DialogTitle id={titleId}>Members of “{list.name}”</DialogTitle>
        <DialogContent dividers>
          <List disablePadding>
            {list.members.map((m) => {
              const isMe = m.userId === meId;
              return (
                <ListItem
                  key={m.userId}
                  disableGutters
                  secondaryAction={
                    isOwner &&
                    m.role === 'MEMBER' && (
                      <Button
                        color="error"
                        aria-label={`Remove ${m.displayName}`}
                        onClick={() => setToRemove(m)}
                      >
                        Remove
                      </Button>
                    )
                  }
                >
                  <ListItemText
                    primary={`${m.displayName}${isMe ? ' (you)' : ''}`}
                    slotProps={{ primary: { sx: { fontWeight: isMe ? 700 : 400 } } }}
                  />
                  {m.role === 'OWNER' && (
                    <Chip label="Owner" size="small" color="primary" variant="outlined" />
                  )}
                </ListItem>
              );
            })}
          </List>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, flexWrap: 'wrap', gap: 1 }}>
          {!isOwner && (
            <Button color="error" onClick={() => setConfirmLeave(true)}>
              Leave list
            </Button>
          )}
          <Button variant="contained" onClick={onClose}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={toRemove !== null}
        title={`Remove ${toRemove?.displayName ?? ''}?`}
        description={`They will lose access to “${list.name}”. Movies they added stay in the list. They can rejoin only with a valid invite link.`}
        confirmLabel="Remove"
        loading={removeMember.isPending}
        onClose={() => setToRemove(null)}
        onConfirm={remove}
      />
      <ConfirmDialog
        open={confirmLeave}
        title={`Leave “${list.name}”?`}
        description="You will lose access to this list. Movies you added stay in it. You can rejoin only with a valid invite link."
        confirmLabel="Leave list"
        loading={removeMember.isPending}
        onClose={() => setConfirmLeave(false)}
        onConfirm={leave}
      />
    </>
  );
}
