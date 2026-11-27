import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import { useId, useState } from 'react';
import type { Movie } from '../../shared/api/types';
import { AddToListButton } from './AddToListButton';
import { DestinationListSelect } from './DestinationListSelect';
import { useLists } from './api';

interface Props {
  movie: Movie;
  currentListId: string;
  onClose: () => void;
}

export function AddToAnotherListDialog({ movie, currentListId, onClose }: Props) {
  const titleId = useId();
  const lists = useLists();
  const destinations = lists.data?.filter((l) => l.id !== currentListId) ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const destination = destinations.find((l) => l.id === selectedId) ?? destinations[0] ?? null;

  return (
    <Dialog open onClose={onClose} aria-labelledby={titleId} fullWidth maxWidth="xs">
      <DialogTitle id={titleId}>Add “{movie.title}” to another list</DialogTitle>
      <DialogContent sx={{ overflow: 'visible', '&&': { pt: 1 } }}>
        {lists.isPending ? null : destination ? (
          <DestinationListSelect
            lists={destinations}
            value={destination.id}
            onChange={setSelectedId}
            label="Destination list"
            helperText="Nothing is added until you press the Add button. Watched status is kept separately in each list."
          />
        ) : (
          <Typography>
            You don’t have any other lists yet. Create one from the sidebar first.
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Button onClick={onClose}>Cancel</Button>
        {destination && <AddToListButton movie={movie} list={destination} onAdded={onClose} />}
      </DialogActions>
    </Dialog>
  );
}
