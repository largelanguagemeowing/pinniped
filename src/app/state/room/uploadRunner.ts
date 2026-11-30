import { createStore } from 'jotai';
import { MatrixClient } from 'matrix-js-sdk';
import { UploadStatus } from '../upload';
import { uploadContent } from '../../utils/matrix';
import { roomUploadAtomFamily, TUploadItem } from './roomInputDrafts';

type Store = ReturnType<typeof createStore>;

const PROGRESS_INTERVAL_MS = 200;

/**
 * Starts the upload of a prepared file unless one is already running or done. It runs outside any
 * component, so it goes on when the composer that picked the file is gone; the upload atom of the
 * file holds its state.
 */
export const startItemUpload = (mx: MatrixClient, store: Store, item: TUploadItem): void => {
  const uploadAtom = roomUploadAtomFamily(item.file);
  const { status } = store.get(uploadAtom);
  if (status === UploadStatus.Loading || status === UploadStatus.Success) return;

  let lastProgressAt = 0;
  uploadContent(mx, item.file, {
    hideFilename: !!item.encInfo,
    onPromise: (promise) => store.set(uploadAtom, { promise }),
    onProgress: (progress) => {
      const now = Date.now();
      if (now - lastProgressAt < PROGRESS_INTERVAL_MS) return;
      lastProgressAt = now;
      store.set(uploadAtom, { progress });
    },
    onSuccess: (mxc) => store.set(uploadAtom, { mxc }),
    onError: (error) => store.set(uploadAtom, { error }),
  });
};

/** Aborts the file's upload if it is on its way and forgets its state. */
export const discardItemUpload = (mx: MatrixClient, store: Store, item: TUploadItem): void => {
  const upload = store.get(roomUploadAtomFamily(item.file));
  if (upload.status === UploadStatus.Loading) mx.cancelUpload(upload.promise);
  roomUploadAtomFamily.remove(item.file);
};
