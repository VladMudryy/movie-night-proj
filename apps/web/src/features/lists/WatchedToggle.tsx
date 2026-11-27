import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import Button from '@mui/material/Button';
import type { ListEntry } from '../../shared/api/types';
import { useSetWatched, useWatchedPending } from './api';

interface Props {
  listId: string;
  entry: ListEntry;
  fullWidth?: boolean;
}

export function WatchedToggle({ listId, entry, fullWidth = false }: Props) {
  const { toggle } = useSetWatched(listId);
  const { watched, movie } = entry;
  const pending = useWatchedPending(listId, movie.id);

  return (
    <Button
      variant={watched ? 'contained' : 'outlined'}
      color={watched ? 'success' : 'primary'}
      startIcon={watched ? <CheckCircleIcon /> : <RadioButtonUncheckedIcon />}
      fullWidth={fullWidth}
      aria-pressed={watched}
      aria-label={`${movie.title} watched`}
      aria-disabled={pending}
      onClick={() => toggle(movie.id, !watched)}
    >
      Watched
    </Button>
  );
}
