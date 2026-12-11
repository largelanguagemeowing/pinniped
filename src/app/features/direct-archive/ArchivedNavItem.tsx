import React from 'react';
import { Avatar, Box, Icon, Text } from 'folds';
import { NavItem, NavItemContent, NavLink } from '../../components/nav';
import { UnreadBadge } from '../../components/unread-badge';
import { getHomeArchivedPath } from '../../pages/pathUtils';
import { useHomeArchivedSelected } from '../../hooks/router/useHomeSelected';
import { useSelectedRoom } from '../../hooks/router/useSelectedRoom';
import { archivedToUnreadAtom } from '../../state/room/roomToUnread';
import { useRoomsUnread } from '../../state/hooks/unread';
import { useArchivedDirectRooms } from './useDirectArchive';
import { ArchiveIcon } from './icons';

/**
 * The link to the archived DMs, selected on their page and while one of them is open, with their
 * unread count. Shown while there are any, and on its page.
 */
export function ArchivedNavItem() {
  const archived = useArchivedDirectRooms();
  const unread = useRoomsUnread(archived, archivedToUnreadAtom);
  const pageSelected = useHomeArchivedSelected();
  const selectedRoomId = useSelectedRoom();
  const selected =
    pageSelected || (selectedRoomId !== undefined && archived.includes(selectedRoomId));

  if (archived.length === 0 && !pageSelected) return null;

  return (
    <NavItem
      variant="Background"
      radii="400"
      highlight={unread !== undefined}
      aria-selected={selected}
    >
      <NavLink to={getHomeArchivedPath()}>
        <NavItemContent>
          <Box as="span" grow="Yes" alignItems="Center" gap="200">
            <Avatar size="200" radii="400">
              <Icon src={ArchiveIcon} size="100" filled={selected} />
            </Avatar>
            <Box as="span" grow="Yes">
              <Text as="span" size="Inherit" truncate>
                Archived
              </Text>
            </Box>
            {unread && <UnreadBadge highlight={unread.highlight > 0} count={unread.total} />}
          </Box>
        </NavItemContent>
      </NavLink>
    </NavItem>
  );
}
