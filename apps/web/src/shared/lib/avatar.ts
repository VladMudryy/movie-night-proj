const COLORS = ['#1a237e', '#00695c', '#6a1b9a', '#b71c1c', '#33691e', '#4e342e', '#01579b'];

export const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?';

export function avatarColor(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length] ?? COLORS[0]!;
}
