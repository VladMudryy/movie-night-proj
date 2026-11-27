import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId, useState } from 'react';
import { ApiError } from '../../shared/api/http';
import type { Review } from '../../shared/api/types';
import { ExternalLink } from '../../shared/ui/ExternalLink';
import { useMovieReviews } from './api';
import { reviewPreview } from './reviewPreview';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

export function MovieReviews({ tmdbId }: { tmdbId: number }) {
  const reviews = useMovieReviews(tmdbId);
  const headingId = useId();
  const items = reviews.data?.pages.flatMap((p) => p.results) ?? [];
  const total = reviews.data?.pages[0]?.totalResults ?? 0;
  const notConfigured =
    reviews.error instanceof ApiError && reviews.error.code === 'TMDB_NOT_CONFIGURED';

  return (
    <Box
      component="section"
      aria-labelledby={headingId}
      aria-busy={reviews.isPending}
      sx={{ mt: 4 }}
    >
      <Typography id={headingId} variant="h6" component="h3" sx={{ mb: 2, fontWeight: 700 }}>
        Reviews{total > 0 ? ` (${total.toLocaleString('en')})` : ''}
      </Typography>

      {reviews.isPending && (
        <Stack spacing={2}>
          {[0, 1].map((i) => (
            <Box key={i}>
              <Skeleton variant="text" width="40%" height={32} />
              <Skeleton variant="rounded" height={88} />
            </Box>
          ))}
        </Stack>
      )}

      {reviews.isError && items.length === 0 && (
        <Alert
          severity={notConfigured ? 'info' : 'error'}
          action={
            !notConfigured && (
              <Button color="inherit" onClick={() => reviews.refetch()}>
                Retry
              </Button>
            )
          }
        >
          {notConfigured
            ? 'Reviews are unavailable: the movie database is not configured on this server.'
            : 'Could not load reviews from TMDB right now.'}
        </Alert>
      )}

      {reviews.isSuccess && items.length === 0 && (
        <Typography color="text.secondary">No reviews on TMDB yet.</Typography>
      )}

      {items.length > 0 && (
        <Stack spacing={3}>
          {items.map((review) => (
            <ReviewItem key={review.id} review={review} />
          ))}
        </Stack>
      )}

      {reviews.isFetchNextPageError && (
        <Alert
          severity="error"
          sx={{ mt: 2 }}
          action={
            <Button color="inherit" onClick={() => reviews.fetchNextPage()}>
              Retry
            </Button>
          }
        >
          Could not load more reviews.
        </Alert>
      )}

      {reviews.hasNextPage && !reviews.isFetchNextPageError && (
        <Button
          variant="outlined"
          sx={{ mt: 3 }}
          loading={reviews.isFetchingNextPage}
          onClick={() => reviews.fetchNextPage()}
        >
          Load more reviews
        </Button>
      )}
    </Box>
  );
}

function ReviewItem({ review }: { review: Review }) {
  const [expanded, setExpanded] = useState(false);
  const authorId = useId();
  const contentId = useId();
  const preview = reviewPreview(review.content);

  return (
    <Box
      component="article"
      aria-labelledby={authorId}
      sx={{ borderTop: 1, borderColor: 'divider', pt: 2 }}
    >
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
        <Typography id={authorId} variant="subtitle1" component="h4" sx={{ fontWeight: 700 }}>
          {review.author}
        </Typography>
        {review.rating !== null && (
          <Chip
            size="small"
            color="primary"
            variant="outlined"
            label={`Rated ${review.rating}/10`}
          />
        )}
        {review.createdAt && (
          <Typography component="time" dateTime={review.createdAt} color="text.secondary">
            {dateFormat.format(new Date(review.createdAt))}
          </Typography>
        )}
      </Stack>

      <Typography id={contentId} sx={{ mt: 1, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
        {expanded || !preview.truncated ? review.content : preview.text}
      </Typography>

      {(preview.truncated || review.url) && (
        <Stack direction="row" sx={{ mt: 1, flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
          {preview.truncated && (
            <Button
              aria-expanded={expanded}
              aria-controls={contentId}
              aria-describedby={authorId}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? 'Show less' : 'Read full review'}
            </Button>
          )}
          {review.url && <ExternalLink href={review.url}>Read on TMDB</ExternalLink>}
        </Stack>
      )}
    </Box>
  );
}
