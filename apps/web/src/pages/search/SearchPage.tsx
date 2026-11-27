import CheckCircleIcon from '@mui/icons-material/CheckCircle';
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
import { EmptyState } from '../../shared/ui/EmptyState';
import { MovieCard, MovieGrid } from '../../features/movies/MovieCard';
import { useListEntries, useLists } from '../../features/lists/api';
import { AddToListButton } from '../../features/lists/AddToListButton';
import { DestinationListSelect } from '../../features/lists/DestinationListSelect';
import { MovieDetailsDialog } from '../../features/movies/MovieDetailsDialog';
import { MIN_QUERY_LENGTH, useMovieSearch } from '../../features/movies/api';

export function SearchPage() {
  useDocumentTitle('Search movies');
  const [params, setParams] = useSearchParams();
  const lists = useLists();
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
  const destinationEntries = useListEntries(destination?.id);
  const inDestination = destinationEntries.isSuccess
    ? new Set(destinationEntries.data.map((e) => e.movie.tmdbId))
    : null;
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

      <Typography aria-live="polite" color="text.secondary" sx={{ mb: 2, minHeight: '1.6em' }}>
        {tooShort
          ? query.length > 0
            ? `Type at least ${MIN_QUERY_LENGTH} characters to search.`
            : ''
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

      {query.length === 0 && (
        <EmptyState
          icon={<SearchIcon />}
          title="Find something to watch"
          description="Search by title, then add movies to one of your lists. Ratings and reviews come from TMDB."
        />
      )}

      {search.isSuccess && results.length === 0 && (
        <EmptyState
          icon={<SearchIcon />}
          title="No movies found"
          description={`Nothing matches “${query}”. Check the spelling or try a shorter title.`}
        />
      )}

      {results.length > 0 && (
        <MovieGrid label="Search results">
          {results.map((movie) => (
            <MovieCard
              key={movie.tmdbId}
              movie={movie}
              onOpenDetails={() => setSelected(movie)}
              actions={
                destination &&
                (inDestination?.has(movie.tmdbId) ? (
                  <Typography
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1,
                      minHeight: 44,
                      fontWeight: 600,
                      color: 'success.dark',
                    }}
                  >
                    <CheckCircleIcon aria-hidden />
                    In {destination.name}
                  </Typography>
                ) : (
                  <AddToListButton movie={movie} list={destination} fullWidth />
                ))
              }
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
