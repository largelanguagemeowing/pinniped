import { atom, useSetAtom } from 'jotai';
import { ClientEvent, MatrixClient, Room, RoomEvent, RoomEventHandlerMap } from 'matrix-js-sdk';
import { useEffect } from 'react';
import { mDirectAtom } from './mDirectList';

/** Room tag on a DM the user archived; room tags sync to the account's other sessions. */
export const ARCHIVED_ROOM_TAG = 'club.stablecat.pinniped.archived';

export const hasArchivedTag = (room: Room): boolean => Object.hasOwn(room.tags, ARCHIVED_ROOM_TAG);

/** Rooms carrying the archived tag, DMs or not. */
export const archivedRoomsAtom = atom<Set<string>>(new Set<string>());

/**
 * Archived DMs: the tagged rooms m.direct lists. A room that stops being a DM keeps its tag
 * but is listed, notified and counted like any other room.
 */
export const archivedDirectsAtom = atom((get) => {
  const directs = get(mDirectAtom);
  return new Set(Array.from(get(archivedRoomsAtom)).filter((roomId) => directs.has(roomId)));
});

const withRoom = (rooms: Set<string>, roomId: string, archived: boolean): Set<string> => {
  if (rooms.has(roomId) === archived) return rooms;
  const next = new Set(rooms);
  if (archived) next.add(roomId);
  else next.delete(roomId);
  return next;
};

export const useBindArchivedRoomsAtom = (
  mx: MatrixClient,
  archivedRooms: typeof archivedRoomsAtom
) => {
  const setArchivedRooms = useSetAtom(archivedRooms);

  useEffect(() => {
    setArchivedRooms(
      new Set(
        mx
          .getRooms()
          .filter(hasArchivedTag)
          .map((room) => room.roomId)
      )
    );

    // a room the sync adds already holds its tags
    const handleRoom = (room: Room) =>
      setArchivedRooms((rooms) => withRoom(rooms, room.roomId, hasArchivedTag(room)));
    const handleTags: RoomEventHandlerMap[RoomEvent.Tags] = (_event, room) => handleRoom(room);
    const handleDeleteRoom = (roomId: string) =>
      setArchivedRooms((rooms) => withRoom(rooms, roomId, false));

    mx.on(ClientEvent.Room, handleRoom);
    mx.on(RoomEvent.Tags, handleTags);
    mx.on(ClientEvent.DeleteRoom, handleDeleteRoom);
    return () => {
      mx.removeListener(ClientEvent.Room, handleRoom);
      mx.removeListener(RoomEvent.Tags, handleTags);
      mx.removeListener(ClientEvent.DeleteRoom, handleDeleteRoom);
    };
  }, [mx, setArchivedRooms]);
};

export const archiveDirect = async (mx: MatrixClient, roomId: string): Promise<void> => {
  await mx.setRoomTag(roomId, ARCHIVED_ROOM_TAG, {});
};

export const unarchiveDirect = async (mx: MatrixClient, roomId: string): Promise<void> => {
  await mx.deleteRoomTag(roomId, ARCHIVED_ROOM_TAG);
};
