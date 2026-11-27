import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { GuestOnly, RequireAuth } from './RouteGuards';
import { InvitePage } from '../pages/invite/InvitePage';
import { HomeRedirect } from '../pages/home/HomeRedirect';
import { ListPage } from '../pages/list/ListPage';
import { SearchPage } from '../pages/search/SearchPage';
import { NotifyProvider } from '../shared/ui/notify/NotifyProvider';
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
