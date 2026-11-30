import { style } from '@vanilla-extract/css';
import { config } from 'folds';

/** The row of staged files at the top of the composer, above the text. */
export const UploadBoard = style({
  borderBottom: `${config.borderWidth.B300} solid currentColor`,
  borderColor: 'transparent',
});

export const UploadBoardRow = style({
  display: 'flex',
  gap: config.space.S200,
  padding: config.space.S200,
});
