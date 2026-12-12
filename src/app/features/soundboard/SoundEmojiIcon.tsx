import React from 'react';
import { SoundEmoji } from '../../plugins/sound-pack';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { mxcUrlToHttp } from '../../utils/matrix';
import * as css from './styles.css';

/** A sound's emoji, sized to the surrounding text; decorative next to the sound's name. */
export function SoundEmojiIcon({ emoji }: { emoji: SoundEmoji }) {
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();

  if (emoji.kind === 'unicode') return <span aria-hidden>{emoji.text}</span>;
  // the original, like custom emoji in messages: thumbnails break the transparency of some
  const src = mxcUrlToHttp(mx, emoji.url, useAuthentication);
  return src ? <img className={css.EmojiImage} src={src} alt="" /> : null;
}
