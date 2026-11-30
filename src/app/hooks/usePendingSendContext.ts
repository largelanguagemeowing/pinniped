import { useMemo } from 'react';
import { useStore } from 'jotai';
import { useMatrixClient } from './useMatrixClient';
import { PendingSendContext } from '../features/room/pendingSend';
import { getUploadMsgContent } from '../features/room/msgContent';

/** What running, retrying and cancelling a room's pending sends needs. */
export const usePendingSendContext = (roomId: string): PendingSendContext => {
  const mx = useMatrixClient();
  const store = useStore();
  return useMemo(
    () => ({ mx, store, roomId, buildContent: getUploadMsgContent.bind(undefined, mx) }),
    [mx, store, roomId]
  );
};
