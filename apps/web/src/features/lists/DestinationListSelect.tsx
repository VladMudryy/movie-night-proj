import TextField from '@mui/material/TextField';
import type { ListSummary } from '../../shared/api/types';

interface Props {
  lists: ListSummary[];
  value: string;
  onChange: (listId: string) => void;
  label?: string;
  helperText?: string;
}

export function DestinationListSelect({
  lists,
  value,
  onChange,
  label = 'Add movies to',
  helperText = 'Choose a list, then press “Add to …” on a movie.',
}: Props) {
  return (
    <TextField
      select
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      helperText={helperText}
      sx={{ minWidth: { sm: 320 } }}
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
