import { StateEvent } from '../../../types/matrix/room';
import { AccountDataEvent } from '../../../types/matrix/accountData';

/** The spec's room pack event (Matrix 1.19); packs are written to it. */
export const ROOM_PACK_EVENT = StateEvent.RoomImagePack;

/**
 * MSC2545's unstable room pack event. Packs in it are read as if they were spec packs (their
 * per-image usage is ignored) and move to `ROOM_PACK_EVENT` the next time they are saved.
 */
export const LEGACY_ROOM_PACK_EVENT = StateEvent.PoniesRoomEmotes;

export const isRoomPackEvent = (stateEventType: string): boolean =>
  stateEventType === ROOM_PACK_EVENT || stateEventType === LEGACY_ROOM_PACK_EVENT;

/** Where users enable room packs for all rooms. */
export const isGlobalPackListEvent = (accountDataType: string): boolean =>
  accountDataType === AccountDataEvent.ImagePackRooms;

const SHORTCODE_MAX_LENGTH = 100;

/**
 * `name` in the spec's shortcode grammar (`[A-Za-z0-9_-]{1,100}`): each run of other characters,
 * spaces included, becomes a dash.
 */
export const toShortcode = (name: string): string =>
  name.replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, SHORTCODE_MAX_LENGTH);
