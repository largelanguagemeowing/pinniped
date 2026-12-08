import {
  parseMatrixToRoom,
  parseMatrixToRoomEvent,
  parseMatrixToUser,
  testMatrixTo,
} from './matrix-to';
import { MatrixLink } from '../../types/matrix/link';
import { parseMatrixUri, testMatrixUri } from './matrix-uri';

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
