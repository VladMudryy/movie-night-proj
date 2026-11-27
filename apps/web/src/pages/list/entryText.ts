import type { ListEntry } from '../../shared/api/types';

const shortDate = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' });

export function addedByText(entry: ListEntry, meId: string | undefined): string {
  if (entry.addedBy?.id === meId) return 'you';
  return entry.addedBy?.displayName ?? 'a former member';
}

export function watchedText(entry: ListEntry, meId: string | undefined): string | null {
  if (!entry.watched) return null;
  const who = entry.watchedBy
    ? entry.watchedBy.id === meId
      ? 'you'
      : entry.watchedBy.displayName
    : null;
  const when = entry.watchedAt ? shortDate.format(new Date(entry.watchedAt)) : null;
  return ['Watched', who && `by ${who}`, when && `on ${when}`].filter(Boolean).join(' ');
}
