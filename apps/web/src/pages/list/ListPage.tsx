import CasinoIcon from '@mui/icons-material/CasinoOutlined';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import SearchIcon from '@mui/icons-material/Search';
import FilterListOffIcon from '@mui/icons-material/FilterListOff';
import MovieFilterIcon from '@mui/icons-material/MovieFilterOutlined';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link as RouterLink, useParams, useSearchParams } from 'react-router';
import { useMe } from '../../features/auth/api';
import { ApiError } from '../../shared/api/http';
import type { ListDetail, ListEntry } from '../../shared/api/types';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';
import { EmptyState } from '../../shared/ui/EmptyState';
import { useNotify } from '../../shared/ui/notify/useNotify';
import { InviteDialog } from '../../features/invitations/InviteDialog';
import { MovieDetailsDialog } from '../../features/movies/MovieDetailsDialog';
import { AddToAnotherListDialog } from '../../features/lists/AddToAnotherListDialog';
import { useList, useListEntries, useRemoveMovie } from '../../features/lists/api';
import { ListFiltersBar } from '../../features/lists/ListFiltersBar';
import { MembersDialog } from '../../features/lists/MembersDialog';
import { WatchedToggle } from '../../features/lists/WatchedToggle';
import { MovieGrid } from '../../features/movies/MovieCard';
import { addedByText, watchedText } from './entryText';
import { ListEntryCard } from './ListEntryCard';
import { ListHeader } from './ListHeader';
import {
  applyFilters,
  DEFAULT_FILTERS,
  filterOptions,
  parseFilters,
  pickRandom,
  writeFilters,
  type ListFilters,
} from '../../features/lists/listFilters';

export function ListPage() {
  const { listId = '' } = useParams();
  const list = useList(listId);
  useDocumentTitle(list.data?.name);

  if (list.isPending) return <Skeleton variant="text" width={320} height={56} />;
  if (list.isError) {
    const missing = list.error instanceof ApiError && list.error.status === 404;
    return (
      <Alert severity={missing ? 'warning' : 'error'}>
        {missing
          ? 'This list does not exist or you no longer have access to it. '
          : `${list.error.message} `}
        <Link component={RouterLink} to="/">
          Go to your lists
        </Link>
      </Alert>
    );
  }
  return <ListView key={list.data.id} list={list.data} />;
}

