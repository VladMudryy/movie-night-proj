import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useId, useRef, useState } from 'react';
import type { CreatedInvitation, ListDetail } from '../../shared/api/types';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';
import { useNotify } from '../../shared/ui/notify/useNotify';
import { useCreateInvitation, useRevokeInvitation } from './api';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeStyle: 'short' });
const formatDate = (iso: string) => dateFormat.format(new Date(iso));

interface Props {
  open: boolean;
  list: ListDetail;
  onClose: () => void;
}

export function InviteDialog({ open, list, onClose }: Props) {
  const titleId = useId();
  const notify = useNotify();
  const inputRef = useRef<HTMLInputElement>(null);
  const [created, setCreated] = useState<CreatedInvitation | null>(null);
  const [confirm, setConfirm] = useState<'replace' | 'revoke' | null>(null);
  const createLink = useCreateInvitation(list.id);
  const revokeLink = useRevokeInvitation(list.id);
  const hasActiveLink = Boolean(created ?? list.activeInvitation);

  const close = () => {
    setCreated(null);
    createLink.reset();
    onClose();
  };

  const create = () =>
    createLink.mutate(undefined, {
      onSuccess: (invitation) => setCreated(invitation),
      onError: (err) => notify(err.message, 'error'),
      onSettled: () => setConfirm(null),
    });

  const revoke = () =>
    revokeLink.mutate(undefined, {
      onSuccess: () => {
        setCreated(null);
        notify('Invite link revoked');
      },
      onError: (err) => notify(err.message, 'error'),
      onSettled: () => setConfirm(null),
    });

  const copy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.url);
      notify('Link copied');
    } catch {
      inputRef.current?.select();
      notify('Press Ctrl+C (or ⌘+C) to copy the selected link', 'info');
    }
  };

  return (
    <>
      <Dialog open={open} onClose={close} aria-labelledby={titleId} fullWidth maxWidth="sm">
        <DialogTitle id={titleId}>Invite people to “{list.name}”</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Typography>
              Anyone with the link can join this list for 7 days. There is only one link at a time:{' '}
              <strong>creating a new link turns off the previous one</strong>. People who already
              joined keep their access.
            </Typography>

            {created && (
              <>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <TextField
                    label="Invite link"
                    value={created.url}
                    fullWidth
                    inputRef={inputRef}
                    onFocus={(e) => e.target.select()}
                    slotProps={{ htmlInput: { readOnly: true } }}
                  />
                  <Button variant="contained" startIcon={<ContentCopyIcon />} onClick={copy}>
                    Copy
                  </Button>
                </Stack>
                <Alert severity="warning">
                  Copy it now: for security the link is shown only once. It works until{' '}
                  {formatDate(created.expiresAt)}.
                </Alert>
              </>
            )}

            {!created && list.activeInvitation && (
              <Alert severity="info">
                A link is active until {formatDate(list.activeInvitation.expiresAt)}. It can’t be
                shown again. To share a link now, create a new one; the current link will stop
                working.
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, flexWrap: 'wrap', gap: 1 }}>
          {hasActiveLink && (
            <Button color="error" onClick={() => setConfirm('revoke')}>
              Revoke link
            </Button>
          )}
          <Button onClick={close}>Close</Button>
          <Button
            variant="contained"
            loading={createLink.isPending && confirm === null}
            onClick={() => (hasActiveLink ? setConfirm('replace') : create())}
          >
            {hasActiveLink ? 'Create new link' : 'Create invite link'}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirm === 'replace'}
        title="Replace the invite link?"
        description="The current link will stop working immediately. People who already joined keep their access."
        confirmLabel="Create new link"
        loading={createLink.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={create}
      />
      <ConfirmDialog
        open={confirm === 'revoke'}
        title="Revoke the invite link?"
        description="Nobody will be able to join with it any more. People who already joined keep their access."
        confirmLabel="Revoke link"
        loading={revokeLink.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={revoke}
      />
    </>
  );
}
