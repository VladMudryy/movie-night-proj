import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { GuestOnly, RequireAuth } from '../features/auth/RouteGuards';
import { InvitePage } from '../features/invitations/InvitePage';
import { HomeRedirect } from '../features/lists/HomeRedirect';
import { ListPage } from '../features/lists/ListPage';
import { SearchPage } from '../features/movies/SearchPage';
import { NotifyProvider } from '../shared/ui/NotifyProvider';
import { AppLayout } from './AppLayout';
import { queryClient } from './queryClient';
import { theme } from './theme';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <NotifyProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<GuestOnly />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
              </Route>
              <Route element={<RequireAuth />}>
                <Route element={<AppLayout />}>
                  <Route index element={<HomeRedirect />} />
                  <Route path="/lists/:listId" element={<ListPage />} />
                  <Route path="/search" element={<SearchPage />} />
                  <Route path="/invite/:token" element={<InvitePage />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </NotifyProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
