import { describe, expect, it } from 'vitest';
import { MAX_PREVIEW_URLS, selectPreviewUrls } from '../../src/app/utils/previewUrls';

describe('selectPreviewUrls', () => {
  it('drops matrix.to links', () => {
    expect(selectPreviewUrls(['https://matrix.to/#/@a:x', 'https://a.org'])).toEqual([
      'https://a.org',
    ]);
  });

  it('keeps the first links up to the cap', () => {
    const urls = Array.from({ length: 40 }, (_, i) => `https://a.org/${i}`);
    expect(selectPreviewUrls(urls)).toEqual(urls.slice(0, MAX_PREVIEW_URLS));
  });

  it('does not count matrix.to links against the cap', () => {
    const urls = [
      ...Array.from({ length: 10 }, (_, i) => `https://matrix.to/#/!r${i}:x`),
      ...Array.from({ length: 10 }, (_, i) => `https://a.org/${i}`),
    ];
    expect(selectPreviewUrls(urls)).toHaveLength(MAX_PREVIEW_URLS);
    expect(selectPreviewUrls(urls)[0]).toBe('https://a.org/0');
  });
});
