// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { Room } from 'matrix-js-sdk';
import { replyPreviewText } from '../../src/app/utils/replyPreview';

const roomWith = (names: Record<string, string>): Room =>
  ({
    getMember: (userId: string) => (userId in names ? { rawDisplayName: names[userId] } : null),
  }) as unknown as Room;

const mention = (userId: string, text: string) =>
  `<a href="https://matrix.to/#/${userId}">${text}</a>`;

describe('replyPreviewText', () => {
  const room = roomWith({ '@alice:example.org': 'Alice' });

  it('names a mention by the room member display name', () => {
    const html = `hi ${mention('@alice:example.org', '@alice:example.org')}, welcome`;
    expect(replyPreviewText(room, 'hi @alice:example.org, welcome', html)).toBe(
      'hi @Alice, welcome'
    );
  });

  it('names a mention of someone outside the room by their local part', () => {
    const html = mention('@bob:example.org', '@bob:example.org');
    expect(replyPreviewText(room, '@bob:example.org', html)).toBe('@bob');
  });

  it('leaves a user ID typed as text alone', () => {
    expect(replyPreviewText(room, 'ask @alice:example.org', undefined)).toBe(
      'ask @alice:example.org'
    );
  });

  it('shows formatting as plain text on one line', () => {
    const html = '<b>one</b><br/>two <img alt=":smile:" src="mxc://x/y"/>';
    expect(replyPreviewText(room, 'one\ntwo :smile:', html)).toBe('one two :smile:');
  });

  it('drops the reply fallback of the replied-to message', () => {
    const html = '<mx-reply><blockquote>quoted</blockquote></mx-reply>answer';
    expect(replyPreviewText(room, '> <@a:b> quoted\n\nanswer', html)).toBe('answer');
    expect(replyPreviewText(room, '> <@a:b> quoted\n\nanswer', undefined)).toBe('answer');
  });
});
