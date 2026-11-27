import { describe, expect, it } from 'vitest';
import { assertSafeTestDatabaseUrl } from './dbSafety.js';

describe('test database safety guard', () => {
  it.each([
    'postgresql://u:p@localhost:5432/movienight_test',
    'postgresql://u:p@127.0.0.1:5432/movienight_test',
    'postgresql://u:p@db:5432/movienight_test',
  ])('accepts local throwaway database %s', (url) => {
    expect(assertSafeTestDatabaseUrl(url)).toBe(url);
  });

  it.each([
    [
      'a Neon host',
      'postgresql://u:secretpw@ep-cool-1234.eu-central-1.aws.neon.tech/neondb?sslmode=require',
    ],
    ['a Neon host even with a _test database', 'postgresql://u:p@ep-x.neon.tech/movienight_test'],
    ['the local dev database', 'postgresql://u:p@localhost:5432/movienight'],
    ['a missing URL', undefined],
    ['garbage', 'not a url'],
  ])('rejects %s without leaking credentials', (_label, url) => {
    expect(() => assertSafeTestDatabaseUrl(url)).toThrow(/db-safety/);
    try {
      assertSafeTestDatabaseUrl(url);
    } catch (err) {
      expect((err as Error).message).not.toContain('secretpw');
    }
  });
});
