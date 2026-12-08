import { describe, expect, it } from 'vitest';
import { imageBoxSize } from '../../src/app/components/message/imageBox';

describe('imageBoxSize', () => {
  it('keeps the ratio of a very wide image, however thin the box gets', () => {
    const { width, height } = imageBoxSize({ w: 1000, h: 50 }, false);
    expect(width).toBe(400);
    expect(height).toBe(20);
  });

  it('keeps the ratio of a tall image within the maximum height', () => {
    const { width, height } = imageBoxSize({ w: 100, h: 1200 }, false);
    expect(height).toBe(600);
    expect(width / height).toBeCloseTo(100 / 1200);
  });

  it('gives a GIF a shorter maximum height', () => {
    expect(imageBoxSize({ w: 100, h: 1200 }, true).height).toBe(350);
  });

  it('fits a small image into the maximum box', () => {
    const { width, height } = imageBoxSize({ w: 40, h: 40 }, false);
    expect(width).toBeLessThanOrEqual(400);
    expect(height).toBeLessThanOrEqual(600);
  });

  it.each([[undefined], [{}], [{ w: 0, h: 0 }]])('falls back to the maximum for %j', (info) => {
    expect(imageBoxSize(info, false)).toEqual({ width: 400, height: 600 });
  });
});
