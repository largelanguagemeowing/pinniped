import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

export const PendingMessage = style({
  opacity: config.opacity.Disabled,
});

export const PendingPreview = style({
  maxWidth: toRem(360),
  maxHeight: toRem(300),
  borderRadius: config.radii.R300,
  display: 'block',
  objectFit: 'contain',
});

/** The file's card below the message: icon, name, size, how far it is, and a way to drop it. */
export const PendingFile = style({
  width: '100%',
  maxWidth: toRem(420),
  padding: config.space.S200,
  borderRadius: config.radii.R400,
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
  border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
});
