import AddIcon from '@mui/icons-material/Add';
import GroupIcon from '@mui/icons-material/Group';
import SearchIcon from '@mui/icons-material/Search';
import ListIcon from '@mui/icons-material/FormatListBulleted';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import Skeleton from '@mui/material/Skeleton';
import { useState } from 'react';
import { NavLink, useMatch, useParams } from 'react-router';
import type { ListSummary } from '../../shared/api/types';
import { useLists } from './api';
import { CreateListDialog } from './CreateListDialog';

function Section({
  title,
  lists,
  onNavigate,
}: {
  title: string;
  lists: ListSummary[];
  onNavigate?: (() => void) | undefined;
}) {
  const { listId } = useParams();
  if (lists.length === 0) return null;
  const headingId = `nav-${title.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <List
      aria-labelledby={headingId}
      subheader={<ListSubheader id={headingId}>{title}</ListSubheader>}
    >
      {lists.map((list) => (
        <ListItemButton
          key={list.id}
          component={NavLink}
          to={`/lists/${list.id}`}
          selected={list.id === listId}
          onClick={onNavigate}
          sx={{ minHeight: 48 }}
        >
          <ListItemIcon sx={{ minWidth: 40 }}>
            {list.memberCount > 1 ? <GroupIcon /> : <ListIcon />}
          </ListItemIcon>
          <ListItemText
            primary={list.name}
            secondary={
              `${list.movieCount} movie${list.movieCount === 1 ? '' : 's'}` +
              (list.memberCount > 1 ? ` · ${list.memberCount} members` : '')
            }
          />
        </ListItemButton>
      ))}
    </List>
  );
}

/** Sidebar navigation. A list is "shared" as soon as it has more than one member. */
export function ListsNav({ onNavigate }: { onNavigate?: () => void }) {
  const [creating, setCreating] = useState(false);
  const onSearch = useMatch('/search') !== null;

  return (
    <>
      <List>
        <ListItemButton
          component={NavLink}
          to="/search"
          selected={onSearch}
          onClick={onNavigate}
          sx={{ minHeight: 48 }}
        >
          <ListItemIcon sx={{ minWidth: 40 }}>
            <SearchIcon />
          </ListItemIcon>
          <ListItemText primary="Search movies" />
        </ListItemButton>
      </List>
      <Divider />
      <ListSections onNavigate={onNavigate} />
      <Box sx={{ p: 2 }}>
        <Button
          variant="outlined"
          startIcon={<AddIcon />}
          fullWidth
          onClick={() => setCreating(true)}
        >
          New list
        </Button>
      </Box>
      <CreateListDialog
        open={creating}
        onClose={() => {
          setCreating(false);
          onNavigate?.();
        }}
      />
    </>
  );
}

function ListSections({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  const lists = useLists();

  if (lists.isPending) {
    return (
      <List aria-busy="true" aria-label="Loading lists">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={48} sx={{ mx: 2 }} />
        ))}
      </List>
    );
  }
  if (lists.isError) {
    return (
      <Alert severity="error" sx={{ m: 2 }}>
        Could not load your lists.
      </Alert>
    );
  }

  const personal = lists.data.filter((l) => l.memberCount <= 1);
  const shared = lists.data.filter((l) => l.memberCount > 1);
  return (
    <>
      <Section title="My lists" lists={personal} onNavigate={onNavigate} />
      <Section title="Shared lists" lists={shared} onNavigate={onNavigate} />
    </>
  );
}
