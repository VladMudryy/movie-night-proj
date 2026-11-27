/**
 * Integration tests TRUNCATE every table. This guard makes it impossible to run them
 * against anything but a local/CI throwaway database (e.g. a production Neon URL).
 */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'db', 'postgres']);

export function assertSafeTestDatabaseUrl(rawUrl: string | undefined): string {
  if (!rawUrl) throw new Error('[db-safety] No test database URL configured.');

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('[db-safety] Test database URL is not a valid URL.');
  }

  const dbName = url.pathname.replace(/^\//, '');
  const problems: string[] = [];
  if (!LOCAL_HOSTS.has(url.hostname)) {
    problems.push(`host "${url.hostname}" is not a local/CI database host`);
  }
  if (!dbName.endsWith('_test')) {
    problems.push(`database "${dbName}" does not end with "_test"`);
  }

  if (problems.length > 0) {
    // Never echo the URL itself: it may contain production credentials.
    throw new Error(
      `[db-safety] Refusing to run tests: ${problems.join('; ')}. ` +
        'Tests must use an isolated database such as postgresql://…@localhost:5432/movienight_test.',
    );
  }
  return rawUrl;
}
