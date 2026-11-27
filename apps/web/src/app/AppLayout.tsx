import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import AppBar from '@mui/material/AppBar';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link as RouterLink, Outlet, useNavigate } from 'react-router';
import { useLogout, useMe } from '../features/auth/api';
import { ListsNav } from '../features/lists/ListsNav';
import { initial } from '../shared/lib/avatar';
import { TmdbAttribution } from '../shared/ui/TmdbAttribution';

const DRAWER_WIDTH = 300;

export function AppLayout() {
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountAnchor, setAccountAnchor] = useState<HTMLElement | null>(null);

  const nav = (
    <Box component="nav" aria-label="Your lists" sx={{ overflowY: 'auto' }}>
      <ListsNav onNavigate={() => setMobileOpen(false)} />
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Link
        href="#main-content"
        sx={{
          position: 'absolute',
          left: 8,
          top: -100,
          zIndex: (t) => t.zIndex.tooltip,
          bgcolor: 'background.paper',
          p: 1.5,
          '&:focus': { top: 8 },
        }}
      >
        Skip to main content
      </Link>

      <AppBar position="fixed" sx={{ zIndex: (t) => t.zIndex.drawer + 1 }}>
        <Toolbar sx={{ gap: 1 }}>
          <IconButton
            color="inherit"
            edge="start"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
            sx={{ display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography
            component={RouterLink}
            to="/"
            variant="h6"
            sx={{ color: 'inherit', textDecoration: 'none', fontWeight: 700, flexGrow: 1 }}
          >
            🎬 Movie Night
          </Typography>
          {me.data && (
            <>
              <Button
                color="inherit"
                aria-label={`Account menu for ${me.data.displayName}`}
                aria-haspopup="menu"
                aria-controls={accountAnchor ? 'account-menu' : undefined}
                aria-expanded={accountAnchor ? true : undefined}
                onClick={(e) => setAccountAnchor(e.currentTarget)}
                startIcon={
                  <Avatar
                    sx={{
                      width: 32,
                      height: 32,
                      fontSize: '1rem',
                      bgcolor: '#fff',
                      color: 'primary.main',
                      fontWeight: 700,
                    }}
                  >
                    {initial(me.data.displayName)}
                  </Avatar>
                }
              >
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                  {me.data.displayName}
                </Box>
              </Button>
              <Menu
                id="account-menu"
                anchorEl={accountAnchor}
                open={accountAnchor !== null}
                onClose={() => setAccountAnchor(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              >
                <Box sx={{ px: 2, py: 1 }}>
                  <Typography sx={{ fontWeight: 700 }}>{me.data.displayName}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {me.data.email}
                  </Typography>
                </Box>
                <Divider />
                <MenuItem
                  sx={{ minHeight: 48 }}
                  onClick={() => {
                    setAccountAnchor(null);
                    logout.mutate(undefined, { onSettled: () => navigate('/login') });
                  }}
                >
                  <ListItemIcon>
                    <LogoutIcon />
                  </ListItemIcon>
                  Log out
                </MenuItem>
              </Menu>
            </>
          )}
        </Toolbar>
      </AppBar>

      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        sx={{ display: { xs: 'block', md: 'none' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
      >
        {nav}
      </Drawer>
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: 'none', md: 'block' },
          width: DRAWER_WIDTH,
          flexShrink: 0,
          '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' },
        }}
      >
        <Toolbar />
        {nav}
      </Drawer>

      <Box sx={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Toolbar />
        <Box
          component="main"
          id="main-content"
          tabIndex={-1}
          sx={{ flex: 1, p: { xs: 2, md: 4 }, outline: 'none' }}
        >
          <Outlet />
        </Box>
        <TmdbAttribution />
      </Box>
    </Box>
  );
}
