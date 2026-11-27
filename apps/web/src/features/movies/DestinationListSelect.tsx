import TextField from '@mui/material/TextField';
import type { ListSummary } from '../../shared/api/types';

interface Props {
  lists: ListSummary[];
  value: string;
  onChange: (listId: string) => void;
}

/** Picks where "Add to …" buttons add movies. Changing it never adds anything by itself. */
export function DestinationListSelect({ lists, value, onChange }: Props) {
  return (
    <TextField
      select
      label="Add movies to"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      helperText="Choose a list, then press “Add to …” on a movie."
      sx={{ minWidth: { sm: 320 } }}
      // Native <select>: best keyboard and screen-reader support, large hit area.
      slotProps={{ select: { native: true } }}
    >
      {lists.map((l) => (
        <option key={l.id} value={l.id}>
          {l.name}
          {l.memberCount > 1 ? ` (shared, ${l.memberCount} members)` : ''}
        </option>
      ))}
    </TextField>
  );
}
