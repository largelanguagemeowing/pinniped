import { style } from '@vanilla-extract/css';

export const FullWidth = style({ width: '100%' });

// as tall as custom emoji in messages
export const EmojiImage = style({
  display: 'inline-block',
  height: '1.33em',
  maxWidth: '3em',
  objectFit: 'contain',
  verticalAlign: 'middle',
});
