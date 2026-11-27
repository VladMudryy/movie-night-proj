import CasinoIcon from '@mui/icons-material/CasinoOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlineOutlined';
import GroupIcon from '@mui/icons-material/GroupOutlined';
import PersonAddIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import SearchIcon from '@mui/icons-material/Search';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import { useMe } from '../auth/api';
import { ApiError } from '../../shared/api/http';
import type { ListDetail, ListEntry } from '../../shared/api/types';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';
import { MovieCard, MovieGrid } from '../../shared/ui/MovieCard';
import { useNotify } from '../../shared/ui/useNotify';
import { InviteDialog } from '../invitations/InviteDialog';
import { MovieDetailsDialog } from '../movies/MovieDetailsDialog';
import { AddToAnotherListDialog } from './AddToAnotherListDialog';
import { useDeleteList, useList, useListEntries, useRemoveMovie } from './api';
import { ListFiltersBar } from './ListFiltersBar';
import { MembersDialog } from './MembersDialog';
import {
  applyFilters,
  DEFAULT_FILTERS,
  filterOptions,
  parseFilters,
  pickRandom,
  writeFilters,
  type ListFilters,
} from './listFilters';
import { WatchedToggle } from './WatchedToggle';

const shortDate = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' });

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
  const navigate = useNavigate();
  const deleteList = useDeleteList();
  const removeMovie = useRemoveMovie(list.id);
  const [confirmDelete, setConfirmDelete] = useState(false);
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

  const addedBy = (entry: ListEntry) =>
    entry.addedBy?.id === me.data?.id ? 'you' : (entry.addedBy?.displayName ?? 'a former member');
  const watchedLine = (entry: ListEntry) => {
    if (!entry.watched) return null;
    const who = entry.watchedBy
      ? entry.watchedBy.id === me.data?.id
        ? 'you'
        : entry.watchedBy.displayName
      : null;
    const when = entry.watchedAt ? shortDate.format(new Date(entry.watchedAt)) : null;
    return ['Watched', who && `by ${who}`, when && `on ${when}`].filter(Boolean).join(' ');
  };

  const others = list.members.filter((m) => m.userId !== me.data?.id);
  const sharing =
    others.length === 0
      ? 'Private list'
      : `Shared with ${others.map((m) => m.displayName).join(', ')}`;
  const searchLink = `/search?list=${list.id}`;

  return (
    <>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-start' }, mb: 3 }}
      >
        <Box>
          <Typography variant="h4" component="h1">
            {list.name}
          </Typography>
          <Typography color="text.secondary">
            {entries.data ? `${entries.data.length} movies · ` : ''}
            {sharing}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
          <Button
            variant="contained"
            startIcon={<SearchIcon />}
            component={RouterLink}
            to={searchLink}
          >
            Add movies
          </Button>
          <Button variant="outlined" startIcon={<GroupIcon />} onClick={() => setPanel('members')}>
            Members ({list.members.length})
          </Button>
          {list.role === 'OWNER' && (
            <Button
              variant="outlined"
              startIcon={<PersonAddIcon />}
              onClick={() => setPanel('invite')}
            >
              Invite
            </Button>
          )}
          {list.role === 'OWNER' && (
            <Button
              variant="outlined"
              color="error"
              startIcon={<DeleteIcon />}
              onClick={() => setConfirmDelete(true)}
            >
              Delete list
            </Button>
          )}
        </Stack>
      </Stack>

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
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6" component="h2" gutterBottom>
            No movies here yet
          </Typography>
          <Typography sx={{ mb: 2 }}>Search for something you’d like to watch.</Typography>
          <Button variant="contained" component={RouterLink} to={searchLink}>
            Search movies
          </Button>
        </Paper>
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
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6" component="h2" gutterBottom>
            No movies match these filters
          </Typography>
          <Button
            variant="contained"
            onClick={() => setFilters({ ...DEFAULT_FILTERS, sort: filters.sort })}
          >
            Clear filters
          </Button>
        </Paper>
      )}
      {visible.length > 0 && (
        <MovieGrid label={`Movies in ${list.name}`}>
          {visible.map((entry) => (
            <MovieCard
              key={entry.movie.id}
              movie={entry.movie}
              onOpenDetails={() => setDialog({ movieId: entry.movie.id, pick: false })}
              meta={
                <Stack spacing={0.5}>
                  <Typography variant="body2" color="text.secondary">
                    Added by {addedBy(entry)}
                  </Typography>
                  {entry.watched && (
                    <Typography variant="body2" sx={{ color: 'success.dark', fontWeight: 600 }}>
                      {watchedLine(entry)}
                    </Typography>
                  )}
                </Stack>
              }
              actions={
                <>
                  <WatchedToggle listId={list.id} entry={entry} />
                  <Button
                    startIcon={<PlaylistAddIcon />}
                    aria-label={`Add ${entry.movie.title} to another list`}
                    aria-haspopup="dialog"
                    onClick={() => setRecommend(entry)}
                  >
                    Add to another list
                  </Button>
                  <Button
                    color="error"
                    startIcon={<DeleteIcon />}
                    aria-label={`Remove ${entry.movie.title} from ${list.name}`}
                    onClick={() => setToRemove(entry)}
                  >
                    Remove
                  </Button>
                </>
              }
            />
          ))}
        </MovieGrid>
      )}

      <MembersDialog
        open={panel === 'members'}
        list={list}
        meId={me.data?.id}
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
              <WatchedToggle listId={list.id} entry={dialogEntry} />
            </>
          )
        }
      >
        {dialogEntry && (
          <Typography color="text.secondary">
            Added by {addedBy(dialogEntry)} to {list.name}
            {dialogEntry.watched ? ` · ${watchedLine(dialogEntry)}` : ''}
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
      <ConfirmDialog
        open={confirmDelete}
        title={`Delete “${list.name}”?`}
        description={
          others.length > 0
            ? `This deletes the list for everyone (${others.length} other member${others.length === 1 ? '' : 's'}). This cannot be undone.`
            : 'This deletes the list and its movies. This cannot be undone.'
        }
        confirmLabel="Delete list"
        loading={deleteList.isPending}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          deleteList.mutate(list.id, {
            onSuccess: () => {
              notify(`Deleted “${list.name}”`);
              navigate('/', { replace: true });
            },
            onError: (err) => {
              setConfirmDelete(false);
              notify(err.message, 'error');
            },
          })
        }
      />
    </>
  );
}
