import React, { useState } from 'react';
import { Icon, IconButton, Icons, PopOut, RectCords, Text } from 'folds';
import { Room } from 'matrix-js-sdk';
import { EmojiBoard } from '../../components/emoji-board';
import { SoundEmoji } from '../../plugins/sound-pack';
import { isMxcUrl } from '../../utils/mxc';
import { SoundEmojiIcon } from './SoundEmojiIcon';

type EmojiPickerButtonProps = {
  value?: SoundEmoji;
  onChange: (emoji: SoundEmoji | undefined) => void;
  /** Rooms whose custom emoji are offered, besides the user's own and global ones. */
  imagePackRooms: Room[];
};
/**
 * Picks one emoji, unicode or custom, with the app's emoji picker. Shows the chosen emoji;
 * clicking it clears it, clicking the empty button opens the picker.
 */
export function EmojiPickerButton({ value, onChange, imagePackRooms }: EmojiPickerButtonProps) {
  const [anchor, setAnchor] = useState<RectCords>();

  const pick = (emoji: SoundEmoji) => {
    onChange(emoji);
    setAnchor(undefined);
  };

  return (
    <>
      <IconButton
        type="button"
        size="400"
        radii="300"
        variant="Secondary"
        fill="Soft"
        outlined
        aria-label={value ? 'Remove emoji' : 'Pick emoji'}
        aria-pressed={!!anchor}
        onClick={(evt) => {
          if (value) onChange(undefined);
          else setAnchor(evt.currentTarget.getBoundingClientRect());
        }}
      >
        {value ? (
          <Text as="span" size="T400">
            <SoundEmojiIcon emoji={value} />
          </Text>
        ) : (
          <Icon size="100" src={Icons.Smile} />
        )}
      </IconButton>
      <PopOut
        anchor={anchor}
        position="Bottom"
        align="Start"
        content={
          <EmojiBoard
            imagePackRooms={imagePackRooms}
            returnFocusOnDeactivate={false}
            allowTextCustomEmoji={false}
            onEmojiSelect={(text) => pick({ kind: 'unicode', text })}
            onCustomEmojiSelect={(url) => {
              // pack images are not checked to be mxc; only those are stored as custom emoji
              if (isMxcUrl(url)) pick({ kind: 'custom', url });
            }}
            requestClose={() => setAnchor(undefined)}
          />
        }
      />
    </>
  );
}
