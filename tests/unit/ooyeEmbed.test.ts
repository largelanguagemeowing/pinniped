import { EventType, MatrixEvent } from 'matrix-js-sdk';
import { describe, expect, it } from 'vitest';
import { isOoyeEmbed } from '../../src/app/utils/ooye';
import { hidesBridgedEmbeds, isEventHidden } from '../../src/app/features/room/eventVisibility';

// a link card as the bridge posts it
const card = {
  body: '| ## Elliot Williams https://hackaday.com/author/hexagon5un/\n| \n| 📸 https://hackaday.com/wp-content/uploads/a.jpeg\n| via Hackaday https://hackaday.com/',
  format: 'org.matrix.custom.html',
  formatted_body:
    '<blockquote><p><strong><a href="https://hackaday.com/author/hexagon5un/">Elliot Williams</a></strong></p><sub><a href="https://hackaday.com/">Hackaday</a></sub></blockquote>',
  'm.mentions': {},
  msgtype: 'm.notice',
};

describe('isOoyeEmbed', () => {
  it('recognises a link card', () => {
    expect(isOoyeEmbed(card)).toBe(true);
  });

  it('recognises a GIF card', () => {
    expect(
      isOoyeEmbed({
        msgtype: 'm.notice',
        body: '| ## Cat https://tenor.com/view/cat\n| \n| 🎞️ https://media.tenor.com/a/cat.mp4',
        formatted_body:
          '<blockquote><p><strong><a href="https://tenor.com/view/cat">Cat</a></strong></p></blockquote>',
      })
    ).toBe(true);
  });

  // the bridge puts a second embed image after the quote, and a second embed after the first
  it('recognises a card the bridge merged more content into', () => {
    expect(
      isOoyeEmbed({
        msgtype: 'm.notice',
        body: '| ## Clip https://getyarn.io/clip\n| \n| 🎞️ https://y.getyarn.io/a.mp4\n| via Yarn https://getyarn.io/\n| 📸 https://y.getyarn.io/a.gif',
        formatted_body:
          '<blockquote><p><strong><a href="https://getyarn.io/clip">Clip</a></strong></p><sub><a href="https://getyarn.io/">Yarn</a></sub></blockquote><p>📸 https://y.getyarn.io/a.gif</p>',
        'm.url_previews': [],
      })
    ).toBe(true);
  });

  it('recognises a card without m.url_previews, which the bridge leaves out when it is told to let servers preview', () => {
    expect(isOoyeEmbed(card)).toBe(true);
  });

  it.each([
    ['a text message', { ...card, msgtype: 'm.text' }],
    ['a notice quoted by hand', { ...card, body: '> quoted\n> text' }],
    ['a notice with one unquoted line', { ...card, body: `${card.body}\nplain line` }],
    ['a notice without HTML', { msgtype: 'm.notice', body: '| quoted' }],
    ['a notice whose quote prefix has no space', { ...card, body: '|quoted' }],
    [
      'a notice with HTML that does not start with the quote',
      { ...card, formatted_body: '<p>a</p><blockquote>b</blockquote>' },
    ],
    ['a notice with an HTML body that is no quote', { ...card, formatted_body: '<p>a</p>' }],
    ['no content', {}],
  ])('rejects %s', (_name, content) => {
    expect(isOoyeEmbed(content)).toBe(false);
  });
});

describe('hiding bridged embeds', () => {
  const opts = (hideBridgedEmbeds: boolean) => ({
    ignoredUsers: new Set<string>(),
    showHiddenEvents: false,
    hideMembershipEvents: false,
    hideNickAvatarEvents: false,
    hideBridgedEmbeds,
    hasRenderer: (type: string) => type === EventType.RoomMessage,
  });
  const event = (content: Record<string, unknown>) =>
    new MatrixEvent({
      type: EventType.RoomMessage,
      event_id: '$e',
      sender: '@_ooye_a:x',
      origin_server_ts: 1,
      content,
    });
  const videoCard = {
    msgtype: 'm.notice',
    body: '| ## Clip https://getyarn.io/clip\n| \n| 🎞️ https://y.getyarn.io/a.mp4?v=0',
    formatted_body: '<blockquote><p>🎞️ https://y.getyarn.io/a.mp4?v=0</p></blockquote>',
  };

  it('hides every link card, video ones included, only when hiding is on', () => {
    expect(isEventHidden(event(card), opts(true))).toBe(true);
    expect(isEventHidden(event(videoCard), opts(true))).toBe(true);
    expect(isEventHidden(event(card), opts(false))).toBe(false);
  });

  it('keeps other messages from the same sender', () => {
    expect(isEventHidden(event({ msgtype: 'm.text', body: 'hi' }), opts(true))).toBe(false);
    expect(isEventHidden(event({ ...card, msgtype: 'm.text' }), opts(true))).toBe(false);
  });
});

describe('hidesBridgedEmbeds', () => {
  it('hides on the setting, and wherever link previews show', () => {
    expect(hidesBridgedEmbeds(true, false)).toBe(true);
    expect(hidesBridgedEmbeds(false, true)).toBe(true);
    expect(hidesBridgedEmbeds(false, false)).toBe(false);
  });
});
