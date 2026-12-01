import React from 'react';
import { Box, Icon, Icons, MenuItem, Spinner, Text } from 'folds';
import { Room } from 'matrix-js-sdk';
import { useMatrixClient } from '../hooks/useMatrixClient';
import { useSetting } from '../state/hooks/settings';
import { settingsAtom } from '../state/settings';
import { AsyncStatus, useAsyncCallback } from '../hooks/useAsyncCallback';
import { setSpacePrivateReceipts, usePrivateReceiptSpaces } from '../state/privateReceiptSpaces';
import { summaryMenuItemStyle } from './SpaceNotificationSwitcher';

type SpaceReceiptsMenuItemProps = {
  space: Room;
};

/** Switches this space's rooms between public and private read receipts. */
export function SpaceReceiptsMenuItem({ space }: SpaceReceiptsMenuItemProps) {
  const mx = useMatrixClient();
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
  const privateSpaces = usePrivateReceiptSpaces();
  const isPrivate = privateSpaces.has(space.roomId);

  const [state, toggle] = useAsyncCallback(() =>
    setSpacePrivateReceipts(mx, space.roomId, !isPrivate)
  );
  const toggling = state.status === AsyncStatus.Loading;

  let summary = 'Visible to others';
  if (hideActivity) summary = 'Private everywhere';
  else if (isPrivate) summary = 'Private in this space';

  return (
    <MenuItem
      size="300"
      after={
        toggling ? (
          <Spinner size="100" variant="Secondary" />
        ) : (
          <Icon size="100" src={isPrivate || hideActivity ? Icons.EyeBlind : Icons.Eye} />
        )
      }
      radii="300"
      aria-pressed={isPrivate}
      onClick={toggle}
      disabled={hideActivity || toggling}
      style={summaryMenuItemStyle}
    >
      <Box grow="Yes" direction="Column">
        <Text as="span" size="T300" truncate>
          Read Receipts
        </Text>
        <Text as="span" size="T200" priority="300" truncate>
          {summary}
        </Text>
      </Box>
    </MenuItem>
  );
}
