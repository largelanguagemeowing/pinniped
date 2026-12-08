import { describe, expect, it } from 'vitest';
import { MatrixClient, MatrixEvent, Room } from 'matrix-js-sdk';
import {
  getGlobalImagePacks,
  getRoomImagePack,
  getRoomImagePacks,
  ImagePack,
  ImageUsage,
  PackAddress,
  toShortcode,
  updateGlobalPackList,
} from '../../src/app/plugins/custom-emoji';

let eventCount = 0;
const packEvent = (
  roomId: string,
  type: string,
  stateKey: string,
  content: Record<string, unknown>
) => {
  eventCount += 1;
  return new MatrixEvent({
    type,
    state_key: stateKey,
    room_id: roomId,
    event_id: `$pack${eventCount}`,
    sender: '@admin:hs',
    content,
  });
};

const fakeRoom = (roomId: string, events: MatrixEvent[]) =>
  ({
    roomId,
    getLiveTimeline: () => ({
      getState: () => ({
        getStateEvents: (type: string) => events.filter((event) => event.getType() === type),
      }),
    }),
  }) as unknown as Room;

const fakeClient = (rooms: Room[], accountData: Record<string, unknown>) =>
  ({
    getRoom: (roomId: string) => rooms.find((room) => room.roomId === roomId) ?? null,
    getAccountData: (type: string) =>
      type in accountData ? { getContent: () => accountData[type] } : undefined,
  }) as unknown as MatrixClient;

const image = (url: string, usage?: ImageUsage[]) => ({ url, usage });

describe('room image packs', () => {
  const room = fakeRoom('!r:hs', [
    packEvent('!r:hs', 'm.room.image_pack', 'spec', {
      images: { cat: image('mxc://hs/cat') },
      pack: { display_name: 'Spec cats' },
    }),
    packEvent('!r:hs', 'im.ponies.room_emotes', 'old', {
      images: { dog: image('mxc://hs/dog') },
      pack: { display_name: 'Unstable dogs' },
    }),
    packEvent('!r:hs', 'm.room.image_pack', 'both', { pack: { display_name: 'Spec both' } }),
    packEvent('!r:hs', 'im.ponies.room_emotes', 'both', { pack: { display_name: 'Old both' } }),
    packEvent('!r:hs', 'm.room.image_pack', 'moved', {}),
    packEvent('!r:hs', 'im.ponies.room_emotes', 'moved', { pack: { display_name: 'Old moved' } }),
  ]);

  const names = () =>
    Object.fromEntries(
      getRoomImagePacks(room).map((pack) => [pack.address?.stateKey, pack.meta.name])
    );

  it('reads spec packs and unstable packs side by side', () => {
    expect(names()).toMatchObject({ spec: 'Spec cats', old: 'Unstable dogs' });
  });

  it('reads an unstable pack as a pack at the same address as a spec one', () => {
    const old = getRoomImagePacks(room).find((pack) => pack.address?.stateKey === 'old');
    expect(old?.address).toEqual(new PackAddress('!r:hs', 'old'));
  });

  it('prefers the spec event when both hold a pack under one state key', () => {
    expect(names().both).toBe('Spec both');
  });

  it('falls back to the unstable event while the spec event is empty', () => {
    expect(names().moved).toBe('Old moved');
  });

  it('finds a pack by its address whichever event holds it', () => {
    expect(getRoomImagePack(room, new PackAddress('!r:hs', 'old'))?.meta.name).toBe(
      'Unstable dogs'
    );
    expect(getRoomImagePack(room, new PackAddress('!r:hs', 'none'))).toBeUndefined();
  });

  it('uses the usage of the pack for every image', () => {
    const content = {
      images: { sticky: { url: 'mxc://hs/s', usage: [ImageUsage.Sticker] } },
      pack: { usage: [ImageUsage.Emoticon] },
    };
    ['m.room.image_pack', 'im.ponies.room_emotes'].forEach((type) => {
      const pack = ImagePack.fromMatrixEvent('a', packEvent('!r:hs', type, 'x', content));
      expect(pack.getImages(ImageUsage.Emoticon).map((img) => img.shortcode)).toEqual(['sticky']);
      expect(pack.getImages(ImageUsage.Sticker)).toEqual([]);
      expect(pack.images.collection.get('sticky')?.content).not.toHaveProperty('usage');
    });
  });
});