function ListView({ list }: { list: ListDetail }) {
  const entries = useListEntries(list.id);
  const me = useMe();
  const notify = useNotify();
  const removeMovie = useRemoveMovie(list.id);
  const [toRemove, setToRemove] = useState<ListEntry | null>(null);
  const [recommend, setRecommend] = useState<ListEntry | null>(null);
  const [panel, setPanel] = useState<'members' | 'invite' | null>(null);
  const [dialog, setDialog] = useState<{ movieId: string; pick: boolean } | null>(null);

  const [params, setParams] = useSearchParams();
  const filters = parseFilters(params);
  const setFilters = (next: ListFilters) =>
    setParams((prev) => writeFilters(prev, next), { replace: true });
  const all = entries.data ?? [];
  const visible = applyFilters(all, filters);
  const dialogEntry = dialog ? all.find((e) => e.movie.id === dialog.movieId) : undefined;

  const pick = () => {
    const chosen = pickRandom(visible, dialog?.movieId ?? null);
    if (chosen) setDialog({ movieId: chosen.movie.id, pick: true });
  };
  const canPickAgain = visible.some((e) => e.movie.id !== dialog?.movieId);

  const meId = me.data?.id;
  const others = list.members.filter((m) => m.userId !== meId);
  const searchLink = `/search?list=${list.id}`;

  return (
    <>
      <ListHeader
        list={list}
        movieCount={entries.data ? entries.data.length : null}
        meId={meId}
        searchLink={searchLink}
        onMembers={() => setPanel('members')}
        onInvite={() => setPanel('invite')}
      />

      {entries.isPending && (
        <MovieGrid label="Loading movies">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} variant="rounded" height={460} />
          ))}
        </MovieGrid>
      )}
      {entries.isError && (
        <Alert severity="error" action={<Button onClick={() => entries.refetch()}>Retry</Button>}>
          Could not load the movies in this list.
        </Alert>
      )}
      {entries.isSuccess && entries.data.length === 0 && (
        <EmptyState
          icon={<MovieFilterIcon />}
          title="No movies here yet"
          description={
            others.length > 0
              ? 'Search for something you’d like to watch together. Everyone in this list can add movies.'
              : 'Search for something you’d like to watch and add it to this list.'
          }
          action={
            <Button
              variant="contained"
              size="large"
              startIcon={<SearchIcon />}
              component={RouterLink}
              to={searchLink}
            >
              Search movies
            </Button>
          }
        />
      )}
      {entries.isSuccess && entries.data.length > 0 && (
        <ListFiltersBar
          filters={filters}
          options={filterOptions(all)}
          visibleCount={visible.length}
          totalCount={all.length}
          onChange={setFilters}
          onPick={pick}
        />
      )}
      {entries.isSuccess && entries.data.length > 0 && visible.length === 0 && (
        <EmptyState
          icon={<FilterListOffIcon />}
          title="No movies match these filters"
          description="Try another genre or year range, or clear the filters to see the whole list."
          action={
            <Button
              variant="contained"
              onClick={() => setFilters({ ...DEFAULT_FILTERS, sort: filters.sort })}
            >
              Clear filters
            </Button>
          }
        />
      )}
      {visible.length > 0 && (
        <MovieGrid label={`Movies in ${list.name}`}>
          {visible.map((entry) => (
            <ListEntryCard
              key={entry.movie.id}
              listId={list.id}
              entry={entry}
              meId={meId}
              onOpenDetails={() => setDialog({ movieId: entry.movie.id, pick: false })}
              onAddToAnotherList={() => setRecommend(entry)}
              onRemove={() => setToRemove(entry)}
            />
          ))}
        </MovieGrid>
      )}

      <MembersDialog
        open={panel === 'members'}
        list={list}
        meId={meId}
        onClose={() => setPanel(null)}
      />
      {list.role === 'OWNER' && (
        <InviteDialog open={panel === 'invite'} list={list} onClose={() => setPanel(null)} />
      )}
      {recommend && (
        <AddToAnotherListDialog
          key={recommend.movie.id}
          movie={recommend.movie}
          currentListId={list.id}
          onClose={() => setRecommend(null)}
        />
      )}

      <MovieDetailsDialog
        movie={dialogEntry?.movie ?? null}
        eyebrow={dialog?.pick ? 'Tonight’s pick' : undefined}
        onClose={() => setDialog(null)}
        actions={
          dialogEntry && (
            <>
              {dialog?.pick && (
                <Button startIcon={<CasinoIcon />} disabled={!canPickAgain} onClick={pick}>
                  Pick again
                </Button>
              )}
              <Button startIcon={<PlaylistAddIcon />} onClick={() => setRecommend(dialogEntry)}>
                Add to another list
              </Button>
              <WatchedToggle listId={list.id} entry={dialogEntry} />
            </>
          )
        }
      >
        {dialogEntry && (
          <Typography color="text.secondary">
            Added by {addedByText(dialogEntry, meId)} to {list.name}
            {dialogEntry.watched ? ` · ${watchedText(dialogEntry, meId)}` : ''}
          </Typography>
        )}
      </MovieDetailsDialog>

      <ConfirmDialog
        open={toRemove !== null}
        title="Remove movie?"
        description={`Remove “${toRemove?.movie.title}” from ${list.name}? Its watched status here will be lost.`}
        confirmLabel="Remove"
        loading={removeMovie.isPending}
        onClose={() => setToRemove(null)}
        onConfirm={() => {
          if (!toRemove) return;
          removeMovie.mutate(toRemove.movie.id, {
            onSuccess: () => notify(`Removed “${toRemove.movie.title}”`),
            onError: (err) => notify(err.message, 'error'),
            onSettled: () => setToRemove(null),
          });
        }}
      />
    </>
  );
}
