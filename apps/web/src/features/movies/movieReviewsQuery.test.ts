import { InfiniteQueryObserver, QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { movieReviewsQuery } from './api';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const review = (id: string) => ({
  id,
  author: 'A',
  rating: null,
  createdAt: null,
  updatedAt: null,
  content: 'text',
  url: null,
});

const page = (n: number, ids: string[]) => ({
  page: n,
  totalPages: 3,
  totalResults: 6,
  results: ids.map(review),
});

afterEach(() => vi.unstubAllGlobals());

describe('movieReviewsQuery pagination', () => {
  it('keeps loaded pages when loading the next page fails, then appends on retry', async () => {
    let failPage2 = true;
    const fetchMock = vi.fn(async (input: string) => {
      const n = Number(new URL(input, 'http://app').searchParams.get('page'));
      if (n === 2 && failPage2) {
        return json({ error: { code: 'MOVIE_NOT_FOUND', message: 'Movie not found' } }, 404);
      }
      return json(page(n, [`p${n}a`, `p${n}b`]));
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient();
    const observer = new InfiniteQueryObserver(client, movieReviewsQuery(157336));
    const ids = () =>
      observer.getCurrentResult().data?.pages.flatMap((p) => p.results.map((r) => r.id));

    await observer.refetch();
    expect(ids()).toEqual(['p1a', 'p1b']);

    await observer.fetchNextPage();
    const failed = observer.getCurrentResult();
    expect(failed.isFetchNextPageError).toBe(true);
    expect(failed.hasNextPage).toBe(true);
    expect(ids()).toEqual(['p1a', 'p1b']);

    failPage2 = false;
    await observer.fetchNextPage();
    expect(observer.getCurrentResult().isFetchNextPageError).toBe(false);
    expect(ids()).toEqual(['p1a', 'p1b', 'p2a', 'p2b']);
    expect(fetchMock.mock.calls.map(([u]) => u)).toEqual([
      '/api/movies/157336/reviews?page=1',
      '/api/movies/157336/reviews?page=2',
      '/api/movies/157336/reviews?page=2',
    ]);
  });
});
