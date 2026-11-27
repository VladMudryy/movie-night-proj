/**
 * Only allow in-app relative redirects after login (prevents open redirects such as
 * ?next=https://evil.example or ?next=//evil.example).
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return '/';
  }
  return next;
}
