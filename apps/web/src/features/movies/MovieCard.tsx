import CheckIcon from '@mui/icons-material/Check';
import MovieIcon from '@mui/icons-material/Movie';
import StarIcon from '@mui/icons-material/Star';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ElementType, ReactNode } from 'react';
import type { MovieSummary } from '../../shared/api/types';
import { visuallyHidden } from '../../shared/lib/visuallyHidden';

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

const badge = {
  position: 'absolute',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 0.5,
  px: 1,
  py: 0.25,
  borderRadius: 1.5,
  fontWeight: 700,
  fontSize: '0.95rem',
  lineHeight: 1.6,
  color: '#fff',
} as const;

function RatingBadge({ movie }: { movie: MovieSummary }) {
  const rated = movie.voteAverage !== null;
  return (
    <Box sx={{ ...badge, top: 8, left: 8, bgcolor: 'rgba(0, 0, 0, 0.8)' }}>
      {rated ? (
        <>
          <StarIcon sx={{ fontSize: 18, color: '#ffc107' }} aria-hidden />
          <span aria-hidden>
            {movie.voteAverage!.toFixed(1)}
            <Box component="span" sx={{ fontWeight: 400, opacity: 0.85 }}>
              {' '}
              · {numberFormat.format(movie.voteCount)}
            </Box>
          </span>
          <Box component="span" sx={visuallyHidden}>
            Rated {movie.voteAverage} out of 10 from {movie.voteCount.toLocaleString('en')} votes
          </Box>
        </>
      ) : (
        'Not rated'
      )}
    </Box>
  );
}

interface Props {
  movie: MovieSummary;
  headingComponent?: ElementType;
  meta?: ReactNode;
  actions?: ReactNode;
  onOpenDetails?: () => void;
  watched?: boolean;
}

export function MovieCard({
  movie,
  headingComponent = 'h2',
  meta,
  actions,
  onOpenDetails,
  watched = false,
}: Props) {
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
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        transition: 'border-color 120ms, box-shadow 120ms',
        '&:has(.details-trigger:hover)': { borderColor: 'primary.main', boxShadow: 3 },
      }}
    >
      <Box sx={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Box
          sx={{
            position: 'relative',
            aspectRatio: '2 / 3',
            bgcolor: 'grey.200',
            display: 'grid',
            placeItems: 'center',
            overflow: 'hidden',
          }}
        >
          {movie.posterPath ? (
            <Box
              component="img"
              src={`${POSTER_BASE}${movie.posterPath}`}
              alt=""
              loading="lazy"
              sx={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: watched ? 'grayscale(35%) brightness(0.7)' : 'none',
              }}
            />
          ) : (
            <MovieIcon sx={{ fontSize: 64, color: 'grey.500' }} aria-hidden />
          )}
          <RatingBadge movie={movie} />
          {watched && (
            <Box sx={{ ...badge, top: 8, right: 8, bgcolor: '#1b5e20' }}>
              <CheckIcon sx={{ fontSize: 18 }} aria-hidden />
              Watched
            </Box>
          )}
        </Box>

        <Box sx={{ p: 2, pb: 1, flex: 1 }}>
          <Typography
            variant="h6"
            component={headingComponent}
            sx={{ lineHeight: 1.3, mb: 1, fontWeight: 700 }}
          >
            {onOpenDetails ? (
              <ButtonBase
                className="details-trigger"
                onClick={onOpenDetails}
                aria-haspopup="dialog"
                disableRipple
                sx={{
                  position: 'static',
                  font: 'inherit',
                  textAlign: 'left',
                  display: 'inline',
                  color: 'inherit',
                  '&:hover, &:focus-visible': {
                    textDecoration: 'underline',
                    textUnderlineOffset: '0.2em',
                  },
                  '&:focus-visible': { outline: 'none' },
                  '&::after': { content: '""', position: 'absolute', inset: 0, zIndex: 1 },
                  '&:focus-visible::after': {
                    outline: '3px solid #ff8f00',
                    outlineOffset: -3,
                    borderRadius: 1,
                  },
                }}
              >
                {title}
              </ButtonBase>
            ) : (
              title
            )}
          </Typography>
          {movie.genres.length > 0 && (
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
              {movie.genres.slice(0, 2).map((g) => (
                <Chip key={g} label={g} size="small" variant="outlined" />
              ))}
            </Stack>
          )}
          {meta && <Box sx={{ mt: 1.5 }}>{meta}</Box>}
        </Box>
      </Box>

      {actions && (
        <Box
          sx={{
            position: 'relative',
            zIndex: 2,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            px: 2,
            pb: 2,
            pt: 1,
          }}
        >
          {actions}
        </Box>
      )}
    </Card>
  );
}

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
