// Bundled for Chromium by uploadPathBrowser.mjs; exposes the real upload-path functions.
import { createClient, MatrixClient } from 'matrix-js-sdk';
import { stripMetadata } from '../../../src/app/utils/stripMetadata';
import { encryptFile, uploadContent } from '../../../src/app/utils/matrix';
import { safeFile } from '../../../src/app/utils/mimeTypes';
import { getImageFileUrl, loadImageElement } from '../../../src/app/utils/dom';
import { detectImageAnimation } from '../../../src/app/utils/animatedImage';
import { decode, encode } from 'blurhash';
import { encodeBlurHash } from '../../../src/app/utils/blurHash';
import { getImageMsgContent } from '../../../src/app/features/room/msgContent';

const mx = createClient({ baseUrl: location.origin, accessToken: 'bench', userId: '@b:b' });

(window as unknown as { bench: unknown }).bench = {
  safeFile,
  stripMetadata,
  encryptFile,
  imageContent: (file: File) =>
    getImageMsgContent(
      mx as MatrixClient,
      { file, originalFile: file, encInfo: undefined, metadata: { markedAsSpoiler: false } },
      'mxc://b/b'
    ),
  loadImage: async (file: File) => {
    const url = getImageFileUrl(file);
    const img = await loadImageElement(url);
    URL.revokeObjectURL(url);
    return img;
  },
  detectImageAnimation,
  encodeBlurHash,
  decode,
  encode,
  upload: (file: File) =>
    new Promise<void>((resolve, reject) => {
      uploadContent(mx, file, {
        onSuccess: () => resolve(),
        onError: (e) => reject(e),
      });
    }),
};
