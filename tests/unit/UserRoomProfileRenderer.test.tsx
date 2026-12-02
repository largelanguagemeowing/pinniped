// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRoomProfileRenderer } from '../../src/app/components/UserRoomProfileRenderer';

vi.mock('../../src/app/state/hooks/userRoomProfile', () => ({
  useUserRoomProfileState: () => ({
    roomId: '!room:example.org',
    userId: '@me:example.org',
    cords: { x: 0, y: 0, width: 0, height: 0 },
  }),
  useCloseUserRoomProfile: () => () => undefined,
}));
vi.mock('../../src/app/hooks/useGetRoom', () => ({
  useAllJoinedRoomsSet: () => new Set(),
  useGetRoom: () => () => ({}),
}));
// Your own card in a direct chat, without an avatar, has no control at all.
vi.mock('../../src/app/components/user-profile', () => ({
  UserRoomProfile: ({ userId }: { userId: string }) => <span>{userId}</span>,
}));

describe('UserRoomProfileRenderer', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('opens a card that has nothing to tab to', () => {
    act(() => root.render(<UserRoomProfileRenderer />));

    expect(document.body.textContent).toContain('@me:example.org');
  });
});