describe('global image packs', () => {
  const room = fakeRoom('!r:hs', [
    packEvent('!r:hs', 'm.room.image_pack', 'shared', { images: { a: image('mxc://hs/a') } }),
    packEvent('!r:hs', 'im.ponies.room_emotes', 'shared', { images: { b: image('mxc://hs/b') } }),
    packEvent('!r:hs', 'im.ponies.room_emotes', 'old', { images: { d: image('mxc://hs/d') } }),
    packEvent('!r:hs', 'm.room.image_pack', '__proto__', { images: { c: image('mxc://hs/c') } }),
  ]);

  const globalShortcodes = (accountData: Record<string, unknown>) =>
    getGlobalImagePacks(fakeClient([room], accountData)).flatMap((pack) =>
      Array.from(pack.images.collection.keys())
    );

  it('resolves each listed pack to its spec event', () => {
    expect(
      globalShortcodes({ 'm.image_pack.rooms': { rooms: { '!r:hs': { shared: {} } } } })
    ).toEqual(['a']);
  });

  it('resolves a listed pack that only exists as an unstable event', () => {
    expect(globalShortcodes({ 'm.image_pack.rooms': { rooms: { '!r:hs': { old: {} } } } })).toEqual(
      ['d']
    );
  });

  it('ignores the unstable list', () => {
    expect(
      globalShortcodes({ 'im.ponies.emote_rooms': { rooms: { '!r:hs': { shared: {} } } } })
    ).toEqual([]);
  });

  it('skips unknown rooms and malformed lists', () => {
    expect(
      globalShortcodes({ 'm.image_pack.rooms': { rooms: { '!gone:hs': { shared: {} } } } })
    ).toEqual([]);
    expect(globalShortcodes({ 'm.image_pack.rooms': { rooms: null } })).toEqual([]);
    expect(globalShortcodes({ 'm.image_pack.rooms': { rooms: { '!r:hs': null } } })).toEqual([]);
  });

  it('does not treat an inherited property as an enabled pack', () => {
    expect(globalShortcodes({ 'm.image_pack.rooms': { rooms: { '!r:hs': {} } } })).toEqual([]);
  });
});

describe('updateGlobalPackList', () => {
  const at = (roomId: string, stateKey: string) => new PackAddress(roomId, stateKey);

  it('adds packs and keeps the reserved per-pack objects', () => {
    const content = { rooms: { '!a:hs': { one: { future: 1 } } } };
    expect(updateGlobalPackList(content, [at('!a:hs', 'one'), at('!b:hs', '')], [])).toEqual({
      rooms: { '!a:hs': { one: { future: 1 } }, '!b:hs': { '': {} } },
    });
  });

  it('removes packs and the rooms it empties, but not other empty rooms', () => {
    const content = { rooms: { '!a:hs': { one: {} }, '!b:hs': {} }, other: true };
    expect(updateGlobalPackList(content, [], [at('!a:hs', 'one'), at('!c:hs', 'x')])).toEqual({
      rooms: { '!b:hs': {} },
      other: true,
    });
  });

  it('does not change its input', () => {
    const content = { rooms: { '!a:hs': { one: {} } } };
    updateGlobalPackList(content, [at('!a:hs', 'two')], [at('!a:hs', 'one')]);
    expect(content).toEqual({ rooms: { '!a:hs': { one: {} } } });
  });

  it('starts a list from empty content', () => {
    expect(updateGlobalPackList({}, [at('!a:hs', '')], [])).toEqual({
      rooms: { '!a:hs': { '': {} } },
    });
  });
});

describe('toShortcode', () => {
  it('maps names onto the shortcode grammar', () => {
    expect(toShortcode('cat_wave-2')).toBe('cat_wave-2');
    expect(toShortcode('my cat.wave')).toBe('my-cat-wave');
    expect(toShortcode('Katze 🐱: süß')).toBe('Katze-s-');
    expect(toShortcode('x'.repeat(150))).toHaveLength(100);
  });
});
