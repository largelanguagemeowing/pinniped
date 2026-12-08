import { fitWithin } from '../../utils/common';

const MAX_WIDTH = 400;
const MAX_HEIGHT = 600;
// GIFs get a shorter box so they do not dominate the timeline
const MAX_HEIGHT_GIF = 350;

/**
 * The box of an image in the timeline, in px: the image's own ratio fitted into the maximum, so
 * the image never has to be cropped or padded, however thin. Without dimensions it is the maximum.
 */
export const imageBoxSize = (
  info: { w?: number; h?: number } | undefined,
  isGif: boolean
): { width: number; height: number } => {
  const [width, height] = fitWithin(
    info?.w,
    info?.h,
    MAX_WIDTH,
    isGif ? MAX_HEIGHT_GIF : MAX_HEIGHT
  );
  return { width, height };
};
