import { describe, expect, it } from 'vitest';
import { BLUR_HASH_MAX_EDGE, blurHashSize } from '../../src/app/utils/blurHash';

describe('blurHashSize', () => {
  it('fits the longest side to the edge and keeps the aspect ratio', () => {
    expect(blurHashSize(4000, 3000)).toEqual([BLUR_HASH_MAX_EDGE, 48]);
    expect(blurHashSize(3000, 4000)).toEqual([48, BLUR_HASH_MAX_EDGE]);
  });

  it('never upscales a small source', () => {
    expect(blurHashSize(20, 10)).toEqual([20, 10]);
  });

  it('keeps at least one pixel on a very thin source', () => {
    const [width, height] = blurHashSize(20000, 3);
    expect(width).toBe(BLUR_HASH_MAX_EDGE);
    expect(height).toBe(1);
  });
});
