// https://spec.matrix.org/latest/appendices/#matrix-uri-scheme
// identifiers carry no sigil in the path: matrix:u/alice:x.org, matrix:r/room:x.org,
// matrix:roomid/!id, optionally followed by /e/event; `via` repeats in the query
import type { MatrixToRoom, MatrixToRoomEvent } from './matrix-to';

const MATRIX_URI = /^matrix:/i;

export const testMatrixUri = (href: string): boolean => MATRIX_URI.test(href);

export type MatrixUriTarget =
  | { type: 'user'; userId: string }
  | ({ type: 'room' } & MatrixToRoom)
  | ({ type: 'event' } & MatrixToRoomEvent);

const decodeSegment = (segment: string): string | undefined => {
  try {
    const decoded = decodeURIComponent(segment);
    return decoded.length > 0 ? decoded : undefined;
  } catch {
    return undefined;
  }
};

const withSigil = (sigil: string, id: string): string => (id.startsWith(sigil) ? id : sigil + id);

const parseUrl = (href: string): URL | undefined => {
  try {
    return new URL(href);
  } catch {
    return undefined;
  }
};

const ROOM_SIGILS: Record<string, string> = { r: '#', roomid: '!' };

export const parseMatrixUri = (href: string): MatrixUriTarget | undefined => {
  if (!testMatrixUri(href)) return undefined;
  const url = parseUrl(href);
  // `matrix://host/...` is a URL with an authority; the scheme has none
  if (!url || url.protocol !== 'matrix:' || url.host !== '' || url.pathname.startsWith('/')) {
    return undefined;
  }

  const segments = url.pathname.split('/').map(decodeSegment);
  if (segments.some((segment) => segment === undefined)) return undefined;
  const [kind, id, eventMarker, eventId, ...rest] = segments as string[];
  if (rest.length > 0) return undefined;

  if (kind === 'u') {
    if (eventMarker !== undefined) return undefined;
    const userId = withSigil('@', id);
    return userId.includes(':') ? { type: 'user', userId } : undefined;
  }

  const sigil = ROOM_SIGILS[kind];
  if (sigil === undefined || id === undefined) return undefined;
  const roomIdOrAlias = withSigil(sigil, id);
  const viaList = url.searchParams.getAll('via');
  const viaServers = viaList.length === 0 ? undefined : viaList;

  if (eventMarker === undefined) return { type: 'room', roomIdOrAlias, viaServers };
  if (eventMarker !== 'e' || eventId === undefined) return undefined;
  return { type: 'event', roomIdOrAlias, eventId: withSigil('$', eventId), viaServers };
};
