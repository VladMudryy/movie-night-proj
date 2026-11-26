import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';

/** Required by the TMDB API terms of use. */
export function TmdbAttribution() {
  return (
    <Box component="footer" sx={{ py: 3, px: 2, textAlign: 'center', color: 'text.secondary' }}>
      <Typography variant="body2">
        Movie data and images from{' '}
        <Link href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">
          The Movie Database (TMDB)
        </Link>
        . This product uses the TMDB API but is not endorsed or certified by TMDB.
      </Typography>
    </Box>
  );
}
