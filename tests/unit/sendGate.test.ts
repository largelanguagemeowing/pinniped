import { describe, expect, it } from 'vitest';
import { describeSendGate, getSendGate } from '../../src/app/features/room/sendGate';
import {
  ComposerTileStatus,
  ReadyTile,
  TComposerTile,
  createTileId,
} from '../../src/app/state/room/composerTiles';

const ready = (name: string): ReadyTile => {
  const file = new File(['x'], name);
  return {
    id: createTileId(),
    status: ComposerTileStatus.Ready,
    item: { file, originalFile: file, encInfo: undefined, metadata: { markedAsSpoiler: false } },
  };
};
const preparing = (): TComposerTile => ({
  id: createTileId(),
  status: ComposerTileStatus.Preparing,
  name: 'p',
  size: 1,
  encrypting: false,
});
const failedTile = (): TComposerTile => ({
  id: createTileId(),
  status: ComposerTileStatus.Failed,
  name: 'big',
  size: 2,
  failure: { kind: 'too-large', size: 2, limit: 1 },
});

describe('getSendGate', () => {
  it('is open with no files and with files that are ready, whatever their uploads do', () => {
    expect(getSendGate([]).kind).toBe('ready');
    expect(getSendGate([ready('a'), ready('b')]).kind).toBe('ready');
  });

  it('waits while a file is still being prepared', () => {
    const gate = getSendGate([ready('a'), preparing(), preparing()]);
    expect(gate).toEqual({ kind: 'preparing', count: 2 });
    expect(describeSendGate(gate)).toMatch(/2 files/);
  });

  it('is open when some files could not be prepared but one is ready', () => {
    expect(getSendGate([failedTile(), ready('a')]).kind).toBe('ready');
  });

  it('has nothing to send when no file is ready', () => {
    const gate = getSendGate([failedTile()]);
    expect(gate.kind).toBe('nothing-ready');
    expect(describeSendGate(gate)).toBeDefined();
  });

  it('says nothing when it is open', () => {
    expect(describeSendGate(getSendGate([ready('a')]))).toBeUndefined();
  });
});
