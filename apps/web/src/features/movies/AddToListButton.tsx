import AddIcon from '@mui/icons-material/PlaylistAdd';
import Button from '@mui/material/Button';
import { ApiError } from '../../shared/api/http';
import type { ListSummary, MovieSummary } from '../../shared/api/types';
import { useNotify } from '../../shared/ui/useNotify';
import { useAddMovie } from '../lists/api';

interface Props {
  movie: Pick<MovieSummary, 'tmdbId' | 'title'>;
  list: Pick<ListSummary, 'id' | 'name'>;
  onAdded?: () => void;
}

export function AddToListButton({ movie, list, onAdded }: Props) {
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
      aria-label={`Add ${movie.title} to ${list.name}`}
    >
      Add to {list.name}
    </Button>
  );
}
