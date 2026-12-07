import type { Room } from 'matrix-js-sdk';
import { parseMatrixToUser } from '../plugins/matrix-to';
import { getMxIdLocalPart } from './matrix';
import { getMemberDisplayName, trimReplyFromBody, trimReplyFromFormattedBody } from './room';

const textOf = (room: Room, node: Node): string => {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  if (!(node instanceof Element)) return '';
  if (node.tagName === 'BR') return ' ';
  if (node.tagName === 'IMG') return node.getAttribute('alt') ?? '';
  if (node.tagName === 'A') {
    const userId = parseMatrixToUser(node.getAttribute('href') ?? '');
    // a mention reads as the timeline shows it
    if (userId) return `@${getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId)}`;
  }
  return Array.from(node.childNodes, (child) => textOf(room, child)).join('');
};

/**
 * The one line of text a reply preview shows for a message: its formatted body as plain text with
 * mentions named by their room's current display names, or its body when it has none.
 */
export const replyPreviewText = (room: Room, body: string, formattedBody: unknown): string => {
  if (typeof formattedBody !== 'string') return trimReplyFromBody(body);
  const html = new DOMParser().parseFromString(
    trimReplyFromFormattedBody(formattedBody),
    'text/html'
  );
  return textOf(room, html.body);
};
