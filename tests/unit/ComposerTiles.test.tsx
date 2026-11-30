// @vitest-environment jsdom
import React, { useState } from 'react';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';
import { createStore, Provider } from 'jotai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComposerTiles } from '../../src/app/components/upload-card';
import {
  ComposerTileStatus,
  TComposerTile,
  createTileId,
} from '../../src/app/state/room/composerTiles';
import { roomUploadAtomFamily } from '../../src/app/state/room/roomInputDrafts';
import { UploadFailure } from '../../src/app/utils/uploadFailure';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// style modules are built by a bundler plugin; any class name will do here
const anyStyle = vi.hoisted(
  () => () =>
    new Proxy({}, { has: () => true, get: (_t, key) => (key === 'then' ? undefined : () => 'c') })
);
vi.mock('../../src/app/components/upload-card/UploadCard.css', anyStyle);

vi.mock('../../src/app/hooks/useMatrixClient', () => ({ useMatrixClient: () => ({}) }));

type FakeUpload = {
  file: File;
  progress: (loaded: number) => void;
  succeed: (mxc: string) => void;
  fail: (message: string) => void;
};
const uploads = vi.hoisted(() => ({ started: [] as FakeUpload[] }));
vi.mock('../../src/app/utils/matrix', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/app/utils/matrix')>()),
  uploadContent: async (
    _mx: unknown,
    file: File,
    options: {
      onPromise?: (p: Promise<unknown>) => void;
      onProgress?: (p: { loaded: number; total: number }) => void;
      onSuccess: (mxc: string) => void;
      onError: (e: unknown) => void;
    }
  ) => {
    options.onPromise?.(new Promise(() => undefined));
    uploads.started.push({
      file,
      progress: (loaded) => options.onProgress?.({ loaded, total: file.size }),
      succeed: options.onSuccess,
      fail: (message) => options.onError({ message }),
    });
  },
}));

const readyTile = (name: string): TComposerTile => {
  const file = new File(['xxxx'], name, { type: 'text/plain' });
  return {
    id: createTileId(),
    status: ComposerTileStatus.Ready,
    item: {
      file,
      originalFile: file,
      encInfo: undefined,
      metadata: { markedAsSpoiler: false },
    },
  };
};

let removeTile: (tile: TComposerTile) => void = () => undefined;
function Host({ initial }: { initial: TComposerTile[] }) {
  const [tiles, setTiles] = useState(initial);
  removeTile = (tile) => setTiles((current) => current.filter((t) => t !== tile));
  return <ComposerTiles tiles={tiles} setMetadata={() => undefined} onRemove={removeTile} />;
}

const mounted: ReactTestRenderer[] = [];
const store = createStore();
const mount = (tiles: TComposerTile[]): ReactTestRenderer => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      <Provider store={store}>
        <Host initial={tiles} />
      </Provider>
    );
  });
  mounted.push(renderer);
  return renderer;
};

const buttons = (renderer: ReactTestRenderer, label: string): ReactTestInstance[] =>
  renderer.root.findAll((node) => node.type === 'button' && node.props['aria-label'] === label);

const startedNames = () => uploads.started.map((u) => u.file.name);

beforeEach(() => {
  uploads.started.length = 0;
});

afterEach(() => {
  act(() => mounted.splice(0).forEach((renderer) => renderer.unmount()));
});

const fileOf = (tile: TComposerTile) =>
  (tile.status === ComposerTileStatus.Ready ? tile.item.file : undefined)!;
const failUpload = (tile: TComposerTile) =>
  store.set(roomUploadAtomFamily(fileOf(tile)), {
    error: { message: 'connection lost' } as UploadFailure,
  });

describe('ComposerTiles', () => {
  it('starts no upload itself: that happens when a file is ready, not when its tile is shown', () => {
    mount([readyTile('a'), readyTile('b')]);
    expect(uploads.started).toHaveLength(0);
  });

  it('shows no progress for a file that is on its way', () => {
    const tile = readyTile('a');
    const renderer = mount([tile]);
    act(() => {
      store.set(roomUploadAtomFamily(fileOf(tile)), { promise: new Promise(() => undefined) });
      store.set(roomUploadAtomFamily(fileOf(tile)), { progress: { loaded: 1, total: 4 } });
    });
    expect(renderer.root.findAll((node) => node.children.includes('25%'))).toHaveLength(0);
    expect(buttons(renderer, 'Retry Upload')).toHaveLength(0);
  });

  it('removes only the tile asked for', () => {
    const tiles = [readyTile('a'), readyTile('b'), readyTile('c')];
    const renderer = mount(tiles);
    expect(buttons(renderer, 'Remove File')).toHaveLength(3);

    act(() => {
      removeTile(tiles[2]);
    });
    expect(buttons(renderer, 'Remove File')).toHaveLength(2);
  });

  it('keeps an upload that failed retryable and removable', () => {
    const tiles = [readyTile('a'), readyTile('b')];
    const renderer = mount(tiles);

    act(() => failUpload(tiles[0]));
    const retry = buttons(renderer, 'Retry Upload');
    expect(retry).toHaveLength(1);
    expect(buttons(renderer, 'Remove File')).toHaveLength(2);

    act(() => {
      retry[0].props.onClick();
    });
    // only the failed file starts again
    expect(startedNames()).toEqual(['a']);
  });

  it('marks a failed tile so its controls stay visible without hover', () => {
    const tiles = [readyTile('a'), readyTile('b')];
    const renderer = mount(tiles);
    const failedMarks = () =>
      renderer.root.findAll((node) => node.type === 'div' && node.props['data-failed'] === true);
    expect(failedMarks()).toHaveLength(0);

    act(() => failUpload(tiles[0]));
    expect(failedMarks()).toHaveLength(1);
  });

  it('offers no retry for a file that never reached an upload, but still a removal', () => {
    const tiles: TComposerTile[] = [
      {
        id: createTileId(),
        status: ComposerTileStatus.Failed,
        name: 'big.bin',
        size: 11,
        failure: { kind: 'too-large', size: 11, limit: 10 },
      },
      {
        id: createTileId(),
        status: ComposerTileStatus.Preparing,
        name: 'slow.bin',
        size: 5,
        encrypting: true,
      },
    ];
    const renderer = mount(tiles);
    expect(uploads.started).toHaveLength(0);
    expect(buttons(renderer, 'Retry Upload')).toHaveLength(0);
    expect(buttons(renderer, 'Remove File')).toHaveLength(2);
    expect(renderer.root.findAll((node) => node.props.role === 'alert')).not.toHaveLength(0);
  });
});
