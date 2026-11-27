import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import Button from '@mui/material/Button';
import type { ListEntry } from '../../shared/api/types';
import { useNotify } from '../../shared/ui/useNotify';
import { useSetWatched } from './api';

/**
 * A toggle button: stable label, state exposed via aria-pressed (screen readers say
 * "Interstellar watched, toggle button, pressed") and shown visually by fill + icon.
 */
export function WatchedToggle({ listId, entry }: { listId: string; entry: ListEntry }) {
  const setWatched = useSetWatched(listId);
  const notify = useNotify();
  const { watched, movie } = entry;

  return (
    <Button
      variant={watched ? 'contained' : 'outlined'}
      color={watched ? 'success' : 'primary'}
      startIcon={watched ? <CheckCircleIcon /> : <RadioButtonUncheckedIcon />}
      aria-pressed={watched}
      aria-label={`${movie.title} watched`}
      onClick={() =>
        setWatched.mutate(
          { movieId: movie.id, watched: !watched },
          {
            onError: (err) => notify(`Could not update “${movie.title}”: ${err.message}`, 'error'),
          },
        )
      }
    >
      Watched
    </Button>
  );
}
