import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useState, type FormEvent } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { useLogin } from '../../features/auth/api';
import { AuthLayout } from './AuthLayout';
import { safeNext } from '../../features/auth/safeNext';

export function LoginPage() {
  useDocumentTitle('Log in');
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const navigate = useNavigate();
  const login = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate({ email, password }, { onSuccess: () => navigate(next, { replace: true }) });
  };

  return (
    <AuthLayout title="Log in">
      <Stack component="form" spacing={3} onSubmit={onSubmit} noValidate>
        {login.isError && <Alert severity="error">{login.error.message}</Alert>}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          fullWidth
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          fullWidth
        />
        <Button type="submit" variant="contained" size="large" loading={login.isPending}>
          Log in
        </Button>
        <Typography>
          New here?{' '}
          <Link component={RouterLink} to={`/register?next=${encodeURIComponent(next)}`}>
            Create an account
          </Link>
        </Typography>
      </Stack>
    </AuthLayout>
  );
}
