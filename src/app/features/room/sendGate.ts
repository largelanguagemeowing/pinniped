import { ComposerTileStatus, TComposerTile } from '../../state/room/composerTiles';

/**
 * Whether the composer can send its files now. Uploads do not hold a send back: they run from
 * the moment a file is ready and a send that comes first waits for them in the timeline. Only a
 * file that is still being prepared does, since there is nothing to upload yet.
 */
export type SendGate =
  | { kind: 'ready' }
  | { kind: 'preparing'; count: number }
  /** Files are in the composer but none can be sent; they must be removed. */
  | { kind: 'nothing-ready' };

export const getSendGate = (tiles: TComposerTile[]): SendGate => {
  if (tiles.length === 0) return { kind: 'ready' };

  const preparing = tiles.filter((tile) => tile.status === ComposerTileStatus.Preparing).length;
  if (preparing > 0) return { kind: 'preparing', count: preparing };

  if (!tiles.some((tile) => tile.status === ComposerTileStatus.Ready)) {
    return { kind: 'nothing-ready' };
  }
  return { kind: 'ready' };
};

const files = (count: number) => (count === 1 ? '1 file' : `${count} files`);

/** Why the send waits, or undefined when it does not. */
export const describeSendGate = (gate: SendGate): string | undefined => {
  switch (gate.kind) {
    case 'preparing':
      return `Preparing ${files(gate.count)}, then it can be sent.`;
    case 'nothing-ready':
      return 'No file can be sent. Remove the failed files.';
    default:
      return undefined;
  }
};
