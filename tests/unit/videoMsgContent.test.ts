import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatrixClient } from 'matrix-js-sdk';
import { getVideoMsgContent } from '../../src/app/features/room/msgContent';
import { getThumbnail, loadVideoElement } from '../../src/app/utils/dom';
import type { TUploadItem } from '../../src/app/state/room/roomInputDrafts';

vi.mock('../../src/app/utils/dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/app/utils/dom')>()),
  loadVideoElement: vi.fn(),
  getThumbnail: vi.fn(),
}));
vi.mock('../../src/app/utils/blurHash', () => ({ encodeBlurHash: () => 'hash' }));

const file = new File([new Uint8Array(2048)], 'clip.mp4', { type: 'video/mp4' });
const item = {
  file,
  originalFile: file,
  metadata: { markedAsSpoiler: false },
  encInfo: undefined,
} as unknown as TUploadItem;
const mx = {
  uploadContent: async () => ({ content_uri: 'mxc://hs/thumb' }),
} as unknown as MatrixClient;

const element = (video: { duration: number; videoWidth: number; videoHeight: number }) =>
  vi.mocked(loadVideoElement).mockResolvedValue(video as HTMLVideoElement);

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.mocked(getThumbnail)
    .mockReset()
    .mockResolvedValue(new Blob(['t'], { type: 'image/jpeg' }));
});

describe('the content of a sent video', () => {
  it('names the size, length and thumbnail of a video this browser plays', async () => {
    element({ duration: 2.5, videoWidth: 720, videoHeight: 1280 });

    const { msgtype, info } = await getVideoMsgContent(mx, item, 'mxc://hs/clip');

    expect(msgtype).toBe('m.video');
    expect(info).toMatchObject({
      w: 720,
      h: 1280,
      duration: 2500,
      mimetype: 'video/mp4',
      size: 2048,
      thumbnail_url: 'mxc://hs/thumb',
    });
  });

  it('leaves out the size and thumbnail of a picture this browser loads as sound alone', async () => {
    element({ duration: 2, videoWidth: 0, videoHeight: 0 });

    const { msgtype, info } = await getVideoMsgContent(mx, item, 'mxc://hs/clip');

    expect(msgtype).toBe('m.video');
    expect(info).toEqual({ duration: 2000, mimetype: 'video/mp4', size: 2048 });
    expect(getThumbnail).not.toHaveBeenCalled();
  });

  it('is still a video with its type and size when this browser cannot open it', async () => {
    vi.mocked(loadVideoElement).mockRejectedValue(new Error('no supported streams'));

    const { msgtype, info } = await getVideoMsgContent(mx, item, 'mxc://hs/clip');

    expect(msgtype).toBe('m.video');
    expect(info).toEqual({ mimetype: 'video/mp4', size: 2048 });
  });

  it('leaves out the length of a recording that has none', async () => {
    element({ duration: Infinity, videoWidth: 180, videoHeight: 320 });

    const { info } = await getVideoMsgContent(mx, item, 'mxc://hs/clip');

    expect(info).not.toHaveProperty('duration');
    expect(info).toMatchObject({ w: 180, h: 320 });
  });
});
