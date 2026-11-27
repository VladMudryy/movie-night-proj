import MovieIcon from '@mui/icons-material/Movie';
import StarIcon from '@mui/icons-material/Star';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ElementType, ReactNode } from 'react';
import type { MovieSummary } from '../api/types';

const POSTER_BASE = 'https://image.tmdb.org/t/p/w342';
const numberFormat = new Intl.NumberFormat('en', { notation: 'compact' });

export function Rating({ movie }: { movie: Pick<MovieSummary, 'voteAverage' | 'voteCount'> }) {
  if (movie.voteAverage === null) {
    return <Typography color="text.secondary">Not rated yet</Typography>;
  }
  return (
    <Stack
      direction="row"
      spacing={0.5}
      sx={{ alignItems: 'center' }}
      aria-label={`Rated ${movie.voteAverage} out of 10 from ${movie.voteCount.toLocaleString('en')} votes`}
    >
      <StarIcon sx={{ color: '#b26a00' }} fontSize="small" aria-hidden />
      <Typography component="span" sx={{ fontWeight: 700 }} aria-hidden>
        {movie.voteAverage.toFixed(1)}
      </Typography>
      <Typography component="span" color="text.secondary" aria-hidden>
        ({numberFormat.format(movie.voteCount)} votes)
      </Typography>
    </Stack>
  );
}

interface Props {
  movie: MovieSummary;
  /** Heading level for the title, so cards fit the page outline (h2 on list/search pages). */
  headingComponent?: ElementType;
  /** Extra details below the metadata (e.g. "Added by …"). */
  meta?: ReactNode;
  actions?: ReactNode;
  /** Makes the title a button that opens the details dialog. */
  onOpenDetails?: () => void;
}

export function MovieCard({ movie, headingComponent = 'h2', meta, actions, onOpenDetails }: Props) {
  const title = (
    <>
      {movie.title}
      {movie.releaseYear && (
        <Typography component="span" color="text.secondary" sx={{ fontWeight: 400 }}>
          {' '}
          ({movie.releaseYear})
        </Typography>
      )}
    </>
  );
  return (
    <Card
      component="article"
      variant="outlined"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}
    >
      <Box
        sx={{ aspectRatio: '2 / 3', bgcolor: 'grey.200', display: 'grid', placeItems: 'center' }}
      >
        {movie.posterPath ? (
          // Decorative: the title is right below as a heading.
          <Box
            component="img"
            src={`${POSTER_BASE}${movie.posterPath}`}
            alt=""
            loading="lazy"
            sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <MovieIcon sx={{ fontSize: 64, color: 'grey.500' }} aria-hidden />
        )}
      </Box>
      <CardContent sx={{ flex: 1 }}>
        <Typography
          variant="h6"
          component={headingComponent}
          sx={{ lineHeight: 1.3, mb: 0.5, fontWeight: 700 }}
        >
          {onOpenDetails ? (
            // A real <button> inside the heading: keyboard and screen readers get "Title, button".
            <Link
              component="button"
              color="inherit"
              underline="always"
              onClick={onOpenDetails}
              aria-haspopup="dialog"
              sx={{ font: 'inherit', textAlign: 'left', textUnderlineOffset: '0.2em' }}
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </Typography>
        <Rating movie={movie} />
        {movie.genres.length > 0 && (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: 1.5 }}>
            {movie.genres.slice(0, 3).map((g) => (
              <Chip key={g} label={g} size="small" variant="outlined" />
            ))}
          </Stack>
        )}
        {meta && <Box sx={{ mt: 1.5 }}>{meta}</Box>}
      </CardContent>
      {actions && (
        <CardActions sx={{ px: 2, pb: 2, flexWrap: 'wrap', gap: 1 }}>{actions}</CardActions>
      )}
    </Card>
  );
}

/** Responsive card grid: large cards on laptops, reflows down to one column. */
export function MovieGrid({ children, label }: { children: ReactNode; label: string }) {
  return (
    <Box
      component="section"
      aria-label={label}
      sx={{
        display: 'grid',
        gap: 3,
        gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 230px), 1fr))',
      }}
    >
      {children}
    </Box>
  );
}
