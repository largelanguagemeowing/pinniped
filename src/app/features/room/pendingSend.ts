import { createStore } from 'jotai';
import { IContent, MatrixClient } from 'matrix-js-sdk';
import { UploadStatus } from '../../state/upload';
import { roomUploadAtomFamily, TUploadItem } from '../../state/room/roomInputDrafts';
import { PendingSend, roomIdToPendingSendsAtomFamily } from '../../state/room/pendingSends';
import { ReadyTile } from '../../state/room/composerTiles';
import { discardItemUpload, startItemUpload } from '../../state/room/uploadRunner';
import { randomStr } from '../../utils/common';
import { buildUploadContents } from './sendUploads';
import { getUploadMessages, sendRoomMessage } from './msgContent';

type Store = ReturnType<typeof createStore>;

export type PendingSendContext = {
  mx: MatrixClient;
  store: Store;
  roomId: string;
  buildContent: (item: TUploadItem, mxc: string) => Promise<IContent>;
};

const running = new Set<string>();

const getPending = ({ store, roomId }: PendingSendContext, id: string): PendingSend | undefined =>
  store.get(roomIdToPendingSendsAtomFamily(roomId)).find((pending) => pending.id === id);

const getUploads = (store: Store, tiles: ReadyTile[]) =>
  tiles.map((tile) => store.get(roomUploadAtomFamily(tile.item.file)));

const replacePending = (ctx: PendingSendContext, from: PendingSend, to: PendingSend) =>
  ctx.store.set(roomIdToPendingSendsAtomFamily(ctx.roomId), {
    type: 'REPLACE',
    item: from,
    replacement: to,
  });

/**
 * Resolves with the send once none of its files is still uploading, or with undefined when it was
 * removed meanwhile. It wakes on any change of the send or of its files, so a file that is
 * retried or removed while waiting is picked up.
 */
const untilUploadsSettled = async (
  ctx: PendingSendContext,
  id: string
): Promise<PendingSend | undefined> => {
  const { store, roomId } = ctx;
  for (;;) {
    const pending = getPending(ctx, id);
    if (!pending) return undefined;
    const busy = getUploads(store, pending.tiles).some(
      (upload) => upload.status === UploadStatus.Idle || upload.status === UploadStatus.Loading
    );
    if (!busy) return pending;
    await new Promise<void>((resolve) => {
      const unsubscribe = [
        roomIdToPendingSendsAtomFamily(roomId),
        ...pending.tiles.map((tile) => roomUploadAtomFamily(tile.item.file)),
      ].map((atom) =>
        store.sub(atom, () => {
          unsubscribe.forEach((off) => off());
          resolve();
        })
      );
    });
  }
};

/**
 * Sends a pending send's messages once all of its files are up, then removes it. A file that
 * failed to upload stops it where it is: the timeline shows the failure and `retryPendingSend`
 * picks it up again. Once the messages are handed to the client their own local echoes carry
 * any later failure.
 */
export const runPendingSend = async (ctx: PendingSendContext, id: string): Promise<void> => {
  if (running.has(id)) return;
  running.add(id);
  try {
    const { mx, store, roomId } = ctx;
    getPending(ctx, id)?.tiles.forEach((tile) => startItemUpload(mx, store, tile.item));

    const settled = await untilUploadsSettled(ctx, id);
    if (!settled) return;
    const uploads = getUploads(store, settled.tiles);
    if (uploads.some((upload) => upload.status !== UploadStatus.Success)) return;

    const { built, failed } = await buildUploadContents(
      uploads.flatMap((upload) => (upload.status === UploadStatus.Success ? [upload] : [])),
      settled.tiles,
      ctx.buildContent
    );
    const current = getPending(ctx, id);
    if (!current) return;
    if (failed.length > 0) {
      replacePending(ctx, current, {
        ...current,
        failure: `Could not send ${failed.map(({ name, message }) => `${name} (${message})`).join(', ')}.`,
      });
      return;
    }

    const outgoing = getUploadMessages({
      files: built.map(({ content }) => content),
      caption: current.caption,
      groupId: built.length > 1 ? randomStr(16) : undefined,
      replyDraft: current.replyDraft,
    });
    const sends = outgoing.map((content) => sendRoomMessage(mx, roomId, content));
    store.set(roomIdToPendingSendsAtomFamily(roomId), { type: 'DELETE', item: current });
    current.tiles.forEach((tile) => roomUploadAtomFamily.remove(tile.item.file));
    await Promise.allSettled(sends);
  } finally {
    running.delete(id);
  }
};

/** Starts the files that failed again and lets the send continue. */
export const retryPendingSend = (ctx: PendingSendContext, id: string): void => {
  const pending = getPending(ctx, id);
  if (!pending) return;
  if (pending.failure) replacePending(ctx, pending, { ...pending, failure: undefined });
  pending.tiles.forEach((tile) => startItemUpload(ctx.mx, ctx.store, tile.item));
  runPendingSend(ctx, id);
};

/** Drops one file from a pending send; the send goes without it, or is gone with its last file. */
export const removePendingFile = (ctx: PendingSendContext, id: string, tile: ReadyTile): void => {
  const pending = getPending(ctx, id);
  if (!pending) return;
  discardItemUpload(ctx.mx, ctx.store, tile.item);
  const tiles = pending.tiles.filter((t) => t !== tile);
  if (tiles.length === 0 && !pending.caption) {
    ctx.store.set(roomIdToPendingSendsAtomFamily(ctx.roomId), { type: 'DELETE', item: pending });
    return;
  }
  replacePending(ctx, pending, { ...pending, tiles });
};

/** Drops a whole pending send and its uploads. */
export const cancelPendingSend = (ctx: PendingSendContext, id: string): void => {
  const pending = getPending(ctx, id);
  if (!pending) return;
  pending.tiles.forEach((tile) => discardItemUpload(ctx.mx, ctx.store, tile.item));
  ctx.store.set(roomIdToPendingSendsAtomFamily(ctx.roomId), { type: 'DELETE', item: pending });
};
