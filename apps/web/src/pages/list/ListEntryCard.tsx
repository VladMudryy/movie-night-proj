import DeleteIcon from '@mui/icons-material/DeleteOutlineOutlined';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { WatchedToggle } from '../../features/lists/WatchedToggle';
import { MovieCard } from '../../features/movies/MovieCard';
import type { ListEntry } from '../../shared/api/types';
import { ActionsMenu } from '../../shared/ui/ActionsMenu';
import { addedByText, watchedText } from './entryText';

interface Props {
  listId: string;
  entry: ListEntry;
  meId: string | undefined;
  onOpenDetails: () => void;
  onAddToAnotherList: () => void;
  onRemove: () => void;
}

export function ListEntryCard({
  listId,
  entry,
  meId,
  onOpenDetails,
  onAddToAnotherList,
  onRemove,
}: Props) {
  return (
    <MovieCard
      movie={entry.movie}
      watched={entry.watched}
      onOpenDetails={onOpenDetails}
      meta={
        <Typography variant="body2" color="text.secondary">
          Added by {addedByText(entry, meId)}
          {entry.watched && (
            <>
              <br />
              <Box component="span" sx={{ color: 'success.dark', fontWeight: 600 }}>
                {watchedText(entry, meId)}
              </Box>
            </>
          )}
        </Typography>
      }
      actions={
        <>
          <WatchedToggle listId={listId} entry={entry} fullWidth />
          <ActionsMenu
            label={`More actions for ${entry.movie.title}`}
            actions={[
              {
                label: 'Add to another list',
                icon: <PlaylistAddIcon />,
                onClick: onAddToAnotherList,
              },
              {
                label: 'Remove from list',
                icon: <DeleteIcon />,
                onClick: onRemove,
                danger: true,
              },
            ]}
          />
        </>
      }
    />
  );
}
