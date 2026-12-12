import React, { useRef, useState } from 'react';
import FocusTrap from 'focus-trap-react';
import {
  Box,
  Icon,
  IconButton,
  Icons,
  Menu,
  MenuItem,
  PopOut,
  RectCords,
  Text,
  config,
  toRem,
} from 'folds';
import { PollIcon } from '../../components/poll';
import { stopPropagation } from '../../utils/keyboard';

type AttachButtonProps = {
  onPickFile: () => void;
  onCreatePoll: () => void;
};

/** The first click opens the attach menu; clicking again goes straight to the file picker. */
export function AttachButton({ onPickFile, onCreatePoll }: AttachButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [menuAnchor, setMenuAnchor] = useState<RectCords>();

  const choose = (action: () => void) => {
    setMenuAnchor(undefined);
    action();
  };

  return (
    <PopOut
      anchor={menuAnchor}
      position="Top"
      align="Start"
      offset={8}
      content={
        <FocusTrap
          focusTrapOptions={{
            initialFocus: false,
            returnFocusOnDeactivate: false,
            onDeactivate: () => setMenuAnchor(undefined),
            // a click on the button belongs to the button; any other one only closes the menu
            clickOutsideDeactivates: (evt: MouseEvent | TouchEvent) =>
              !buttonRef.current?.contains(evt.target as Node),
            allowOutsideClick: true,
            isKeyForward: (evt: KeyboardEvent) => evt.key === 'ArrowDown',
            isKeyBackward: (evt: KeyboardEvent) => evt.key === 'ArrowUp',
            escapeDeactivates: stopPropagation,
          }}
        >
          <Menu style={{ minWidth: toRem(180) }}>
            <Box direction="Column" gap="100" style={{ padding: config.space.S100 }}>
              <MenuItem
                size="300"
                radii="300"
                before={<Icon size="100" src={Icons.Attachment} />}
                onClick={() => choose(onPickFile)}
              >
                <Text style={{ flexGrow: 1 }} as="span" size="T300">
                  Upload a File
                </Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                before={<Icon size="100" src={PollIcon} />}
                onClick={() => choose(onCreatePoll)}
              >
                <Text style={{ flexGrow: 1 }} as="span" size="T300">
                  Create Poll
                </Text>
              </MenuItem>
            </Box>
          </Menu>
        </FocusTrap>
      }
    >
      <IconButton
        ref={buttonRef}
        onClick={(evt) => {
          if (menuAnchor) choose(onPickFile);
          else setMenuAnchor(evt.currentTarget.getBoundingClientRect());
        }}
        aria-label="Attach"
        aria-pressed={!!menuAnchor}
        // stays clickable above the open menu's backdrop
        style={menuAnchor && { position: 'relative', zIndex: `calc(${config.zIndex.Max} + 1)` }}
        variant="SurfaceVariant"
        size="300"
        radii="300"
      >
        <Icon src={Icons.PlusCircle} />
      </IconButton>
    </PopOut>
  );
}
