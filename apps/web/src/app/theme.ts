import { createTheme } from '@mui/material/styles';

// Accessibility-first theme: the brief's user has poor eyesight and prefers a laptop.
// Larger base type, AA+ contrast colours, generous targets and a strong focus ring.
export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#1a237e' }, // indigo 900 — 14:1 on white
    secondary: { main: '#00695c' }, // teal 800 — 6.4:1 on white
    error: { main: '#b71c1c' },
    background: { default: '#f7f7fa', paper: '#ffffff' },
    text: { primary: '#121212', secondary: '#424242' },
  },
  typography: {
    fontSize: 16,
    htmlFontSize: 16,
    body1: { fontSize: '1.125rem', lineHeight: 1.6 },
    body2: { fontSize: '1rem', lineHeight: 1.55 },
    button: { fontSize: '1rem', textTransform: 'none', fontWeight: 600 },
  },
  shape: { borderRadius: 10 },
  components: {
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
