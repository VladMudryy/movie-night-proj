import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useState, type FormEvent } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../shared/api/http';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { useRegister } from './api';
import { AuthLayout } from './AuthLayout';
import { safeNext } from './safeNext';

type Field = 'displayName' | 'email' | 'password';

/** Maps the API's validation details ([{ path, message }]) to per-field messages. */
function fieldErrors(error: unknown): Partial<Record<Field, string>> {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return {};
  const out: Partial<Record<Field, string>> = {};
  for (const d of error.details as { path: string; message: string }[]) {
    if (d.path === 'displayName' || d.path === 'email' || d.path === 'password') {
      out[d.path] ??= d.message;
    }
  }
  return out;
}

export function RegisterPage() {
  useDocumentTitle('Create account');
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const navigate = useNavigate();
  const register = useRegister();
  const [form, setForm] = useState({ displayName: '', email: '', password: '' });
  const errors = fieldErrors(register.error);

  const update = (field: Field) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    register.mutate(form, { onSuccess: () => navigate(next, { replace: true }) });
  };

  return (
    <AuthLayout title="Create your account">
      <Stack component="form" spacing={3} onSubmit={onSubmit} noValidate>
        {register.isError && <Alert severity="error">{register.error.message}</Alert>}
        <TextField
          label="Your name"
          helperText={errors.displayName ?? 'Shown to people you share lists with'}
          error={!!errors.displayName}
          autoComplete="nickname"
          value={form.displayName}
          onChange={update('displayName')}
          required
          fullWidth
          slotProps={{ htmlInput: { maxLength: 50 } }}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          helperText={errors.email}
          error={!!errors.email}
          value={form.email}
          onChange={update('email')}
          required
          fullWidth
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          helperText={errors.password ?? 'At least 8 characters'}
          error={!!errors.password}
          value={form.password}
          onChange={update('password')}
          required
          fullWidth
          slotProps={{ htmlInput: { maxLength: 128 } }}
        />
        <Button type="submit" variant="contained" size="large" loading={register.isPending}>
          Create account
        </Button>
        <Typography>
          Already have an account?{' '}
          <Link component={RouterLink} to={`/login?next=${encodeURIComponent(next)}`}>
            Log in
          </Link>
        </Typography>
      </Stack>
    </AuthLayout>
  );
}
