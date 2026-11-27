import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#1a237e' },
    secondary: { main: '#00695c' },
    error: { main: '#b71c1c' },
    background: { default: '#f7f7fa', paper: '#ffffff' },
    text: { primary: '#121212', secondary: '#424242' },
  },
  typography: {
    fontFamily:
      'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"',
    h4: { fontWeight: 700, letterSpacing: '-0.01em' },
    h5: { fontWeight: 700 },
    h6: { fontWeight: 700 },
    fontSize: 16,
    htmlFontSize: 16,
    body1: { fontSize: '1.125rem', lineHeight: 1.6 },
    body2: { fontSize: '1rem', lineHeight: 1.55 },
    button: { fontSize: '1rem', textTransform: 'none', fontWeight: 600 },
  },
  shape: { borderRadius: 10 },
  components: {
    MuiAppBar: { defaultProps: { elevation: 0 } },
    MuiCard: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiListSubheader: {
      styleOverrides: {
        root: {
          fontSize: '0.8rem',
          fontWeight: 700,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          lineHeight: '40px',
          color: '#424242',
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderLeft: '4px solid transparent',
          '&.Mui-selected': {
            borderLeftColor: '#1a237e',
            backgroundColor: '#e8eaf6',
            '& .MuiListItemText-primary': { fontWeight: 700 },
          },
          '&.Mui-selected:hover': { backgroundColor: '#dfe2f3' },
        },
      },
    },
    MuiButtonBase: { defaultProps: { disableRipple: false } },
    MuiButton: { styleOverrides: { root: { minHeight: 44, paddingInline: 18 } } },
    MuiIconButton: { styleOverrides: { root: { minWidth: 44, minHeight: 44 } } },
    MuiCssBaseline: {
      styleOverrides: {
        '*:focus-visible': { outline: '3px solid #ff8f00', outlineOffset: 2 },
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            animationDuration: '0.01ms !important',
            transitionDuration: '0.01ms !important',
          },
        },
      },
    },
  },
});
