import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from 'jotai';
import { IContent, MatrixClient } from 'matrix-js-sdk';
import {
  PendingSendContext,
  cancelPendingSend,
  removePendingFile,
  retryPendingSend,
  runPendingSend,
} from '../../src/app/features/room/pendingSend';
import { PendingSend, roomIdToPendingSendsAtomFamily } from '../../src/app/state/room/pendingSends';
import {
  ComposerTileStatus,
  ReadyTile,
  createTileId,
} from '../../src/app/state/room/composerTiles';
import { roomUploadAtomFamily } from '../../src/app/state/room/roomInputDrafts';
import { startItemUpload } from '../../src/app/state/room/uploadRunner';
import { UploadStatus } from '../../src/app/state/upload';
import { UploadFailure } from '../../src/app/utils/uploadFailure';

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

const roomId = '!room:example.org';
let store: ReturnType<typeof createStore>;
let sent: IContent[];
let cancelUpload: ReturnType<typeof vi.fn>;
let ctx: PendingSendContext;

const tile = (name: string): ReadyTile => {
  const file = new File(['xxxx'], name, { type: 'text/plain' });
  return {
    id: createTileId(),
    status: ComposerTileStatus.Ready,
    item: { file, originalFile: file, encInfo: undefined, metadata: { markedAsSpoiler: false } },
  };
};

const pendingList = () => store.get(roomIdToPendingSendsAtomFamily(roomId));
const upload = (t: ReadyTile) => uploads.started.find((u) => u.file === t.item.file)!;
const uploadStatus = (t: ReadyTile) => store.get(roomUploadAtomFamily(t.item.file)).status;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** What the composer does on send: files go to the pending list and the runner starts. */
const send = (
  tiles: ReadyTile[],
  caption?: IContent
): { pending: PendingSend; done: Promise<void> } => {
  const pending: PendingSend = {
    id: `p-${Math.random()}`,
    tiles,
    caption,
    replyDraft: undefined,
    ts: 0,
    failure: undefined,
  };
  store.set(roomIdToPendingSendsAtomFamily(roomId), { type: 'PUT', item: pending });
  return { pending, done: runPendingSend(ctx, pending.id) };
};

beforeEach(() => {
  uploads.started.length = 0;
  sent = [];
  cancelUpload = vi.fn();
  store = createStore();
  ctx = {
    mx: {
      cancelUpload,
      sendMessage: async (_roomId: string, content: IContent) => {
        sent.push(content);
        return { event_id: '$e' };
      },
    } as unknown as MatrixClient,
    store,
    roomId,
    buildContent: async (item, mxc) => ({ msgtype: 'm.file', body: item.file.name, url: mxc }),
  };
});

describe('a file upload started ahead of the send', () => {
  it('starts once, and again only after it failed', () => {
    const a = tile('a');
    startItemUpload(ctx.mx, store, a.item);
    startItemUpload(ctx.mx, store, a.item);
    expect(uploads.started).toHaveLength(1);

    upload(a).fail('connection lost');
    expect(uploadStatus(a)).toBe(UploadStatus.Error);
    startItemUpload(ctx.mx, store, a.item);
    expect(uploads.started).toHaveLength(2);
  });

  it('is not repeated by the send that finds it already under way', async () => {
    const a = tile('a');
    startItemUpload(ctx.mx, store, a.item);
    const { done } = send([a]);
    upload(a).succeed('mxc://hs/a');
    await done;
    expect(uploads.started).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });
});

describe('runPendingSend', () => {
  it('sends nothing until every file is up, then the caption goes with the first file', async () => {
    const [a, b] = [tile('a'), tile('b')];
    const { done } = send([a, b], { msgtype: 'm.text', body: 'look' });
    await flush();
    expect(pendingList()).toHaveLength(1);

    upload(a).succeed('mxc://hs/a');
    await flush();
    expect(sent).toHaveLength(0);

    upload(b).succeed('mxc://hs/b');
    await done;
    expect(sent.map((c) => c.url)).toEqual(['mxc://hs/a', 'mxc://hs/b']);
    expect(sent[0].body).toBe('look');
    expect(pendingList()).toHaveLength(0);
  });

  it('stays in the list with the failed file until it is retried', async () => {
    const [a, b] = [tile('a'), tile('b')];
    const { pending, done } = send([a, b]);
    upload(a).succeed('mxc://hs/a');
    upload(b).fail('connection lost');
    await done;
    expect(sent).toHaveLength(0);
    expect(pendingList()).toHaveLength(1);

    retryPendingSend(ctx, pending.id);
    // only the failed file starts again
    expect(uploads.started.map((u) => u.file.name)).toEqual(['a', 'b', 'b']);
    uploads.started[2].succeed('mxc://hs/b');
    await flush();
    expect(sent.map((c) => c.url)).toEqual(['mxc://hs/a', 'mxc://hs/b']);
    expect(pendingList()).toHaveLength(0);
  });

  it('picks up a file retried while the others are still on their way', async () => {
    const [a, b] = [tile('a'), tile('b')];
    const { pending, done } = send([a, b]);
    upload(a).fail('connection lost');
    await flush();

    retryPendingSend(ctx, pending.id);
    uploads.started.filter((u) => u.file === a.item.file)[1]?.succeed('mxc://hs/a');
    upload(b).succeed('mxc://hs/b');
    await done;
    expect(sent).toHaveLength(2);
  });

  it('sends the other files when one is removed meanwhile', async () => {
    const [a, b] = [tile('a'), tile('b')];
    const { pending, done } = send([a, b]);
    upload(a).succeed('mxc://hs/a');
    await flush();

    removePendingFile(ctx, pending.id, b);
    await done;
    expect(sent.map((c) => c.url)).toEqual(['mxc://hs/a']);
    expect(cancelUpload).toHaveBeenCalledTimes(1);
  });

  it('keeps the caption as a message when its only file is removed', async () => {
    const a = tile('a');
    const { pending, done } = send([a], { msgtype: 'm.text', body: 'never mind the file' });
    removePendingFile(ctx, pending.id, a);
    await done;
    expect(sent).toEqual([{ msgtype: 'm.text', body: 'never mind the file' }]);
  });

  it('is gone with its last file when it has no caption', async () => {
    const a = tile('a');
    const { pending, done } = send([a]);
    removePendingFile(ctx, pending.id, a);
    await done;
    expect(sent).toHaveLength(0);
    expect(pendingList()).toHaveLength(0);
  });

  it('cancelling the send aborts its uploads and sends nothing', async () => {
    const [a, b] = [tile('a'), tile('b')];
    const { pending, done } = send([a, b], { msgtype: 'm.text', body: 'x' });
    await flush();
    cancelPendingSend(ctx, pending.id);
    await done;
    expect(cancelUpload).toHaveBeenCalledTimes(2);
    expect(sent).toHaveLength(0);
    expect(pendingList()).toHaveLength(0);
  });

  it('reports a file whose message cannot be built, and keeps the send for a retry', async () => {
    const a = tile('a');
    ctx.buildContent = async () => {
      throw new Error('bad image');
    };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { done } = send([a]);
    upload(a).succeed('mxc://hs/a');
    await done;
    expect(sent).toHaveLength(0);
    expect(pendingList()[0].failure).toMatch(/a.*bad image/);
  });

  it('does not run one send twice', async () => {
    const a = tile('a');
    const { pending, done } = send([a]);
    await runPendingSend(ctx, pending.id);
    upload(a).succeed('mxc://hs/a');
    await done;
    expect(sent).toHaveLength(1);
  });
});
