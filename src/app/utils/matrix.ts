import {
  EncryptedAttachmentInfo,
  decryptAttachment,
  encryptAttachment,
} from 'browser-encrypt-attachment';
import {
  EventTimeline,
  ISendEventResponse,
  MatrixClient,
  MatrixError,
  MatrixEvent,
  Room,
  RoomMember,
  StateEvents,
  TimelineEvents,
  UploadProgress,
  UploadResponse,
} from 'matrix-js-sdk';
import to from 'await-to-js';
import { IImageInfo, IThumbnailContent, IVideoInfo } from '../../types/matrix/common';
import { AccountDataEvent } from '../../types/matrix/accountData';
import { getStateEvent } from './room';
import { Membership, StateEvent } from '../../types/matrix/room';
import { getFallbackSession } from '../state/sessions';
import { UploadFailure, UploadOtherError, toUploadFailure } from './uploadFailure';
import { ReadOptions, responseBlob, responseBuffer } from './mediaDownload';

/**
 * Sends an event whose type is only known at runtime (developer tools).
 * The SDK keys its event maps by enum members, so an arbitrary type is widened here.
 */
export const sendRawStateEvent = (
  mx: MatrixClient,
  roomId: string,
  eventType: string,
  content: object,
  stateKey = ''
): Promise<ISendEventResponse> =>
  mx.sendStateEvent(
    roomId,
    eventType as keyof StateEvents,
    content as StateEvents[keyof StateEvents],
    stateKey
  );

export const sendRawEvent = (
  mx: MatrixClient,
  roomId: string,
  eventType: string,
  content: object
): Promise<ISendEventResponse> =>
  mx.sendEvent(
    roomId,
    eventType as keyof TimelineEvents,
    content as TimelineEvents[keyof TimelineEvents]
  );

const DOMAIN_REGEX = /\b(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}\b/;

export const isServerName = (serverName: string): boolean => DOMAIN_REGEX.test(serverName);

