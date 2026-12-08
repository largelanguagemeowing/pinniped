import { describe, expect, it } from 'vitest';
import { JUMBO_EMOJI_REG } from '../../src/app/utils/regex';

describe('JUMBO_EMOJI_REG', () => {
  it.each([
    ['👍'],
    ['👍\uFE0F'],
    ['😀 😀 😀'],
    ['👨‍👩‍👧‍👦'],
    [':party:'],
    [':a: :b:\t:c:'],
    ['😀:party:😀'],
    ['😀'.repeat(10)],
  ])('treats %j as jumbo', (text) => {
    expect(JUMBO_EMOJI_REG.test(text)).toBe(true);
  });

  it.each([[''], ['hello'], ['hi 😀'], ['😀'.repeat(11)], [':not a shortcode:'], [':a:b'], ['::']])(
    'rejects %j',
    (text) => {
      expect(JUMBO_EMOJI_REG.test(text)).toBe(false);
    }
  );

  it('answers quickly for text made of many colons and spaces', () => {
    const hostile = [
      `${':a '.repeat(2000)}x`,
      `${': '.repeat(2000)}x`,
      `${':a: '.repeat(2000)}x`,
      `${'😀 '.repeat(2000)}x`,
    ];
    const start = performance.now();
    hostile.forEach((text) => expect(JUMBO_EMOJI_REG.test(text)).toBe(false));
    expect(performance.now() - start).toBeLessThan(200);
  });
});
