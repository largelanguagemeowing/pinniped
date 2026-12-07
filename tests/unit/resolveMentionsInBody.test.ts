import { describe, expect, it } from 'vitest';
import { Room } from 'matrix-js-sdk';
import { resolveMentionsInBody } from '../../src/app/utils/room';

const roomWith = (names: Record<string, string>): Room =>
  ({
    getMember: (userId: string) => (userId in names ? { rawDisplayName: names[userId] } : null),
  }) as unknown as Room;

describe('resolveMentionsInBody', () => {
  it('shows a mentioned room member by display name', () => {
    const room = roomWith({ '@alice:example.org': 'Alice' });
    expect(resolveMentionsInBody(room, 'hi @alice:example.org, welcome')).toBe(
      'hi @Alice, welcome'
    );
  });

  it('keeps ids of people who are not in the room', () => {
    expect(resolveMentionsInBody(roomWith({}), 'ping @bob:example.org')).toBe(
      'ping @bob:example.org'
    );
  });

  it('keeps the id of a member without a display name', () => {
    const room = roomWith({ '@carol:example.org': '@carol:example.org' });
    expect(resolveMentionsInBody(room, '@carol:example.org')).toBe('@carol:example.org');
  });
});
