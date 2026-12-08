import { testMatrixTo } from '../plugins/matrix-to';

// every preview is a request to the homeserver or a third party
export const MAX_PREVIEW_URLS = 6;

export const selectPreviewUrls = (urls: string[]): string[] =>
  urls.filter((url) => !testMatrixTo(url)).slice(0, MAX_PREVIEW_URLS);
