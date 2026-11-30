import { atomFamily } from 'jotai-family';
import { IContent } from 'matrix-js-sdk';
import { createListAtom } from '../list';
import type { ReadyTile } from './composerTiles';
import type { IReplyDraft } from './roomInputDrafts';

/**
 * A send of files that left the composer while its uploads are still going. The room's timeline
 * shows it until the messages are sent; the upload atom of each file holds the file's progress.
 */
export type PendingSend = {
  id: string;
  tiles: ReadyTile[];
  caption: IContent | undefined;
  replyDraft: IReplyDraft | undefined;
  /** When the send was made, for the time shown beside it. */
  ts: number;
  /** Set when the send is stuck for a reason other than a failed upload, e.g. content that cannot be built. */
  failure: string | undefined;
};

export const roomIdToPendingSendsAtomFamily = atomFamily<
  string,
  ReturnType<typeof createListAtom<PendingSend>>
>(() => createListAtom<PendingSend>());

let lastPendingSendId = 0;
export const createPendingSendId = (): string => {
  lastPendingSendId += 1;
  return `pending-send-${lastPendingSendId}`;
};
