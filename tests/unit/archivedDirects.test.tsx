import { EventEmitter } from 'events';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Provider as JotaiProvider, createStore } from 'jotai';
import { describe, expect, it, vi } from 'vitest';
import { ClientEvent, MatrixClient, MatrixEvent, Room, RoomEvent } from 'matrix-js-sdk';
import {
  ARCHIVED_ROOM_TAG,
  archiveDirect,
  archivedDirectsAtom,
  archivedRoomsAtom,
  unarchiveDirect,
  useBindArchivedRoomsAtom,
} from '../../src/app/state/archivedDirects';
import { mDirectAtom } from '../../src/app/state/mDirectList';
import {
  archivedToUnreadAtom,
  roomToUnreadAtom,
  useBindRoomToUnreadAtom,
} from '../../src/app/state/room/roomToUnread';
import { UnreadInfo } from '../../src/types/matrix/room';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const unread = vi.hoisted(() => ({ infos: [] as UnreadInfo[] }));
vi.mock('../../src/app/utils/room', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/app/utils/room')>()),
  getUnreadInfos: () => unread.infos,
  getUnreadInfo: (room: Room) => unread.infos.find((info) => info.roomId === room.roomId),
  getNotificationType: () => 'default',
}));
vi.mock('../../src/app/hooks/useRoomsNotificationPreferences', () => ({
  useRoomsNotificationPreferencesContext: () => ({}),
}));

type FakeRoom = { roomId: string; tags: Record<string, object>; isSpaceRoom: () => boolean };
const fakeRoom = (roomId: string, archived = false): FakeRoom => ({
  roomId,
  tags: archived ? { [ARCHIVED_ROOM_TAG]: {}, 'm.favourite': {} } : { 'm.favourite': {} },
  isSpaceRoom: () => false,
});

function makeClient(rooms: FakeRoom[]) {
  return Object.assign(new EventEmitter(), {
    getRooms: () => rooms,
    getRoom: (roomId: string) => rooms.find((room) => room.roomId === roomId) ?? null,
    getUserId: () => '@me:x',
    setRoomTag: vi.fn().mockResolvedValue({}),
    deleteRoomTag: vi.fn().mockResolvedValue({}),
  }) as unknown as MatrixClient & EventEmitter;
}

function BindTags({ mx }: { mx: MatrixClient }) {
  useBindArchivedRoomsAtom(mx, archivedRoomsAtom);
  return null;
}

function BindTagsAndUnread({ mx }: { mx: MatrixClient }) {
  useBindArchivedRoomsAtom(mx, archivedRoomsAtom);
  useBindRoomToUnreadAtom(mx, roomToUnreadAtom);
  return null;
}

const mount = (store: ReturnType<typeof createStore>, element: React.ReactElement) => {
  act(() => {
    create(<JotaiProvider store={store}>{element}</JotaiProvider>);
  });
};

const retag = (mx: EventEmitter, room: FakeRoom, archived: boolean) =>
  act(() => {
    Object.assign(room, fakeRoom(room.roomId, archived));
    mx.emit(RoomEvent.Tags, new MatrixEvent({ type: 'm.tag' }), room);
  });

describe('archived rooms', () => {
  it('follows the tag on joined, added and deleted rooms', () => {
    const one = fakeRoom('!one:x', true);
    const two = fakeRoom('!two:x');
    const mx = makeClient([one, two]);
    const store = createStore();
    mount(store, <BindTags mx={mx} />);
    expect(store.get(archivedRoomsAtom)).toEqual(new Set(['!one:x']));

    retag(mx, two, true);
    retag(mx, one, false);
    expect(store.get(archivedRoomsAtom)).toEqual(new Set(['!two:x']));

    act(() => {
      mx.emit(ClientEvent.Room, fakeRoom('!three:x', true));
      mx.emit(ClientEvent.DeleteRoom, '!two:x');
    });
    expect(store.get(archivedRoomsAtom)).toEqual(new Set(['!three:x']));
  });

  it('counts as an archived DM only while m.direct lists the room', () => {
    const store = createStore();
    store.set(archivedRoomsAtom, new Set(['!dm:x', '!room:x']));
    store.set(mDirectAtom, { type: 'INITIALIZE', rooms: new Set(['!dm:x', '!other-dm:x']) });
    expect(store.get(archivedDirectsAtom)).toEqual(new Set(['!dm:x']));

    store.set(mDirectAtom, { type: 'UPDATE', rooms: new Set(['!room:x']) });
    expect(store.get(archivedDirectsAtom)).toEqual(new Set(['!room:x']));
  });

  it('archives with the tag and unarchives by deleting it', async () => {
    const mx = makeClient([]);
    await archiveDirect(mx, '!dm:x');
    expect(mx.setRoomTag).toHaveBeenCalledWith('!dm:x', ARCHIVED_ROOM_TAG, {});
    await unarchiveDirect(mx, '!dm:x');
    expect(mx.deleteRoomTag).toHaveBeenCalledWith('!dm:x', ARCHIVED_ROOM_TAG);
  });
});

describe('unread of archived DMs', () => {
  const message = (roomId: string) =>
    new MatrixEvent({
      type: 'm.room.message',
      room_id: roomId,
      sender: '@alice:x',
      content: { msgtype: 'm.text', body: 'hi' },
    });
  const readReceipt = (roomId: string) =>
    new MatrixEvent({
      type: 'm.receipt',
      room_id: roomId,
      content: { '$latest:x': { 'm.read': { '@me:x': { ts: 1 } } } },
    });

  it('moves apart on archiving, follows messages and reads there, and moves back on unarchiving', () => {
    const dm = fakeRoom('!dm:x');
    const room = fakeRoom('!room:x');
    const mx = makeClient([dm, room]);
    unread.infos = [
      { roomId: '!dm:x', total: 2, highlight: 1 },
      { roomId: '!room:x', total: 1, highlight: 0 },
    ];
    const store = createStore();
    store.set(mDirectAtom, { type: 'INITIALIZE', rooms: new Set(['!dm:x']) });
    mount(store, <BindTagsAndUnread mx={mx} />);
    expect([...store.get(roomToUnreadAtom).keys()]).toEqual(['!dm:x', '!room:x']);
    expect(store.get(archivedToUnreadAtom).size).toBe(0);

    retag(mx, dm, true);
    expect([...store.get(roomToUnreadAtom).keys()]).toEqual(['!room:x']);
    expect(store.get(archivedToUnreadAtom).get('!dm:x')).toMatchObject({ total: 2, highlight: 1 });

    unread.infos = [{ roomId: '!dm:x', total: 3, highlight: 1 }, unread.infos[1]];
    act(() => {
      mx.emit(RoomEvent.Timeline, message('!dm:x'), dm, false, false, { liveEvent: true });
    });
    expect(store.get(roomToUnreadAtom).has('!dm:x')).toBe(false);
    expect(store.get(archivedToUnreadAtom).get('!dm:x')).toMatchObject({ total: 3 });

    retag(mx, dm, false);
    expect(store.get(roomToUnreadAtom).get('!dm:x')).toMatchObject({ total: 3, highlight: 1 });
    expect(store.get(archivedToUnreadAtom).size).toBe(0);

    retag(mx, dm, true);
    expect(store.get(archivedToUnreadAtom).has('!dm:x')).toBe(true);
    act(() => {
      mx.emit(RoomEvent.Receipt, readReceipt('!dm:x'), dm);
    });
    expect(store.get(archivedToUnreadAtom).size).toBe(0);
    expect(store.get(roomToUnreadAtom).has('!dm:x')).toBe(false);
  });
});
