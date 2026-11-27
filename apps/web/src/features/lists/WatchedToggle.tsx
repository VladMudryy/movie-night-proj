import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import Button from '@mui/material/Button';
import type { ListEntry } from '../../shared/api/types';
import { useSetWatched, useWatchedPending } from './api';

export function WatchedToggle({ listId, entry }: { listId: string; entry: ListEntry }) {
  const { toggle } = useSetWatched(listId);
  const { watched, movie } = entry;
  const pending = useWatchedPending(listId, movie.id);

  return (
    <Button
      variant={watched ? 'contained' : 'outlined'}
      color={watched ? 'success' : 'primary'}
      startIcon={watched ? <CheckCircleIcon /> : <RadioButtonUncheckedIcon />}
      aria-pressed={watched}
      aria-label={`${movie.title} watched`}
      aria-disabled={pending}
      onClick={() => toggle(movie.id, !watched)}
    >
      Watched
    </Button>
  );
}
