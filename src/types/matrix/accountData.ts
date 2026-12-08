import { AccountDataEvents, EventType } from 'matrix-js-sdk';

// Spec event types take their value from the SDK enum so they keep its nominal member type,
// which is what the SDK's account data API accepts. Types the SDK lacks (app-defined, or spec
// types newer than the SDK) are plain literals, registered with it in `types/matrix-js-sdk.d.ts`.
export const AccountDataEvent = {
  PushRules: EventType.PushRules,
  Direct: EventType.Direct,
  IgnoredUserList: EventType.IgnoredUserList,

  CinnySpaces: 'in.cinny.spaces',

  PinnipedRoomOrder: 'club.stablecat.pinniped.room_order',
  PinnipedGifFavorites: 'club.stablecat.pinniped.gif_favorites',
  PinnipedLeftRooms: 'club.stablecat.pinniped.left_rooms',
  /** Rooms space auto-join has already handled (joined once); it never joins them again. */
  PinnipedAutoJoinSettled: 'club.stablecat.pinniped.auto_join_settled',
  /** Spaces whose rooms get private read receipts (`m.read.private`); a set shaped like `PinnipedLeftRooms`. */
  PinnipedPrivateReceiptSpaces: 'club.stablecat.pinniped.private_receipt_spaces',
  PinnipedStatusMessage: 'club.stablecat.pinniped.status_message',
  PinnipedUserSounds: 'club.stablecat.pinniped.user_sounds',
  PinnipedSoundFavorites: 'club.stablecat.pinniped.sound_favorites',
  /** Rooms whose soundboard is usable in every call; shaped like `ImagePackRooms`. */
  PinnipedSoundRooms: 'club.stablecat.pinniped.sound_rooms',
  PinnipedSpaceNotifications: 'club.stablecat.pinniped.space_notifications',
  PinnipedInheritedNotifications: 'club.stablecat.pinniped.inherited_notifications',

  RecentEmoji: 'm.recent_emoji',
  /** MSC4356's unstable `RecentEmoji`; read until the stable event exists. */
  ElementRecentEmoji: 'io.element.recent_emoji',
  PinnipedEmojiFavorites: 'club.stablecat.pinniped.emoji_favorites',
  PinnipedRecentCustomEmoji: 'club.stablecat.pinniped.recent_custom_emoji',

  ImagePackRooms: 'm.image_pack.rooms',
  /** The personal pack; MSC2545 dropped it, so it has no spec equivalent. */
  PoniesUserEmotes: 'im.ponies.user_emotes',
  /** MSC2545's unstable `ImagePackRooms`; copied to it once, then ignored. */
  PoniesEmoteRooms: 'im.ponies.emote_rooms',

  SecretStorageDefaultKey: 'm.secret_storage.default_key',

  CrossSigningMaster: 'm.cross_signing.master',
  MegolmBackupV1: 'm.megolm_backup.v1',
} as const;
export type AccountDataEvent = (typeof AccountDataEvent)[keyof typeof AccountDataEvent];

/**
 * Account data types that were renamed (`im.kibby.*`) or that the spec stabilised
 * (MSC2545's pack list), copied to their current types.
 */
export const LEGACY_ACCOUNT_DATA_MIGRATIONS: [
  legacy: keyof AccountDataEvents,
  current: keyof AccountDataEvents,
][] = [
  ['im.kibby.room_order', AccountDataEvent.PinnipedRoomOrder],
  ['im.kibby.gif_favorites', AccountDataEvent.PinnipedGifFavorites],
  ['im.kibby.left_rooms', AccountDataEvent.PinnipedLeftRooms],
  [AccountDataEvent.PoniesEmoteRooms, AccountDataEvent.ImagePackRooms],
];

export type MDirectContent = Record<string, string[]>;

export type SecretStorageDefaultKeyContent = {
  key: string;
};

export type SecretStoragePassphraseContent = {
  algorithm: string;
  salt: string;
  iterations: number;
  bits?: number;
};

export type SecretStorageKeyContent = {
  name?: string;
  algorithm: string;
  iv?: string;
  mac?: string;
  passphrase?: SecretStoragePassphraseContent;
};

export type SecretContent = {
  iv: string;
  ciphertext: string;
  mac: string;
};

export type SecretAccountData = {
  encrypted: Record<string, SecretContent>;
};

/**
 * How rooms within a space are ordered in the per-user sidebar nav.
 * - `default`: canonical order from the `m.space.child` state events
 * - `custom`: user-defined manual order, persisted in `RoomOrderContent.orders`
 */
export type RoomSortMode = 'default' | 'custom';

type StoredRoomSortMode = RoomSortMode | 'alpha' | 'activity';

/**
 * Per-user room ordering, synced across devices via account data.
 * `sortModes` maps a root space roomId to the selected sort mode for that space.
 * `orders` maps a parent space roomId to the ordered list of child roomIds,
 * used only while that parent's section is in `custom` sort mode.
 */
export type RoomOrderContent = {
  sortModes?: Record<string, StoredRoomSortMode>;
  orders?: Record<string, string[]>;
};
