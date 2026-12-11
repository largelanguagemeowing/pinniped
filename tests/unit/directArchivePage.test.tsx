// @vitest-environment jsdom
import { EventEmitter } from 'events';
import React from 'react';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';
import { Provider as JotaiProvider, createStore } from 'jotai';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatrixClient } from 'matrix-js-sdk';
import { ArchivedDirectsPage } from '../../src/app/features/direct-archive/ArchivedDirectsPage';
import { ArchivedNavItem } from '../../src/app/features/direct-archive/ArchivedNavItem';
import { MatrixClientProvider } from '../../src/app/hooks/useMatrixClient';
import { ScreenSize, ScreenSizeProvider } from '../../src/app/hooks/useScreenSize';
import { ARCHIVED_ROOM_TAG, archivedRoomsAtom } from '../../src/app/state/archivedDirects';
import { mDirectAtom } from '../../src/app/state/mDirectList';
import { allRoomsAtom } from '../../src/app/state/room-list/roomList';
import { roomToUnreadAtom } from '../../src/app/state/room/roomToUnread';
import { UnreadInfo } from '../../src/types/matrix/room';
import { getHomeArchivedPath, getHomeRoomPath } from '../../src/app/pages/pathUtils';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const state = vi.hoisted(() => ({ selectedRoomId: undefined as string | undefined }));

vi.mock('../../src/app/hooks/router/useSelectedRoom', () => ({
  useSelectedRoom: () => state.selectedRoomId,
}));
vi.mock('../../src/app/hooks/useMediaAuthentication', () => ({
  useMediaAuthentication: () => false,
}));
vi.mock('../../src/app/hooks/useRoomLatestRenderedEvent', () => ({
  useRoomLatestRenderedEvent: () => undefined,
}));
// build-time constants the bundler injects
vi.hoisted(() => {
  vi.stubGlobal('__APP_VERSION__', 'test');
  vi.stubGlobal('__APP_COMMIT__', 'test');
});
// vanilla-extract styles need the build plugin; the classes are not under test
const styles = vi.hoisted(
  () => () =>
    new Proxy({} as Record<string, unknown>, {
      has: (_, key) => key !== 'then',
      get: (_, key) => (key === 'then' || key === '__esModule' ? undefined : () => 'style'),
    })
);
vi.mock('../../src/app/components/nav/styles.css', styles);
vi.mock('../../src/app/components/page/style.css', styles);
vi.mock('../../src/app/components/room-avatar/RoomAvatar.css', styles);
vi.mock('../../src/app/styles/FocusRing.css', styles);
vi.mock('../../src/app/features/call-status/styles.css', styles);
vi.mock('../../src/app/components/slider/Slider.css', styles);
vi.mock('../../src/app/features/soundboard/styles.css', styles);
vi.mock('../../src/app/features/screenshare-picker/styles.css', styles);
vi.mock('../../src/app/features/call/styles.css', styles);
vi.mock('../../src/app/styles/ContainerColor.css', styles);

// newest first: bob, then carol; alice is not archived
const lastActive: Record<string, number> = { '!alice:x': 3, '!bob:x': 2, '!carol:x': 1 };
const rooms = Object.fromEntries(
  Object.keys(lastActive).map((roomId) => [
    roomId,
    Object.assign(new EventEmitter(), {
      roomId,
      name: roomId.slice(1, roomId.indexOf(':')),
      getLastActiveTimestamp: () => lastActive[roomId],
      getCanonicalAlias: () => null,
      getAltAliases: () => [],
      getAvatarFallbackMember: () => undefined,
      getMxcAvatarUrl: () => null,
      getMembers: () => [],
      getJoinedMembers: () => [],
      getLiveTimeline: () => ({ getState: () => undefined }),
    }),
  ])
);
const mx = Object.assign(new EventEmitter(), {
  getRoom: (roomId: string) => rooms[roomId] ?? null,
  getSafeUserId: () => '@me:x',
  deleteRoomTag: vi.fn(),
}) as unknown as MatrixClient & { deleteRoomTag: ReturnType<typeof vi.fn> };

let path = '';
function Location() {
  path = useLocation().pathname;
  return null;
}

function mount(
  element: React.ReactElement,
  { at = '/home/', archived = ['!bob:x', '!carol:x'], unread = [] as UnreadInfo[] } = {}
) {
  const store = createStore();
  store.set(allRoomsAtom, { type: 'INITIALIZE', rooms: Object.keys(rooms) });
  store.set(mDirectAtom, { type: 'INITIALIZE', rooms: new Set(Object.keys(rooms)) });
  store.set(archivedRoomsAtom, new Set(archived));
  store.set(roomToUnreadAtom, { type: 'RESET', unreadInfos: unread });
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      <JotaiProvider store={store}>
        <MatrixClientProvider value={mx}>
          <ScreenSizeProvider value={ScreenSize.Desktop}>
            <MemoryRouter initialEntries={[at]}>
              {element}
              <Location />
            </MemoryRouter>
          </ScreenSizeProvider>
        </MatrixClientProvider>
      </JotaiProvider>
    );
  });
  return renderer;
}

