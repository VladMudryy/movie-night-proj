import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../shared/api/http';
import { TmdbAttribution } from '../shared/ui/TmdbAttribution';

interface Health {
  status: string;
  db: string;
}

// Walking-skeleton page: proves SPA → API → DB wiring end to end.
export function HomePage() {
  const health = useQuery({ queryKey: ['health'], queryFn: () => apiFetch<Health>('/health') });

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Container component="main" maxWidth="md" sx={{ flex: 1, py: 6 }}>
        <Typography variant="h3" component="h1" gutterBottom>
          Movie Night
        </Typography>
        <Typography sx={{ mb: 3 }}>Shared movie watchlists for you and your people.</Typography>
        {health.isPending && <CircularProgress aria-label="Checking API status" />}
        {health.isError && <Alert severity="error">API unavailable: {health.error.message}</Alert>}
        {health.isSuccess && (
          <Alert severity="success">
            API status: {health.data.status}, database: {health.data.db}
          </Alert>
        )}
      </Container>
      <TmdbAttribution />
    </Box>
  );
}
