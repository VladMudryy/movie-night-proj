import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../shared/api/http';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { REGISTER_TOKEN_KEY, useRegister, useRegisterToken } from '../../features/auth/api';
import { visuallyHidden } from '../../shared/lib/visuallyHidden';
import { AuthLayout } from './AuthLayout';
import { safeNext } from '../../features/auth/safeNext';

type Field = 'displayName' | 'email' | 'password';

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
  const [website, setWebsite] = useState('');
  const formToken = useRegisterToken();
  const queryClient = useQueryClient();
  const errors = fieldErrors(register.error);

  const update = (field: Field) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    register.mutate(
      { ...form, website, formToken: formToken.data },
      {
        onSuccess: () => navigate(next, { replace: true }),
        onError: (err) => {
          if (err instanceof ApiError && err.code === 'REGISTRATION_REJECTED') {
            void queryClient.invalidateQueries({ queryKey: REGISTER_TOKEN_KEY });
          }
        },
      },
    );
  };

  return (
    <AuthLayout title="Create your account">
      <Stack component="form" spacing={3} onSubmit={onSubmit} noValidate>
        {register.isError && <Alert severity="error">{register.error.message}</Alert>}
        {formToken.isError && (
          <Alert severity="error">
            Registration is unavailable right now. Check your connection and reload the page.
          </Alert>
        )}
        <Box aria-hidden sx={visuallyHidden}>
          <label htmlFor="register-website">Leave this field empty</label>
          <input
            id="register-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </Box>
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
        <Button
          type="submit"
          variant="contained"
          size="large"
          loading={register.isPending}
          disabled={!formToken.data}
        >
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
