import { describe, expect, it } from 'vitest';
import { PREVIEW_LENGTH, reviewPreview } from './reviewPreview';

describe('reviewPreview', () => {
  it('leaves short reviews untouched', () => {
    const text = 'Short and sweet.';
    expect(reviewPreview(text)).toEqual({ text, truncated: false });
    const exact = 'x'.repeat(PREVIEW_LENGTH);
    expect(reviewPreview(exact)).toEqual({ text: exact, truncated: false });
  });

  it('cuts long reviews at a word boundary', () => {
    const { text, truncated } = reviewPreview('lorem ipsum '.repeat(100));
    expect(truncated).toBe(true);
    expect(text.length).toBeLessThanOrEqual(PREVIEW_LENGTH + 1);
    expect(text).toMatch(/(lorem|ipsum)…$/);
  });

  it('hard-cuts a single very long word', () => {
    const { text, truncated } = reviewPreview('a'.repeat(1000));
    expect(truncated).toBe(true);
    expect(text).toBe(`${'a'.repeat(PREVIEW_LENGTH)}…`);
  });

  it('keeps markup as literal characters', () => {
    const markup = '<script>alert(1)</script> **bold**';
    expect(reviewPreview(markup).text).toBe(markup);
  });
});
