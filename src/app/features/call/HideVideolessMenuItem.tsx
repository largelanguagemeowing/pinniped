import React, { type ReactNode } from 'react';
import { Checkbox, MenuItem, Text } from 'folds';

interface Props {
  hideVideoless: boolean;
  onToggle: () => void;
}

/** The grid's filter for participants without video, as a checkbox row of a menu. */
export function HideVideolessMenuItem({ hideVideoless, onToggle }: Props): ReactNode {
  return (
    <MenuItem
      size="300"
      variant="Surface"
      radii="300"
      role="menuitemcheckbox"
      aria-checked={hideVideoless}
      onClick={onToggle}
      after={
        <Checkbox size="200" variant="Primary" checked={hideVideoless} readOnly tabIndex={-1} />
      }
    >
      <Text size="B300" truncate style={{ flexGrow: 1 }}>
        Hide non-video participants
      </Text>
    </MenuItem>
  );
}
