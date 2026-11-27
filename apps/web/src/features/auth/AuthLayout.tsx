import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { TmdbAttribution } from '../../shared/ui/TmdbAttribution';

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Container component="main" maxWidth="sm" sx={{ flex: 1, py: { xs: 4, md: 8 } }}>
        <Typography variant="h4" component="p" color="primary" sx={{ fontWeight: 700, mb: 1 }}>
          🎬 Movie Night
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 4 }}>
          One place for every movie you want to watch, alone or together.
        </Typography>
        <Paper variant="outlined" sx={{ p: { xs: 3, md: 4 } }}>
          <Typography variant="h5" component="h1" sx={{ mb: 3, fontWeight: 600 }}>
            {title}
          </Typography>
          {children}
        </Paper>
      </Container>
      <TmdbAttribution />
    </Box>
  );
}