const matchMxId = (id: string): RegExpMatchArray | null => id.match(/^([@$+#])([^\s:]+):(\S+)$/);

const validMxId = (id: string): boolean => !!matchMxId(id);

export const getMxIdServer = (userId: string): string | undefined => matchMxId(userId)?.[3];

export const getMxIdLocalPart = (userId: string): string | undefined => matchMxId(userId)?.[2];

export const isUserId = (id: string): boolean => validMxId(id) && id.startsWith('@');

export const isRoomId = (id: string): boolean => id.startsWith('!');

export const isRoomAlias = (id: string): boolean => validMxId(id) && id.startsWith('#');

export const getCanonicalAliasRoomId = (mx: MatrixClient, alias: string): string | undefined =>
  mx
    .getRooms()
    ?.find(
      (room) =>
        room.getCanonicalAlias() === alias &&
        getStateEvent(room, StateEvent.RoomTombstone) === undefined
    )?.roomId;

export const getCanonicalAliasOrRoomId = (mx: MatrixClient, roomId: string): string => {
  const room = mx.getRoom(roomId);
  if (!room) return roomId;
  if (getStateEvent(room, StateEvent.RoomTombstone) !== undefined) return roomId;
  const alias = room.getCanonicalAlias();
  if (alias && getCanonicalAliasRoomId(mx, alias) === roomId) {
    return alias;
  }
  return roomId;
};

export const getImageInfo = (img: HTMLImageElement, fileOrBlob: File | Blob): IImageInfo => {
  const info: IImageInfo = {};
  info.w = img.width;
  info.h = img.height;
  info.mimetype = fileOrBlob.type;
  info.size = fileOrBlob.size;
  return info;
};

/**
 * What a loaded video element tells about the video. A recording streamed to a file without an
 * index has no known duration (Infinity), and a picture this browser can't decode (H.265 where
 * there is no decoder for it) has no size (0x0); both are left out instead of sent wrong.
 */
export const getVideoInfo = (
  video: Pick<HTMLVideoElement, 'duration' | 'videoWidth' | 'videoHeight'>,
  fileOrBlob: File | Blob
): IVideoInfo => {
  const info: IVideoInfo = { mimetype: fileOrBlob.type, size: fileOrBlob.size };
  if (Number.isFinite(video.duration)) info.duration = Math.floor(video.duration * 1000);
  if (video.videoWidth > 0 && video.videoHeight > 0) {
    info.w = video.videoWidth;
    info.h = video.videoHeight;
  }
  return info;
};

export const getThumbnailContent = (thumbnailInfo: {
  thumbnail: File | Blob;
  encInfo: EncryptedAttachmentInfo | undefined;
  mxc: string;
  width: number;
  height: number;
}): IThumbnailContent => {
  const { thumbnail, encInfo, mxc, width, height } = thumbnailInfo;

  const content: IThumbnailContent = {
    thumbnail_info: {
      mimetype: thumbnail.type,
      size: thumbnail.size,
      w: width,
      h: height,
    },
  };
  if (encInfo) {
    content.thumbnail_file = {
      ...encInfo,
      url: mxc,
    };
  } else {
    content.thumbnail_url = mxc;
  }
  return content;
};

export const encryptFile = async <T extends File | Blob>(
  file: T
): Promise<{
  encInfo: EncryptedAttachmentInfo;
  file: File;
  originalFile: T;
}> => {
  const dataBuffer = await file.arrayBuffer();
  const encryptedAttachment = await encryptAttachment(dataBuffer);
  const encFile = new File([encryptedAttachment.data], file instanceof File ? file.name : '', {
    type: file.type,
  });
  return {
    encInfo: encryptedAttachment.info,
    file: encFile,
    originalFile: file,
  };
};

/**
 * The encrypted attachment cannot be decrypted because its file info or key is malformed.
 * Retrying will not help.
 */
export class AttachmentUnreadableError extends Error {
  constructor() {
    super('Attachment could not be decrypted');
    this.name = 'AttachmentUnreadableError';
  }
}

/**
 * The ciphertext does not match the SHA-256 hash in the event. The attachment was altered after
 * it was encrypted, or the event was tampered with. The content must not be shown.
 */
export class AttachmentTamperedError extends Error {
  constructor() {
    super('Attachment failed its integrity check');
    this.name = 'AttachmentTamperedError';
  }
}

// The library reports a hash mismatch with this message. The test in
// tests/unit/decryptFile.test.ts pins it against the real library.
const HASH_MISMATCH_MESSAGE = 'Mismatched SHA-256 digest';

export const decryptFile = async (
  dataBuffer: ArrayBuffer,
  type: string,
  encInfo: EncryptedAttachmentInfo
): Promise<Blob> => {
  let dataArray: ArrayBuffer;
  try {
    dataArray = await decryptAttachment(dataBuffer, encInfo);
  } catch (e) {
    if (e instanceof Error && e.message === HASH_MISMATCH_MESSAGE) {
      throw new AttachmentTamperedError();
    }
    // Missing info, a malformed key, or any other failure to decrypt. The library's messages are
    // not for the UI, so they are logged and the user sees the generic message.
    console.warn('Attachment decryption failed', e instanceof Error ? e.name : 'unknown');
    throw new AttachmentUnreadableError();
  }
  const blob = new Blob([dataArray], { type });
  return blob;
};

export type TUploadContent = File;

export type ContentUploadOptions = {
  name?: string;
  fileType?: string;
  hideFilename?: boolean;
  onPromise?: (promise: Promise<UploadResponse>) => void;
  onProgress?: (progress: UploadProgress) => void;
  onSuccess: (mxc: string) => void;
  onError: (failure: UploadFailure) => void;
};

export const uploadContent = async (
  mx: MatrixClient,
  file: TUploadContent,
  options: ContentUploadOptions
) => {
  const { name, fileType, hideFilename, onProgress, onPromise, onSuccess, onError } = options;

  // ours, so a cancelled upload can be told from a request that got no answer;
  // `mx.cancelUpload` aborts the controller the upload was started with
  const abortController = new AbortController();
  const uploadPromise = mx.uploadContent(file, {
    name,
    type: fileType,
    includeFilename: !hideFilename,
    progressHandler: onProgress,
    abortController,
  });
  onPromise?.(uploadPromise);
  try {
    const data = await uploadPromise;
    const mxc = data.content_uri;
    if (mxc) onSuccess(mxc);
    else onError(new UploadOtherError(new Error('The server returned no content URI')));
  } catch (e) {
    onError(toUploadFailure(e, abortController.signal.aborted));
  }
};

export const matrixEventByRecency = (m1: MatrixEvent, m2: MatrixEvent) => m2.getTs() - m1.getTs();

export const factoryEventSentBy = (senderId: string) => (ev: MatrixEvent) =>
  ev.getSender() === senderId;

export const eventWithShortcode = (ev: MatrixEvent) =>
  typeof ev.getContent().shortcode === 'string';

// The room m.direct lists for this user; membership of a room says nothing about
// whether it is a DM (a large room whose members are not loaded looks like one).
export const getDMRoomFor = (mx: MatrixClient, userId: string): Room | undefined => {
  const listed: unknown = mx.getAccountData(AccountDataEvent.Direct)?.getContent()?.[userId];
  if (!Array.isArray(listed)) return undefined;

  return (
    listed
      .filter((roomId): roomId is string => typeof roomId === 'string')
      .map((roomId) => mx.getRoom(roomId))
      .find((room) => room?.getMyMembership() === Membership.Join) ?? undefined
  );
};

export const guessDmRoomUserId = (room: Room, myUserId: string): string => {
  const getOldestMember = (members: RoomMember[]): RoomMember | undefined => {
    let oldestMemberTs: number | undefined;
    let oldestMember: RoomMember | undefined;

    const pickOldestMember = (member: RoomMember) => {
      if (member.userId === myUserId) return;

      if (
        oldestMemberTs === undefined ||
        (member.events.member && member.events.member.getTs() < oldestMemberTs)
      ) {
        oldestMember = member;
        oldestMemberTs = member.events.member?.getTs();
      }
    };

    members.forEach(pickOldestMember);

    return oldestMember;
  };

  // Pick the joined user who's been here longest (and isn't us),
  const member = getOldestMember(room.getJoinedMembers());
  if (member) return member.userId;

  // if there are no joined members other than us, use the oldest member
  const member1 = getOldestMember(
    room.getLiveTimeline().getState(EventTimeline.FORWARDS)?.getMembers() ?? []
  );
  return member1?.userId ?? myUserId;
};

export const addRoomIdToMDirect = async (
  mx: MatrixClient,
  roomId: string,
  userId: string
): Promise<void> => {
  const mDirectsEvent = mx.getAccountData(AccountDataEvent.Direct);
  let userIdToRoomIds: Record<string, string[]> = {};

  if (typeof mDirectsEvent !== 'undefined')
    userIdToRoomIds = structuredClone(mDirectsEvent.getContent());

  // remove it from the lists of any others users
  // (it can only be a DM room for one person)
  Object.keys(userIdToRoomIds).forEach((targetUserId) => {
    const roomIds = userIdToRoomIds[targetUserId];

    if (targetUserId !== userId && Array.isArray(roomIds)) {
      const indexOfRoomId = roomIds.indexOf(roomId);
      if (indexOfRoomId > -1) {
        roomIds.splice(indexOfRoomId, 1);
      }
    }
  });

  const listed: unknown = userIdToRoomIds[userId];
  const roomIds: string[] = Array.isArray(listed) ? listed : [];
  if (roomIds.indexOf(roomId) === -1) {
    roomIds.push(roomId);
  }
  userIdToRoomIds[userId] = roomIds;

  await mx.setAccountData(AccountDataEvent.Direct, userIdToRoomIds);
};

export const removeRoomIdFromMDirect = async (mx: MatrixClient, roomId: string): Promise<void> => {
  const mDirectsEvent = mx.getAccountData(AccountDataEvent.Direct);
  let userIdToRoomIds: Record<string, string[]> = {};

  if (typeof mDirectsEvent !== 'undefined')
    userIdToRoomIds = structuredClone(mDirectsEvent.getContent());

  Object.keys(userIdToRoomIds).forEach((targetUserId) => {
    const roomIds = userIdToRoomIds[targetUserId];
    const indexOfRoomId = roomIds.indexOf(roomId);
    if (indexOfRoomId > -1) {
      roomIds.splice(indexOfRoomId, 1);
    }
  });

  await mx.setAccountData(AccountDataEvent.Direct, userIdToRoomIds);
};

export const mxcUrlToHttp = (
  mx: MatrixClient,
  mxcUrl: string,
  useAuthentication?: boolean,
  width?: number,
  height?: number,
  resizeMethod?: string,
  allowDirectLinks?: boolean,
  allowRedirects?: boolean,
  animated?: boolean
): string | null => {
  const url = mx.mxcUrlToHttp(
    mxcUrl,
    width,
    height,
    resizeMethod,
    allowDirectLinks,
    allowRedirects,
    useAuthentication
  );
  // the SDK answers an mxc it rejects with an empty string
  if (!url) return null;
  if (animated === undefined) return url;
  // the SDK method cannot send `animated`; without it servers thumbnail only the first frame
  const withAnimated = new URL(url);
  withAnimated.searchParams.set('animated', String(animated));
  return withAnimated.href;
};

/**
 * The `Authorization` header for an authenticated-media request to the session's own homeserver,
 * else none. Sent explicitly so a download does not depend on the web build's service worker,
 * which can miss a request (uncontrolled page after a hard reload, first visit). The token must
 * never go to another host, so the URL has to sit under the session's base URL.
 */
export const mediaAuthHeaders = (
  src: string,
  session?: { baseUrl: string; accessToken: string }
): Record<string, string> => {
  if (!session) return {};
  try {
    const url = new URL(src);
    const base = new URL(session.baseUrl);
    const onHomeserver = url.origin === base.origin && url.pathname.startsWith(base.pathname);
    const authenticated = url.pathname.includes('/_matrix/client/v1/media/');
    if (onHomeserver && authenticated) return { Authorization: `Bearer ${session.accessToken}` };
  } catch {
    // not an absolute URL: nothing to authenticate
  }
  return {};
};

/** A download reports how much has arrived to `onProgress` and stops when `signal` aborts. */
export type MediaDownloadOptions = ReadOptions;

const requestMedia = async (src: string, signal: AbortSignal | undefined): Promise<Response> => {
  const res = await fetch(src, {
    method: 'GET',
    headers: mediaAuthHeaders(src, getFallbackSession()),
    signal,
  });
  if (!res.ok) throw new Error(`Media download failed (${res.status})`);
  return res;
};

export const downloadMedia = async (
  src: string,
  options: MediaDownloadOptions = {}
): Promise<Blob> => responseBlob(await requestMedia(src, options.signal), options);

export const downloadEncryptedMedia = async (
  src: string,
  decryptContent: (buf: ArrayBuffer) => Promise<Blob>,
  options: MediaDownloadOptions = {}
): Promise<Blob> =>
  decryptContent(await responseBuffer(await requestMedia(src, options.signal), options));

export type RateLimitedFailure<T> = { item: T; index: number; error: unknown };

// Runs the callbacks one at a time, waiting out 429s; returns the items that
// still failed (any other error, or 429 retries used up) so callers can report them.
export const rateLimitedActions = async <T, R = void>(
  data: T[],
  callback: (item: T, index: number) => Promise<R>,
  maxRetryCount?: number
): Promise<RateLimitedFailure<T>[]> => {
  let retryCount = 0;

  let actionInterval = 0;
  const failures: RateLimitedFailure<T>[] = [];

  const sleepForMs = (ms: number) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    });

  const performAction = async (dataItem: T, index: number): Promise<void> => {
    const [err] = await to<R, MatrixError>(callback(dataItem, index));
    if (!err) return;

    if (err.httpStatus === 429 && retryCount < (maxRetryCount ?? Infinity)) {
      const waitMS = err.getRetryAfterMs() ?? 3000;
      actionInterval = waitMS * 1.5;
      await sleepForMs(waitMS);
      retryCount += 1;

      await performAction(dataItem, index);
      return;
    }

    failures.push({ item: dataItem, index, error: err });
  };

  for (let i = 0; i < data.length; i += 1) {
    const dataItem = data[i];
    retryCount = 0;

    await performAction(dataItem, i);
    if (actionInterval > 0) {
      await sleepForMs(actionInterval);
    }
  }

  return failures;
};

export const assertAllSucceeded = (failures: RateLimitedFailure<unknown>[]): void => {
  if (failures.length === 0) return;
  const { error } = failures[0];
  const reason = error instanceof Error ? error.message : String(error);
  throw new Error(`${failures.length} action${failures.length === 1 ? '' : 's'} failed: ${reason}`);
};

export const knockSupported = (version: string): boolean => {
  const unsupportedVersion = ['1', '2', '3', '4', '5', '6'];
  return !unsupportedVersion.includes(version);
};
export const restrictedSupported = (version: string): boolean => {
  const unsupportedVersion = ['1', '2', '3', '4', '5', '6', '7'];
  return !unsupportedVersion.includes(version);
};
export const knockRestrictedSupported = (version: string): boolean => {
  const unsupportedVersion = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  return !unsupportedVersion.includes(version);
};
export const creatorsSupported = (version: string): boolean => {
  const unsupportedVersion = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
  return !unsupportedVersion.includes(version);
};
