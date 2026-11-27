import GroupIcon from '@mui/icons-material/Group';
import ListIcon from '@mui/icons-material/FormatListBulleted';
import Alert from '@mui/material/Alert';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import Skeleton from '@mui/material/Skeleton';
import { NavLink, useParams } from 'react-router';
import type { ListSummary } from '../../shared/api/types';
import { useLists } from './api';

function Section({
  title,
  lists,
  onNavigate,
}: {
  title: string;
  lists: ListSummary[];
  onNavigate?: () => void;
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
            secondary={list.memberCount > 1 ? `${list.memberCount} members` : undefined}
          />
        </ListItemButton>
      ))}
    </List>
  );
}

/** Sidebar navigation. A list is "shared" as soon as it has more than one member. */
export function ListsNav({ onNavigate }: { onNavigate?: () => void }) {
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
