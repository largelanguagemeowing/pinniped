import React from 'react';
import { act, create } from 'react-test-renderer';
import { Provider as JotaiProvider, createStore } from 'jotai';
import { describe, expect, it, vi } from 'vitest';
import type { MatrixClient } from 'matrix-js-sdk';
import { useGlobalRoomOrder } from '../../src/app/hooks/useGlobalRoomOrder';
import { MatrixClientProvider } from '../../src/app/hooks/useMatrixClient';
import { allRoomsAtom } from '../../src/app/state/room-list/roomList';
import { mDirectAtom } from '../../src/app/state/mDirectList';
import { archivedRoomsAtom } from '../../src/app/state/archivedDirects';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../src/app/hooks/useSidebarItems', () => ({ useSidebarItems: () => [[]] }));
vi.mock('../../src/app/hooks/useRoomOrder', () => ({
  useRoomOrderContent: () => ({}),
  getRoomSortMode: () => 'activity',
}));

// newest first: the archived DM is the most recently active
const lastActive: Record<string, number> = { '!archived': 3, '!recent': 2, '!old': 1, '!room': 0 };
const mx = {
  getRoom: (roomId: string) => ({
    roomId,
    name: roomId,
    getLastActiveTimestamp: () => lastActive[roomId],
    getLiveTimeline: () => ({ getState: () => undefined }),
  }),
} as unknown as MatrixClient;

function readOrder(): string[] {
  const store = createStore();
  store.set(allRoomsAtom, { type: 'INITIALIZE', rooms: Object.keys(lastActive) });
  store.set(mDirectAtom, { type: 'INITIALIZE', rooms: new Set(['!archived', '!recent', '!old']) });
  store.set(archivedRoomsAtom, new Set(['!archived']));
  let getOrder!: () => string[];
  function Probe() {
    getOrder = useGlobalRoomOrder();
    return null;
  }
  act(() => {
    create(
      <JotaiProvider store={store}>
        <MatrixClientProvider value={mx}>
          <Probe />
        </MatrixClientProvider>
      </JotaiProvider>
    );
  });
  return getOrder();
}

describe('global room order', () => {
  it('follows the Home list: DMs by activity, then rooms, without archived DMs', () => {
    expect(readOrder()).toEqual(['!recent', '!old', '!room']);
  });
});
