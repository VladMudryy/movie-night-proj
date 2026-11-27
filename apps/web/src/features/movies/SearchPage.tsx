import SearchIcon from '@mui/icons-material/Search';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ApiError } from '../../shared/api/http';
import type { MovieSummary } from '../../shared/api/types';
import { useDebouncedValue } from '../../shared/hooks/useDebouncedValue';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { MovieCard, MovieGrid } from '../../shared/ui/MovieCard';
import { useLists } from '../lists/api';
import { AddToListButton } from './AddToListButton';
import { DestinationListSelect } from './DestinationListSelect';
import { MovieDetailsDialog } from './MovieDetailsDialog';
import { MIN_QUERY_LENGTH, useMovieSearch } from './api';

export function SearchPage() {
  useDocumentTitle('Search movies');
  const [params, setParams] = useSearchParams();
  const lists = useLists();
  // Destination list lives in ?list= (set by "Add movies" on a list page, or by the selector).
  // Falls back to the first list. Selecting a list only updates the URL — it never adds a movie.
  const destination =
    lists.data?.find((l) => l.id === params.get('list')) ?? lists.data?.[0] ?? null;
  const selectDestination = (listId: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('list', listId);
        return next;
      },
      { replace: true },
    );
  const urlQuery = params.get('q') ?? '';
  const [input, setInput] = useState(urlQuery);
  const [selected, setSelected] = useState<MovieSummary | null>(null);
  const query = useDebouncedValue(input.trim(), 300);

  // Two-way sync between the text field and ?q=. `lastSyncedQuery` tells our own URL
  // writes apart from external navigation (sidebar link, back/forward button).
  const lastSyncedQuery = useRef(urlQuery);
  useEffect(() => {
    if (urlQuery !== lastSyncedQuery.current) {
      lastSyncedQuery.current = urlQuery;
      setInput(urlQuery);
    }
  }, [urlQuery]);

  useEffect(() => {
    if (query === lastSyncedQuery.current) return;
    lastSyncedQuery.current = query;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (query) next.set('q', query);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }, [query, setParams]);

  const search = useMovieSearch(query);
  const results = search.data?.pages.flatMap((p) => p.results) ?? [];
  const total = search.data?.pages[0]?.totalResults ?? 0;
  const tooShort = query.length < MIN_QUERY_LENGTH;

  return (
    <>
      <Typography variant="h4" component="h1" sx={{ mb: 3 }}>
        Search movies
      </Typography>

      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={2}
        sx={{ mb: 3, alignItems: { md: 'flex-start' } }}
      >
        <Box component="form" role="search" onSubmit={(e) => e.preventDefault()} sx={{ flex: 1 }}>
          <TextField
            label="Movie title"
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            fullWidth
            slotProps={{
              htmlInput: { maxLength: 100 },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon aria-hidden />
                  </InputAdornment>
                ),
              },
            }}
          />
        </Box>
        {lists.data && destination && (
          <DestinationListSelect
            lists={lists.data}
            value={destination.id}
            onChange={selectDestination}
          />
        )}
      </Stack>

      {/* Polite live region so result counts are announced without stealing focus. */}
      <Typography aria-live="polite" color="text.secondary" sx={{ mb: 2, minHeight: '1.6em' }}>
        {tooShort
          ? `Type at least ${MIN_QUERY_LENGTH} characters to search.`
          : search.isSuccess
            ? `${total.toLocaleString('en')} result${total === 1 ? '' : 's'} for “${query}”`
            : ''}
      </Typography>

      {search.isError && (
        <Alert severity={isNotConfigured(search.error) ? 'warning' : 'error'} sx={{ mb: 3 }}>
          {search.error.message}
          {!isNotConfigured(search.error) && (
            <Button onClick={() => search.refetch()} sx={{ ml: 1 }}>
              Retry
            </Button>
          )}
        </Alert>
      )}

      {search.isLoading && (
        <MovieGrid label="Loading results">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} variant="rounded" height={460} />
          ))}
        </MovieGrid>
      )}

      {search.isSuccess && results.length === 0 && (
        <Typography>No movies found. Try a different title.</Typography>
      )}

      {results.length > 0 && (
        <MovieGrid label="Search results">
          {results.map((movie) => (
            <MovieCard
              key={movie.tmdbId}
              movie={movie}
              onOpenDetails={() => setSelected(movie)}
              actions={destination && <AddToListButton movie={movie} list={destination} />}
            />
          ))}
        </MovieGrid>
      )}

      {search.hasNextPage && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
          <Button
            variant="outlined"
            size="large"
            loading={search.isFetchingNextPage}
            onClick={() => search.fetchNextPage()}
          >
            Load more results
          </Button>
        </Box>
      )}

      <MovieDetailsDialog
        movie={selected}
        onClose={() => setSelected(null)}
        actions={selected && destination && <AddToListButton movie={selected} list={destination} />}
      />
    </>
  );
}

const isNotConfigured = (err: unknown) =>
  err instanceof ApiError && err.code === 'TMDB_NOT_CONFIGURED';
