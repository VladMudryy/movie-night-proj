import CloseIcon from '@mui/icons-material/Close';
import MovieIcon from '@mui/icons-material/Movie';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId, useState, type ReactNode } from 'react';
import type { MovieSummary } from '../../shared/api/types';
import { Rating } from '../../shared/ui/MovieCard';

const POSTER_BASE = 'https://image.tmdb.org/t/p/w342';
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });

interface Props {
  /** null closes the dialog. */
  movie: MovieSummary | null;
  /** Small label above the title, e.g. "Tonight’s pick". */
  eyebrow?: string;
  /** Extra details below the overview (watched status; reviews in a later slice). */
  children?: ReactNode;
  /** Context actions, e.g. "Mark watched" on a list or "Add to …" on search. */
  actions?: ReactNode;
  onClose: () => void;
}

/** Details from our stored/search data only — no extra TMDB request per movie. */
export function MovieDetailsDialog({ movie, eyebrow, children, actions, onClose }: Props) {
  const titleId = useId();
  // Keep showing the last movie while the dialog fades out after `movie` becomes null.
  const [shown, setShown] = useState(movie);
  if (movie !== null && movie !== shown) setShown(movie);
  const m = movie ?? shown;

  return (
    <Dialog
      open={movie !== null}
      onClose={onClose}
      aria-labelledby={titleId}
      fullWidth
      maxWidth="md"
    >
      {m && (
        <>
          <DialogTitle id={titleId} sx={{ pr: 8 }}>
            {eyebrow && (
              <Typography
                component="span"
                variant="overline"
                color="secondary"
                sx={{ display: 'block', fontWeight: 700, lineHeight: 1.8 }}
              >
                {eyebrow}
              </Typography>
            )}
            {m.title}
            {m.releaseYear && (
              <Typography component="span" variant="inherit" color="text.secondary">
                {' '}
                ({m.releaseYear})
              </Typography>
            )}
          </DialogTitle>
          <IconButton
            aria-label="Close"
            onClick={onClose}
            sx={{ position: 'absolute', right: 12, top: 12 }}
          >
            <CloseIcon />
          </IconButton>

          <DialogContent dividers>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
              <Box
                sx={{
                  width: { xs: 160, sm: 220 },
                  flexShrink: 0,
                  aspectRatio: '2 / 3',
                  bgcolor: 'grey.200',
                  borderRadius: 1,
                  overflow: 'hidden',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                {m.posterPath ? (
                  <Box
                    component="img"
                    src={`${POSTER_BASE}${m.posterPath}`}
                    alt={`Poster: ${m.title}`}
                    sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <MovieIcon sx={{ fontSize: 64, color: 'grey.500' }} aria-hidden />
                )}
              </Box>

              <Stack spacing={2} sx={{ minWidth: 0 }}>
                <Rating movie={m} />
                {m.genres.length > 0 && (
                  <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                    {m.genres.map((g) => (
                      <Chip key={g} label={g} size="small" variant="outlined" />
                    ))}
                  </Stack>
                )}
                {m.releaseDate && (
                  <Typography color="text.secondary">
                    Released {dateFormat.format(new Date(`${m.releaseDate}T00:00:00Z`))}
                  </Typography>
                )}
                <Typography sx={{ whiteSpace: 'pre-line' }}>
                  {m.overview || 'No overview available.'}
                </Typography>
                {children}
                <Link
                  href={`https://www.themoviedb.org/movie/${m.tmdbId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    alignSelf: 'flex-start',
                  }}
                >
                  View on TMDB
                  <OpenInNewIcon fontSize="small" aria-hidden />
                  <Box component="span" sx={visuallyHidden}>
                    (opens in a new tab)
                  </Box>
                </Link>
              </Stack>
            </Stack>
          </DialogContent>

          <DialogActions sx={{ px: 3, py: 2, flexWrap: 'wrap', gap: 1 }}>
            {actions}
            <Button onClick={onClose}>Close</Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}

const visuallyHidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const;
