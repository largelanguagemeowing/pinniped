import React from 'react';
import { act, create } from 'react-test-renderer';
import { createClient, EventType, MatrixEvent, MatrixEventEvent } from 'matrix-js-sdk';
import { describe, expect, it } from 'vitest';
import { useHighlightForUser } from '../../src/app/hooks/useHighlightForUser';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ME = '@me:x';

const setup = () => {
  const mx = createClient({ baseUrl: 'https://x.invalid', userId: ME, accessToken: 't' });
  mx.setPushRules({
    global: {
      override: [
        {
          rule_id: '.m.rule.is_user_mention',
          default: true,
          enabled: true,
          conditions: [
            { kind: 'event_property_contains', key: 'content.m\\.mentions.user_ids', value: ME },
          ],
          actions: ['notify', { set_tweak: 'highlight' }],
        },
      ],
      underride: [
        {
          rule_id: '.m.rule.encrypted',
          default: true,
          enabled: true,
          conditions: [{ kind: 'event_match', key: 'type', pattern: 'm.room.encrypted' }],
          actions: ['notify'],
        },
      ],
    },
  } as never);
  const event = new MatrixEvent({
    event_id: '$a',
    room_id: '!r:x',
    sender: '@other:x',
    type: EventType.RoomMessageEncrypted,
    content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'x' },
    origin_server_ts: 1,
  });
  const decrypt = () => {
    // what the SDK does when decryption succeeds, minus the crypto
    (event as unknown as { setClearData: (r: unknown) => void }).setClearData({
      clearEvent: {
        type: EventType.RoomMessage,
        content: { msgtype: 'm.text', body: 'hi', 'm.mentions': { user_ids: [ME] } },
      },
    });
    event.emit(MatrixEventEvent.Decrypted, event);
  };
  return { mx, event, decrypt };
};

describe('useHighlightForUser', () => {
  it('highlights an encrypted mention once it is decrypted, without another render trigger', () => {
    const { mx, event, decrypt } = setup();
    const seen: boolean[] = [];
    const Probe = () => {
      seen.push(useHighlightForUser(mx, event));
      return null;
    };
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Probe />);
    });
    expect(seen.at(-1)).toBe(false);

    act(decrypt);
    expect(seen.at(-1)).toBe(true);
    act(() => tree.unmount());
  });

  it('stops listening on unmount', () => {
    const { mx, event } = setup();
    const Probe = () => {
      useHighlightForUser(mx, event);
      return null;
    };
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Probe />);
    });
    expect(event.listenerCount(MatrixEventEvent.Decrypted)).toBe(1);
    act(() => tree.unmount());
    expect(event.listenerCount(MatrixEventEvent.Decrypted)).toBe(0);
  });
});