const text = (node: ReactTestInstance): string =>
  node.children.map((child) => (typeof child === 'string' ? child : text(child))).join('');

const buttons = (renderer: ReactTestRenderer, label: string) =>
  renderer.root.findAll((node) => node.type === 'button' && text(node) === label);

/** The names the page lists, in order. */
const listedNames = (renderer: ReactTestRenderer): string[] =>
  renderer.root.findAll((node) => node.type === 'b').map(text);

beforeEach(() => {
  state.selectedRoomId = undefined;
  mx.deleteRoomTag.mockReset();
});

describe('Archived link', () => {
  const navItem = (renderer: ReactTestRenderer) =>
    renderer.root.findAll((node) => node.props['aria-selected'] !== undefined)[0];

  it('is hidden without archived DMs, except on its page', () => {
    expect(navItem(mount(<ArchivedNavItem />, { archived: [] }))).toBeUndefined();
    const onPage = mount(<ArchivedNavItem />, { archived: [], at: getHomeArchivedPath() });
    expect(navItem(onPage).props['aria-selected']).toBe(true);
  });

  it('leads to the archived page, selected while an archived DM is open', () => {
    const renderer = mount(<ArchivedNavItem />);
    expect(renderer.root.findByType('a').props.href).toBe(getHomeArchivedPath());
    expect(navItem(renderer).props['aria-selected']).toBe(false);

    state.selectedRoomId = '!alice:x';
    expect(navItem(mount(<ArchivedNavItem />)).props['aria-selected']).toBe(false);
    state.selectedRoomId = '!carol:x';
    expect(navItem(mount(<ArchivedNavItem />)).props['aria-selected']).toBe(true);
  });
});

describe('archived unread', () => {
  const unread = [
    { roomId: '!alice:x', total: 5, highlight: 0 },
    { roomId: '!bob:x', total: 2, highlight: 0 },
    { roomId: '!carol:x', total: 1, highlight: 1 },
  ];
  /** The counts of the unread badges, in order. */
  const badges = (renderer: ReactTestRenderer): string[] =>
    renderer.root
      .findAll(
        (node) =>
          node.type === 'span' &&
          node.children.every((child) => typeof child === 'string') &&
          /^\d+$/.test(text(node))
      )
      .map(text);

  it('sums on the link the archived DMs only', () => {
    expect(badges(mount(<ArchivedNavItem />, { unread }))).toEqual(['3']);
    expect(badges(mount(<ArchivedNavItem />))).toEqual([]);
  });

  it('shows on each archived DM of the page', () => {
    expect(badges(mount(<ArchivedDirectsPage />, { unread }))).toEqual(['2', '1']);
  });
});

describe('Archived page', () => {
  it('lists the archived DMs, most recently active first', () => {
    expect(listedNames(mount(<ArchivedDirectsPage />))).toEqual(['bob', 'carol']);
  });

  it('opens a DM in Home', () => {
    const renderer = mount(<ArchivedDirectsPage />);
    act(() => buttons(renderer, 'Open')[1].props.onClick());
    expect(path).toBe(getHomeRoomPath('!carol:x'));
  });

  it('unarchives a DM, waiting for the server, and offers a retry when it fails', async () => {
    let finish!: (outcome: 'ok' | 'fail') => void;
    mx.deleteRoomTag.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          finish = (outcome) => (outcome === 'ok' ? resolve({}) : reject(new Error('offline')));
        })
    );
    const renderer = mount(<ArchivedDirectsPage />);
    const unarchive = () => buttons(renderer, 'Unarchive')[0];

    await act(async () => unarchive().props.onClick());
    expect(mx.deleteRoomTag).toHaveBeenCalledWith('!bob:x', ARCHIVED_ROOM_TAG);
    expect(unarchive().props.disabled).toBe(true);

    await act(async () => finish('fail'));
    expect(unarchive().props.disabled).toBe(false);
    expect(text(renderer.root)).toContain('Unarchiving failed');

    await act(async () => unarchive().props.onClick());
    await act(async () => finish('ok'));
    // the row stays, busy, until the sync removes the tag
    expect(unarchive().props.disabled).toBe(true);
  });

  it('says there is nothing archived', () => {
    const renderer = mount(<ArchivedDirectsPage />, { archived: [] });
    expect(listedNames(renderer)).toEqual([]);
    expect(text(renderer.root)).toContain('No Archived Chats');
  });
});
