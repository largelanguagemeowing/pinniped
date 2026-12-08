import {
  parseMatrixToRoom,
  parseMatrixToRoomEvent,
  parseMatrixToUser,
  testMatrixTo,
} from './matrix-to';
import { MatrixUriTarget, parseMatrixUri, testMatrixUri } from './matrix-uri';

// a link to a user, room or event, written as a matrix.to URL or a matrix: URI
export type MatrixLink = MatrixUriTarget;

export const testMatrixLink = (href: string): boolean => testMatrixTo(href) || testMatrixUri(href);

export const parseMatrixLink = (href: string): MatrixLink | undefined => {
  if (testMatrixUri(href)) return parseMatrixUri(href);

  const userId = parseMatrixToUser(href);
  if (userId) return { type: 'user', userId };
  const room = parseMatrixToRoom(href);
  if (room) return { type: 'room', ...room };
  const event = parseMatrixToRoomEvent(href);
  if (event) return { type: 'event', ...event };
  return undefined;
};
