import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';
import { useParams } from 'react-router';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { FullPageSpinner } from '../../shared/ui/FullPageSpinner';
import { useLists } from './api';

// Slice 1 placeholder: the movie grid, filters and actions arrive in slice 2/3.
export function ListPage() {
  const { listId } = useParams();
  const lists = useLists();
  const list = lists.data?.find((l) => l.id === listId);
  useDocumentTitle(list?.name);

  if (lists.isPending) return <FullPageSpinner />;
  if (!list)
    return <Alert severity="warning">This list doesn't exist or you don't have access.</Alert>;

  return (
    <>
      <Typography variant="h4" component="h1" gutterBottom>
        {list.name}
      </Typography>
      <Typography color="text.secondary">No movies yet.</Typography>
    </>
  );
}
