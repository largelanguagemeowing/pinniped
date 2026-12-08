import { MatrixClient, Room } from 'matrix-js-sdk';
import { PackAddress } from './PackAddress';
import { LEGACY_ROOM_PACK_EVENT, ROOM_PACK_EVENT } from './PackFormat';
import { isPackContentDeleted } from './ImagePack';
import { PackContent } from './types';
import { getStateEvent } from '../../utils/room';

// an unstable event that holds a pack is one the spec event has to replace
const hasLegacyPack = (room: Room, stateKey: string): boolean => {
  const legacy = getStateEvent(room, LEGACY_ROOM_PACK_EVENT, stateKey);
  return !!legacy && !isPackContentDeleted(legacy.getContent<PackContent>());
};

/**
 * Saves a pack to the spec event. A pack that was read from the unstable event is cleared there
 * afterwards; if that fails the saved pack still wins when read, so the leftover does no harm.
 */
export async function saveRoomPack(
  mx: MatrixClient,
  room: Room,
  address: PackAddress,
  content: PackContent
): Promise<void> {
  await mx.sendStateEvent(room.roomId, ROOM_PACK_EVENT, content, address.stateKey);
  if (hasLegacyPack(room, address.stateKey)) {
    await mx
      .sendStateEvent(room.roomId, LEGACY_ROOM_PACK_EVENT, {}, address.stateKey)
      .catch(() => undefined);
  }
}

/** Deletes a pack from both events, so it does not come back from the unstable one. */
export async function removeRoomPack(
  mx: MatrixClient,
  room: Room,
  address: PackAddress
): Promise<void> {
  await mx.sendStateEvent(room.roomId, ROOM_PACK_EVENT, {}, address.stateKey);
  if (hasLegacyPack(room, address.stateKey)) {
    await mx.sendStateEvent(room.roomId, LEGACY_ROOM_PACK_EVENT, {}, address.stateKey);
  }
}
