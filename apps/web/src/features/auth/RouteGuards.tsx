import Alert from '@mui/material/Alert';
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router';
import { FullPageSpinner } from '../../shared/ui/FullPageSpinner';
import { useMe } from './api';
import { safeNext } from './safeNext';

/** Protected area: sends guests to /login, remembering where they were going. */
export function RequireAuth() {
  const me = useMe();
  const location = useLocation();

  if (me.isPending) return <FullPageSpinner label="Checking your session" />;
  if (me.isError) return <Alert severity="error">Could not reach the server. Please reload.</Alert>;
  if (!me.data) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Outlet />;
}

/** Login/register: already-authenticated users go straight to their destination. */
export function GuestOnly() {
  const me = useMe();
  const [params] = useSearchParams();

  if (me.isPending) return <FullPageSpinner label="Checking your session" />;
  if (me.data) return <Navigate to={safeNext(params.get('next'))} replace />;
  return <Outlet />;
}
