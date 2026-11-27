export const PREVIEW_LENGTH = 400;

export function reviewPreview(content: string, max = PREVIEW_LENGTH) {
  if (content.length <= max) return { text: content, truncated: false };
  const cut = content.slice(0, max);
  const lastSpace = cut.search(/\s\S*$/);
  const text = (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd();
  return { text: `${text}…`, truncated: true };
}
