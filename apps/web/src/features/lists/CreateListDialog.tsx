import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import TextField from '@mui/material/TextField';
import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useCreateList } from './api';

export function CreateListDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const titleId = useId();
  const [name, setName] = useState('');
  const createList = useCreateList();
  const navigate = useNavigate();

  const close = () => {
    setName('');
    createList.reset();
    onClose();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    createList.mutate(name, {
      onSuccess: (list) => {
        close();
        navigate(`/lists/${list.id}`);
      },
    });
  };

  return (
    <Dialog open={open} onClose={close} aria-labelledby={titleId} fullWidth maxWidth="xs">
      <form onSubmit={onSubmit} noValidate>
        <DialogTitle id={titleId}>New list</DialogTitle>
        <DialogContent>
          {createList.isError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {createList.error.message}
            </Alert>
          )}
          <TextField
            label="List name"
            helperText="For example: Friday movie night, Office sci-fi"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            fullWidth
            margin="dense"
            slotProps={{ htmlInput: { maxLength: 100 } }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={close}>Cancel</Button>
          <Button
            type="submit"
            variant="contained"
            disabled={!name.trim()}
            loading={createList.isPending}
          >
            Create list
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
