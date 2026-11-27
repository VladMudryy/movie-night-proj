import AddIcon from '@mui/icons-material/PlaylistAdd';
import Button from '@mui/material/Button';
import { ApiError } from '../../shared/api/http';
import type { ListSummary, MovieSummary } from '../../shared/api/types';
import { useNotify } from '../../shared/ui/useNotify';
import { useAddMovie } from '../lists/api';

interface Props {
  movie: Pick<MovieSummary, 'tmdbId' | 'title'>;
  /** Destination chosen separately (e.g. the page-level list selector). */
  list: Pick<ListSummary, 'id' | 'name'>;
}

/**
 * The only control that adds a movie. Choosing the destination list is a separate,
 * side-effect-free action — nothing is added until this button is pressed.
 */
export function AddToListButton({ movie, list }: Props) {
  const addMovie = useAddMovie();
  const notify = useNotify();

  const add = () =>
    addMovie.mutate(
      { listId: list.id, tmdbId: movie.tmdbId },
      {
        onSuccess: () => notify(`Added “${movie.title}” to ${list.name}`),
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
