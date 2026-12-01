import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

export const ControlCard = style({
  padding: config.space.S300,
});

export const ControlDivider = style({
  height: toRem(24),
});

export const CallMemberCard = style({
  padding: config.space.S300,
});

/** Room the floating fullscreen controls take at the bottom of the stream. */
export const FULLSCREEN_CONTROLS_INSET = toRem(72);

/** Fullscreen: the controls float over the bottom of the stream instead of taking a bar of their own. */
export const FullscreenControls = style({
  position: 'absolute',
  insetInline: 0,
  insetBlockEnd: 0,
  zIndex: 4,
});

/**
 * Narrower than this, the bar has no room at its sides for the invite and fullscreen buttons (the
 * two control groups and End call take about 24rem, each side button 2.5rem plus its margin), so
 * they move to the End call row; the bar's own width decides, as a side drawer narrows it too.
 */
const SIDE_CONTROLS_MIN_WIDTH = toRem(576);
const narrowBar = `(max-width: ${SIDE_CONTROLS_MIN_WIDTH})`;

export const CallControlContainer = style({
  // ~18px under the participant strip, ~11px under the bar.
  padding: `${toRem(18)} ${config.space.S400} ${toRem(11)}`,
  position: 'relative',
  containerType: 'inline-size',
});

/** End call and the side buttons: part of the bar's row while it is wide, a row of their own when narrow. */
export const EndRow = style({
  display: 'contents',
  '@container': {
    [narrowBar]: {
      display: 'flex',
      flexBasis: '100%',
      justifyContent: 'center',
      alignItems: 'center',
      gap: config.space.S300,
    },
  },
});

const sideControl = {
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
  '@container': {
    [narrowBar]: { position: 'static', transform: 'none' },
  },
} as const;

export const EdgeControlLeft = style({ ...sideControl, left: config.space.S400 });

export const EdgeControlRight = style({ ...sideControl, right: config.space.S400 });

export const PrescreenMessage = style({
  padding: config.space.S200,
});

export const ControlGroup = style({
  padding: config.space.S100,
  borderRadius: config.radii.R400,
  background: color.SurfaceVariant.Container,
});

// Critical control colours: base, hover and active.
export const EndButton = style({
  minWidth: toRem(80),
  backgroundColor: '#d22d39 !important',
  selectors: {
    '&:hover:not(:disabled)': { backgroundColor: '#a9232e !important' },
    '&:active:not(:disabled)': { backgroundColor: '#961e2b !important' },
  },
});

export const MenuSlider = style({ width: '100%' });

/** The voice channel's empty view: the theme's primary colour, lit from below, fading to the background. */
export const PrescreenBackground = style({
  minHeight: '100%',
  overflow: 'auto',
  padding: config.space.S400,
});

/** Behind the whole voice room before joining, header included. */
export const PrescreenGradient = style({
  background: `radial-gradient(120% 90% at 50% 110%, ${color.Primary.Main} 0%, ${color.Primary.Container} 45%, ${color.Background.Container} 100%)`,
});

/** The Join action: a white pill, the one light element on the dark prescreen. */
export const JoinVoiceButton = style({
  background: '#ffffff',
  color: '#1e1f22',
  selectors: {
    '&:hover': { background: '#e3e5e8' },
  },
});
