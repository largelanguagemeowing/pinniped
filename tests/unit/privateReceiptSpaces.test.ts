import { describe, expect, it, vi } from 'vitest';
import { MatrixClient } from 'matrix-js-sdk';
import {
  isReceiptPrivate,
  setSpacePrivateReceipts,
} from '../../src/app/state/privateReceiptSpaces';
import { RoomToParents } from '../../src/types/matrix/room';

// !room is in !sub, which is in !top; !both is in !top and !other; !dm has no space
const parents: RoomToParents = new Map([
  ['!sub', new Set(['!top'])],
  ['!room', new Set(['!sub'])],
  ['!both', new Set(['!top', '!other'])],
]);

describe('isReceiptPrivate', () => {
  it('is public when nothing is hidden', () => {
    expect(isReceiptPrivate('!room', false, new Set(), parents)).toBe(false);
  });

  it('is private everywhere with the global setting', () => {
    expect(isReceiptPrivate('!dm', true, new Set(), parents)).toBe(true);
  });

  it('is private in a marked space', () => {
    expect(isReceiptPrivate('!sub', false, new Set(['!top']), parents)).toBe(true);
  });

  it('is private in a subspace of a marked space', () => {
    expect(isReceiptPrivate('!room', false, new Set(['!top']), parents)).toBe(true);
  });

  it('stays public above the marked space', () => {
    expect(isReceiptPrivate('!top', false, new Set(['!sub']), parents)).toBe(false);
  });

  it('is private when any of several spaces is marked', () => {
    expect(isReceiptPrivate('!both', false, new Set(['!other']), parents)).toBe(true);
  });

  it('stays public for rooms outside every marked space', () => {
    expect(isReceiptPrivate('!dm', false, new Set(['!top']), parents)).toBe(false);
    expect(isReceiptPrivate('!both', false, new Set(['!elsewhere']), parents)).toBe(false);
  });
});

describe('setSpacePrivateReceipts', () => {
  const fakeClient = () => {
    let rooms: Record<string, number> = {};
    const mx = {
      getAccountData: () => ({ getContent: () => ({ rooms }) }),
      setAccountData: vi.fn(async (_t: string, content: { rooms: Record<string, number> }) => {
        rooms = content.rooms;
      }),
    } as unknown as MatrixClient;
    return { mx, stored: () => Object.keys(rooms) };
  };

  it('marks and unmarks a space', async () => {
    const { mx, stored } = fakeClient();
    await setSpacePrivateReceipts(mx, '!top', true);
    expect(stored()).toEqual(['!top']);
    await setSpacePrivateReceipts(mx, '!top', false);
    expect(stored()).toEqual([]);
  });
});
