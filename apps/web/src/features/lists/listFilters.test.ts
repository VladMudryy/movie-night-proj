import { describe, expect, it } from 'vitest';
import type { ListEntry } from '../../shared/api/types';
import {
  applyFilters,
  DEFAULT_FILTERS,
  hasActiveFilters,
  parseFilters,
  pickRandom,
  writeFilters,
  type ListFilters,
} from './listFilters';

function entry(
  title: string,
  opts: { year?: number | null; rating?: number | null; genres?: string[]; watched?: boolean } = {},
): ListEntry {
  return {
    movie: {
      id: title.toLowerCase(),
      tmdbId: 1,
      title,
      overview: null,
      releaseDate: null,
      releaseYear: opts.year ?? null,
      posterPath: null,
      voteAverage: opts.rating ?? null,
      voteCount: opts.rating == null ? 0 : 100,
      genres: opts.genres ?? [],
    },
    addedAt: '2026-11-01T00:00:00Z',
    addedBy: null,
    watched: opts.watched ?? false,
    watchedAt: null,
    watchedBy: null,
  };
}

const entries = Object.freeze([
  entry('Zodiac', { year: 2007, rating: 7.5, genres: ['Thriller', 'Crime'] }),
  entry('Alien', { year: 1979, rating: 8.1, genres: ['Horror', 'Science Fiction'], watched: true }),
  entry('Unrated', { year: null, rating: null, genres: ['Horror'] }),
  entry('Heat', { year: 1995, rating: 7.9, genres: ['Crime', 'Thriller'] }),
]);

const titles = (list: ListEntry[]) => list.map((e) => e.movie.title);
const filters = (patch: Partial<ListFilters>): ListFilters => ({ ...DEFAULT_FILTERS, ...patch });
const parse = (query: string) => parseFilters(new URLSearchParams(query));

describe('parseFilters', () => {
  it('returns defaults for an empty query', () => {
    expect(parse('')).toEqual(DEFAULT_FILTERS);
    expect(hasActiveFilters(parse(''))).toBe(false);
  });

  it('reads a combined filter URL', () => {
    expect(
      parse('genre=Thriller&from=1980&to=1999&minRating=7&status=unwatched&sort=rating'),
    ).toEqual({
      genre: 'Thriller',
      from: 1980,
      to: 1999,
      minRating: 7,
      status: 'unwatched',
      sort: 'rating',
    });
  });

  it('ignores invalid values instead of failing', () => {
    expect(
      parse('genre=%20%20&from=19x9&to=99999&minRating=7.5&status=bogus&sort=price&extra=1'),
    ).toEqual(DEFAULT_FILTERS);
  });

  it('reads a reversed year range as meant', () => {
    expect(parse('from=2010&to=1990')).toMatchObject({ from: 1990, to: 2010 });
  });
});

describe('writeFilters', () => {
  it('omits defaults and keeps unrelated params', () => {
    const next = writeFilters(
      new URLSearchParams('genre=Drama&other=keep'),
      filters({ minRating: 7 }),
    );
    expect(next.toString()).toBe('other=keep&minRating=7');
  });

  it('round-trips through the URL', () => {
    const f = filters({ genre: 'Crime', from: 1990, to: 2010, status: 'watched', sort: 'title' });
    expect(parseFilters(writeFilters(new URLSearchParams(), f))).toEqual(f);
  });
});

describe('applyFilters', () => {
  it('without filters keeps everything in API (recently added) order', () => {
    expect(titles(applyFilters(entries, DEFAULT_FILTERS))).toEqual([
      'Zodiac',
      'Alien',
      'Unrated',
      'Heat',
    ]);
  });

  it('filters by watched status', () => {
    expect(titles(applyFilters(entries, filters({ status: 'watched' })))).toEqual(['Alien']);
    expect(titles(applyFilters(entries, filters({ status: 'unwatched' })))).toEqual([
      'Zodiac',
      'Unrated',
      'Heat',
    ]);
  });

  it('excludes unrated movies from a minimum rating filter', () => {
    expect(titles(applyFilters(entries, filters({ minRating: 7 })))).toEqual([
      'Zodiac',
      'Alien',
      'Heat',
    ]);
    expect(titles(applyFilters(entries, filters({ minRating: 8 })))).toEqual(['Alien']);
  });

  it('excludes movies without a release year from year filters (inclusive bounds)', () => {
    expect(titles(applyFilters(entries, filters({ from: 1995 })))).toEqual(['Zodiac', 'Heat']);
    expect(titles(applyFilters(entries, filters({ to: 1995 })))).toEqual(['Alien', 'Heat']);
    expect(titles(applyFilters(entries, filters({ from: 1995, to: 1995 })))).toEqual(['Heat']);
  });

  it('combines filters with AND', () => {
    const f = filters({ genre: 'Thriller', status: 'unwatched', minRating: 7, to: 2000 });
    expect(titles(applyFilters(entries, f))).toEqual(['Heat']);
  });

  it('sorts with missing ratings and years last', () => {
    expect(titles(applyFilters(entries, filters({ sort: 'rating' })))).toEqual([
      'Alien',
      'Heat',
      'Zodiac',
      'Unrated',
    ]);
    expect(titles(applyFilters(entries, filters({ sort: 'year' })))).toEqual([
      'Zodiac',
      'Heat',
      'Alien',
      'Unrated',
    ]);
    expect(titles(applyFilters(entries, filters({ sort: 'title' })))).toEqual([
      'Alien',
      'Heat',
      'Unrated',
      'Zodiac',
    ]);
  });

  it('never mutates the cached array', () => {
    const cached = [...entries];
    const before = titles(cached);
    const result = applyFilters(cached, filters({ sort: 'title' }));
    expect(titles(cached)).toEqual(before);
    expect(result).not.toBe(cached);
    // `entries` is frozen: an in-place sort would have thrown above.
    expect(() => applyFilters(entries, filters({ sort: 'rating' }))).not.toThrow();
  });
});

describe('pickRandom', () => {
  const [a, b, c] = [entry('A'), entry('B'), entry('C')];

  it('returns null when nothing is eligible', () => {
    expect(pickRandom([])).toBeNull();
    expect(pickRandom([], 'a')).toBeNull();
  });

  it('returns the only candidate, even if it is the current pick', () => {
    expect(pickRandom([a])).toBe(a);
    expect(pickRandom([a], 'a')).toBe(a);
  });

  it('never repeats the current pick when another candidate exists', () => {
    for (const r of [0, 0.25, 0.5, 0.75, 0.999]) {
      expect(pickRandom([a, b], 'a', () => r)).toBe(b);
      expect(pickRandom([a, b, c], 'b', () => r)).not.toBe(b);
    }
  });

  it('can reach every candidate', () => {
    expect([0, 0.4, 0.8].map((r) => pickRandom([a, b, c], null, () => r))).toEqual([a, b, c]);
  });

  it('follows eligibility: picks only from the filtered list', () => {
    const unwatched = applyFilters(entries, filters({ status: 'unwatched', genre: 'Horror' }));
    expect(pickRandom(unwatched, 'alien')?.movie.title).toBe('Unrated');
  });
});
