import DeleteIcon from '@mui/icons-material/DeleteOutlineOutlined';
import GroupIcon from '@mui/icons-material/GroupOutlined';
import PersonAddIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import SearchIcon from '@mui/icons-material/Search';
import Avatar from '@mui/material/Avatar';
import AvatarGroup from '@mui/material/AvatarGroup';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import type { Theme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { useDeleteList } from '../../features/lists/api';
import type { ListDetail } from '../../shared/api/types';
import { avatarColor, initial } from '../../shared/lib/avatar';
import { ActionsMenu, type MenuAction } from '../../shared/ui/ActionsMenu';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';
import { useNotify } from '../../shared/ui/notify/useNotify';

interface Props {
  list: ListDetail;
  movieCount: number | null;
  meId: string | undefined;
  searchLink: string;
  onMembers: () => void;
  onInvite: () => void;
}

export function ListHeader({ list, movieCount, meId, searchLink, onMembers, onInvite }: Props) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteList = useDeleteList();
  const notify = useNotify();
  const navigate = useNavigate();
  const compact = useMediaQuery((t: Theme) => t.breakpoints.down('sm'));
  const isOwner = list.role === 'OWNER';
  const others = list.members.filter((m) => m.userId !== meId);
  const sharing =
    others.length === 0
      ? 'Private list'
      : `Shared with ${others.map((m) => m.displayName).join(', ')}`;
  const membersLabel = `Members (${list.members.length})`;

  const menu: MenuAction[] = [];
  if (compact) menu.push({ label: membersLabel, icon: <GroupIcon />, onClick: onMembers });
  if (compact && isOwner) {
    menu.push({ label: 'Invite people', icon: <PersonAddIcon />, onClick: onInvite });
  }
  if (isOwner) {
    menu.push({
      label: 'Delete list',
      icon: <DeleteIcon />,
      onClick: () => setConfirmDelete(true),
      danger: true,
    });
  }

  return (
    <>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { md: 'flex-start' }, mb: 3 }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="h4"
            component="h1"
            sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}
          >
            {list.name}
          </Typography>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 0.5 }}>
            {others.length > 0 && (
              <AvatarGroup
                max={4}
                aria-hidden
                sx={{ '& .MuiAvatar-root': { width: 32, height: 32, fontSize: '0.9rem' } }}
              >
                {list.members.map((m) => (
                  <Avatar key={m.userId} sx={{ bgcolor: avatarColor(m.displayName) }}>
                    {initial(m.displayName)}
                  </Avatar>
                ))}
              </AvatarGroup>
            )}
            <Typography color="text.secondary">
              {movieCount !== null ? `${movieCount} movie${movieCount === 1 ? '' : 's'} · ` : ''}
              {sharing}
            </Typography>
          </Stack>
        </Box>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, flexShrink: 0 }}>
          <Button
            variant="contained"
            startIcon={<SearchIcon />}
            component={RouterLink}
            to={searchLink}
          >
            Add movies
          </Button>
          {!compact && (
            <Button variant="outlined" startIcon={<GroupIcon />} onClick={onMembers}>
              {membersLabel}
            </Button>
          )}
          {!compact && isOwner && (
            <Button variant="outlined" startIcon={<PersonAddIcon />} onClick={onInvite}>
              Invite
            </Button>
          )}
          <ActionsMenu
            label={`More actions for ${list.name}`}
            buttonText={compact ? 'More' : undefined}
            actions={menu}
          />
        </Stack>
      </Stack>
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
