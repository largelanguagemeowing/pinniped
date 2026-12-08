import { describe, expect, it } from 'vitest';
import { getBlobSafeMimeType, FALLBACK_MIMETYPE } from '../../src/app/utils/mimeTypes';

describe('getBlobSafeMimeType', () => {
  it.each(['image/png', 'image/avif', 'image/jxl'])('keeps %s', (type) => {
    expect(getBlobSafeMimeType(type)).toBe(type);
  });

  it('drops parameters', () => {
    expect(getBlobSafeMimeType('image/jxl; charset=binary')).toBe('image/jxl');
  });

  it('falls back for types outside the allowlist', () => {
    expect(getBlobSafeMimeType('application/x-msdownload')).toBe(FALLBACK_MIMETYPE);
  });
});
