import AddIcon from '@mui/icons-material/PlaylistAdd';
import Button from '@mui/material/Button';
import { ApiError } from '../../shared/api/http';
import type { ListSummary, MovieSummary } from '../../shared/api/types';
import { useNotify } from '../../shared/ui/notify/useNotify';
import { useAddMovie } from './api';

interface Props {
  movie: Pick<MovieSummary, 'tmdbId' | 'title'>;
  list: Pick<ListSummary, 'id' | 'name'>;
  onAdded?: () => void;
  fullWidth?: boolean;
}

const SHORT_NAME_MAX = 12;

export function AddToListButton({ movie, list, onAdded, fullWidth = false }: Props) {
  const visibleLabel =
    fullWidth && list.name.length > SHORT_NAME_MAX ? 'Add to list' : `Add to ${list.name}`;
  const addMovie = useAddMovie();
  const notify = useNotify();

  const add = () =>
    addMovie.mutate(
      { listId: list.id, tmdbId: movie.tmdbId },
      {
        onSuccess: () => {
          notify(`Added “${movie.title}” to ${list.name}`);
          onAdded?.();
        },
        onError: (err) =>
          err instanceof ApiError && err.code === 'ALREADY_IN_LIST'
            ? notify(`“${movie.title}” is already in ${list.name}`, 'info')
            : notify(err.message, 'error'),
      },
    );

  return (
    <Button
      variant="contained"
      startIcon={<AddIcon />}
      loading={addMovie.isPending}
      onClick={add}
      fullWidth={fullWidth}
      aria-label={`Add ${movie.title} to ${list.name}`}
      sx={{ whiteSpace: 'normal', textAlign: 'center' }}
    >
      {visibleLabel}
    </Button>
  );
}
