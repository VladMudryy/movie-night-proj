import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';
import { Navigate } from 'react-router';
import { FullPageSpinner } from '../../shared/ui/FullPageSpinner';
import { useLists } from './api';

/** "/" opens the user's first list (every account starts with "My watchlist"). */
export function HomeRedirect() {
  const lists = useLists();
  if (lists.isPending) return <FullPageSpinner label="Loading your lists" />;
  if (lists.isError) return <Alert severity="error">Could not load your lists.</Alert>;

  const first = lists.data[0];
  if (first) return <Navigate to={`/lists/${first.id}`} replace />;
  return (
    <>
      <Typography variant="h4" component="h1" gutterBottom>
        No lists yet
      </Typography>
      <Typography>Create a list to start collecting movies.</Typography>
    </>
  );
}
