import CasinoIcon from '@mui/icons-material/CasinoOutlined';
import TuneIcon from '@mui/icons-material/Tune';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import type { Theme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useId, useState, type ReactNode } from 'react';
import {
  DEFAULT_FILTERS,
  hasActiveFilters,
  MIN_RATINGS,
  SORT_OPTIONS,
  type ListFilters,
  type WatchStatus,
} from './listFilters';

interface Props {
  filters: ListFilters;
  options: { genres: string[]; years: number[] };
  visibleCount: number;
  totalCount: number;
  onChange: (filters: ListFilters) => void;
  onPick: () => void;
}

const STATUS_LABELS: Record<WatchStatus, string> = {
  all: 'All',
  unwatched: 'To watch',
  watched: 'Watched',
};

export function ListFiltersBar({
  filters,
  options,
  visibleCount,
  totalCount,
  onChange,
  onPick,
}: Props) {
  const compact = useMediaQuery((t: Theme) => t.breakpoints.down('sm'));
  const [expanded, setExpanded] = useState(false);
  const showSelects = !compact || expanded;
  const update = (patch: Partial<ListFilters>) => onChange({ ...filters, ...patch });
  const num = (v: string) => (v === '' ? null : Number(v));
  const genres =
    filters.genre && !options.genres.includes(filters.genre)
      ? [filters.genre, ...options.genres]
      : options.genres;
  const years = [...new Set([...options.years, filters.from, filters.to])]
    .filter((y) => y !== null)
    .sort((a, b) => a - b);

  const narrowCount = [filters.genre, filters.from, filters.to, filters.minRating].filter(
    (v) => v !== null,
  ).length;
  const selectsId = useId();

  return (
    <Paper
      component="section"
      variant="outlined"
      aria-label="Filter and sort movies"
      sx={{ mb: 3, p: { xs: 2, md: 2.5 }, display: 'flex', flexDirection: 'column', gap: 2 }}
    >
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
        <ToggleButtonGroup
          exclusive
          value={filters.status}
          onChange={(_e, value: WatchStatus | null) => value && update({ status: value })}
          aria-label="Watched status"
        >
          {(Object.keys(STATUS_LABELS) as WatchStatus[]).map((s) => (
            <ToggleButton key={s} value={s} sx={{ px: 2.5 }}>
              {STATUS_LABELS[s]}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <Box sx={{ flex: 1 }} />
        {compact && (
          <Button
            variant="outlined"
            startIcon={<TuneIcon />}
            aria-expanded={showSelects}
            aria-controls={selectsId}
            onClick={() => setExpanded((v) => !v)}
          >
            Filters{narrowCount > 0 ? ` (${narrowCount})` : ''}
          </Button>
        )}
        <Button
          variant="contained"
          color="secondary"
          size="large"
          startIcon={<CasinoIcon />}
          disabled={visibleCount === 0}
          onClick={onPick}
        >
          Pick for me
        </Button>
      </Stack>

      {showSelects && (
        <Stack id={selectsId} direction="row" sx={{ flexWrap: 'wrap', gap: 2 }}>
          <NativeSelect
            label="Genre"
            value={filters.genre ?? ''}
            onChange={(v) => update({ genre: v || null })}
          >
            <option value="">Any genre</option>
            {genres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            label="Released from"
            value={filters.from ?? ''}
            onChange={(v) => update({ from: num(v) })}
          >
            <option value="">Any year</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            label="Released until"
            value={filters.to ?? ''}
            onChange={(v) => update({ to: num(v) })}
          >
            <option value="">Any year</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            label="Rating"
            value={filters.minRating ?? ''}
            onChange={(v) => update({ minRating: num(v) })}
          >
            <option value="">Any rating</option>
            {MIN_RATINGS.map((r) => (
              <option key={r} value={r}>
                {r}+ stars
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            label="Sort by"
            value={filters.sort}
            onChange={(v) => update({ sort: v as ListFilters['sort'] })}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </Stack>
      )}

      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          gap: 2,
          minHeight: hasActiveFilters(filters) ? 44 : 0,
        }}
      >
        <Typography aria-live="polite" color="text.secondary">
          {hasActiveFilters(filters) ? `Showing ${visibleCount} of ${totalCount} movies` : ''}
        </Typography>
        {hasActiveFilters(filters) && (
          <Button onClick={() => onChange({ ...DEFAULT_FILTERS, sort: filters.sort })}>
            Clear filters
          </Button>
        )}
      </Stack>
    </Paper>
  );
}

function NativeSelect(props: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <TextField
      select
      label={props.label}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      sx={{ minWidth: 170, flex: { xs: '1 1 100%', sm: '0 0 auto' } }}
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
    >
      {props.children}
    </TextField>
  );
}
