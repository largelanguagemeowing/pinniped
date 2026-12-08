import { describe, expect, it, vi } from 'vitest';
import { MatrixClient, MatrixEvent, Room } from 'matrix-js-sdk';
import { PackAddress, removeRoomPack, saveRoomPack } from '../../src/app/plugins/custom-emoji';

const stateEvent = (type: string, stateKey: string, content: Record<string, unknown>) =>
  new MatrixEvent({ type, state_key: stateKey, room_id: '!r:hs', event_id: '$e', content });

const setup = (existing: MatrixEvent[], failLegacyClear = false) => {
  const room = {
    roomId: '!r:hs',
    getLiveTimeline: () => ({
      getState: () => ({
        getStateEvents: (type: string, stateKey?: string) =>
          type && stateKey !== undefined
            ? (existing.find((e) => e.getType() === type && e.getStateKey() === stateKey) ?? null)
            : existing.filter((e) => e.getType() === type),
      }),
    }),
  } as unknown as Room;
  const sent: [string, Record<string, unknown>, string][] = [];
  const mx = {
    sendStateEvent: vi.fn(async (_room: string, type: string, content: never, key: string) => {
      if (failLegacyClear && type === 'im.ponies.room_emotes') throw new Error('forbidden');
      sent.push([type, content, key]);
      return { event_id: '$new' };
    }),
  } as unknown as MatrixClient;
  return { room, mx, sent };
};

const address = new PackAddress('!r:hs', 'cats');
const content = { pack: { display_name: 'Cats' }, images: {} };

describe('saveRoomPack', () => {
  it('writes the spec event only for a pack that has no unstable event', async () => {
    const { room, mx, sent } = setup([]);
    await saveRoomPack(mx, room, address, content);
    expect(sent).toEqual([['m.room.image_pack', content, 'cats']]);
  });

  it('moves a pack out of the unstable event', async () => {
    const { room, mx, sent } = setup([
      stateEvent('im.ponies.room_emotes', 'cats', { pack: { display_name: 'Old' } }),
    ]);
    await saveRoomPack(mx, room, address, content);
    expect(sent).toEqual([
      ['m.room.image_pack', content, 'cats'],
      ['im.ponies.room_emotes', {}, 'cats'],
    ]);
  });

  it('leaves an unstable event that is already empty alone', async () => {
    const { room, mx, sent } = setup([stateEvent('im.ponies.room_emotes', 'cats', {})]);
    await saveRoomPack(mx, room, address, content);
    expect(sent).toHaveLength(1);
  });

  it('still succeeds when the unstable event cannot be cleared', async () => {
    const { room, mx, sent } = setup(
      [stateEvent('im.ponies.room_emotes', 'cats', { pack: {} })],
      true
    );
    await expect(saveRoomPack(mx, room, address, content)).resolves.toBeUndefined();
    expect(sent).toEqual([['m.room.image_pack', content, 'cats']]);
  });
});

describe('removeRoomPack', () => {
  it('empties both events', async () => {
    const { room, mx, sent } = setup([stateEvent('im.ponies.room_emotes', 'cats', { pack: {} })]);
    await removeRoomPack(mx, room, address);
    expect(sent).toEqual([
      ['m.room.image_pack', {}, 'cats'],
      ['im.ponies.room_emotes', {}, 'cats'],
    ]);
  });

  it('reports a failure to empty the unstable event, which would bring the pack back', async () => {
    const { room, mx } = setup([stateEvent('im.ponies.room_emotes', 'cats', { pack: {} })], true);
    await expect(removeRoomPack(mx, room, address)).rejects.toThrow('forbidden');
  });
});

describe('a pack in the unstable event with content that is no pack', () => {
  it('counts as deleted, the same as for reading', async () => {
    const { room, mx, sent } = setup([stateEvent('im.ponies.room_emotes', 'cats', { future: 1 })]);
    await saveRoomPack(mx, room, address, content);
    expect(sent).toHaveLength(1);
  });
});
