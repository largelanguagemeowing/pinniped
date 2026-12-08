// @vitest-environment jsdom
import React from 'react';
import { act, create } from 'react-test-renderer';
import { createStore, Provider } from 'jotai';
import { createClient, EventType, MatrixEvent, Room } from 'matrix-js-sdk';
import { describe, expect, it } from 'vitest';
import { useRoomLatestRenderedEvent } from '../../src/app/hooks/useRoomLatestRenderedEvent';
import { getSettings, settingsAtom, Settings } from '../../src/app/state/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ME = '@me:x';

const text = (id: string, ts: number) =>
  new MatrixEvent({
    event_id: id,
    sender: '@a:x',
    type: EventType.RoomMessage,
    content: { msgtype: 'm.text', body: id },
    origin_server_ts: ts,
    room_id: '!r:x',
  });

const linkCard = (id: string, ts: number) =>
  new MatrixEvent({
    event_id: id,
    sender: '@_ooye_a:x',
    type: EventType.RoomMessage,
    content: {
      msgtype: 'm.notice',
      body: '| ## Title https://a.org/x',
      formatted_body: '<blockquote><p>Title</p></blockquote>',
    },
    origin_server_ts: ts,
    room_id: '!r:x',
  });

const join = (id: string, ts: number) =>
  new MatrixEvent({
    event_id: id,
    sender: '@b:x',
    state_key: '@b:x',
    type: EventType.RoomMember,
    content: { membership: 'join' },
    origin_server_ts: ts,
    room_id: '!r:x',
  });

const latestId = (events: MatrixEvent[], settings: Partial<Settings>) => {
  const client = createClient({ baseUrl: 'https://x.invalid', userId: ME, accessToken: 't' });
  const room = new Room('!r:x', client, ME);
  room.addLiveEvents(events, { addToState: false } as never);
  const store = createStore();
  store.set(settingsAtom, { ...getSettings(), ...settings });

  let latest: MatrixEvent | undefined;
  function Probe() {
    latest = useRoomLatestRenderedEvent(room);
    return null;
  }
  act(() => {
    create(
      <Provider store={store}>
        <Probe />
      </Provider>
    );
  });
  return latest?.getId();
};

describe('useRoomLatestRenderedEvent', () => {
  const events = [text('$msg', 1), linkCard('$card', 2)];

  it('previews a link card only with link previews off', () => {
    expect(latestId(events, { urlPreview: false })).toBe('$card');
    expect(latestId(events, { urlPreview: true })).toBe('$msg');
  });

  it('skips a link card the setting hides, whatever the link previews do', () => {
    expect(latestId(events, { urlPreview: false, hideBridgedEmbeds: true })).toBe('$msg');
  });

  it('previews a membership change unless the setting hides it', () => {
    const withJoin = [text('$msg', 1), join('$join', 2)];
    expect(latestId(withJoin, { hideMembershipEvents: false })).toBe('$join');
    expect(latestId(withJoin, { hideMembershipEvents: true })).toBe('$msg');
  });
});
