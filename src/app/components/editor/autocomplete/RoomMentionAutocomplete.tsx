import React, { useCallback, useEffect, useMemo } from 'react';
import { Editor } from 'slate';
import { Avatar, Icon, Icons, Text } from 'folds';
import { JoinRule, MatrixClient, Room } from 'matrix-js-sdk';
import { useAtomValue } from 'jotai';

import { createMentionElement, moveCursor, replaceWithElement } from '../utils';
import { getDirectRoomAvatarUrl, getRoomName } from '../../../utils/room';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { AutocompleteQuery } from './autocompleteQuery';
import { AutocompleteMenu } from './AutocompleteMenu';
import { AutocompleteItem } from './AutocompleteItem';
import { useAutocompleteNavigation } from './useAutocompleteNavigation';
import { getMxIdServer, isRoomAlias } from '../../../utils/matrix';
import { UseAsyncSearchOptions, useAsyncSearch } from '../../../hooks/useAsyncSearch';
import { mDirectAtom } from '../../../state/mDirectList';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { factoryRoomIdByActivity } from '../../../utils/sort';
import { RoomAvatar, RoomIcon } from '../../room-avatar';
import { getViaServers } from '../../../plugins/via-servers';

type MentionAutoCompleteHandler = (roomAliasOrId: string, name: string) => void;

const roomAliasFromQueryText = (mx: MatrixClient, text: string) =>
  isRoomAlias(`#${text}`)
    ? `#${text}`
    : `#${text}${text.endsWith(':') ? '' : ':'}${getMxIdServer(mx.getUserId() ?? '')}`;

function UnknownRoomMentionItem({
  roomAlias,
  handleAutocomplete,
}: {
  roomAlias: string;
  handleAutocomplete: MentionAutoCompleteHandler;
}) {
  return (
    <AutocompleteItem
      // the only row
      active
      onSelect={() => handleAutocomplete(roomAlias, roomAlias)}
      before={
        <Avatar size="200">
          <Icon src={Icons.Hash} size="100" />
        </Avatar>
      }
    >
      <Text style={{ flexGrow: 1 }} size="B400">
        {roomAlias}
      </Text>
    </AutocompleteItem>
  );
}

type RoomMentionAutocompleteProps = {
  roomId: string;
  editor: Editor;
  query: AutocompleteQuery<string>;
  requestClose: () => void;
};

const SEARCH_OPTIONS: UseAsyncSearchOptions = {
  matchOptions: {
    contain: true,
  },
};

export function RoomMentionAutocomplete({
  roomId,
  editor,
  query,
  requestClose,
}: RoomMentionAutocompleteProps) {
  const mx = useMatrixClient();
  const mDirects = useAtomValue(mDirectAtom);

  const joinedRooms = useAtomValue(allRoomsAtom);
  // a copy: the atom's list is shared, and the search needs a stable list between renders
  const allRooms = useMemo(
    () => [...joinedRooms].sort(factoryRoomIdByActivity(mx)),
    [joinedRooms, mx]
  );

  const [result, search, resetSearch] = useAsyncSearch(
    allRooms,
    useCallback(
      (rId) => {
        const r = mx.getRoom(rId);
        if (!r) return 'Unknown Room';
        const alias = r.getCanonicalAlias();
        if (alias) return [r.name, alias];
        return r.name;
      },
      [mx]
    ),
    SEARCH_OPTIONS
  );

  const autoCompleteRoomIds = result ? result.items.slice(0, 20) : allRooms.slice(0, 20);

  useEffect(() => {
    if (query.text) search(query.text);
    else resetSearch();
  }, [query.text, search, resetSearch]);

  const handleAutocomplete: MentionAutoCompleteHandler = (roomAliasOrId, name) => {
    const mentionRoom = mx.getRoom(roomAliasOrId);
    const viaServers = mentionRoom ? getViaServers(mentionRoom) : undefined;
    const mentionEl = createMentionElement(
      roomAliasOrId,
      name.startsWith('#') ? name : `#${name}`,
      roomId === roomAliasOrId || mx.getRoom(roomId)?.getCanonicalAlias() === roomAliasOrId,
      undefined,
      viaServers
    );
    replaceWithElement(editor, query.range, mentionEl);
    moveCursor(editor, true);
    requestClose();
  };

  // the rooms shown; a query matching none offers the alias it spells
  const rooms = autoCompleteRoomIds.flatMap((rId) => mx.getRoom(rId) ?? []);
  const fallbackAlias = rooms.length === 0 ? roomAliasFromQueryText(mx, query.text) : undefined;

  const handleSelectRoom = (room: Room) =>
    handleAutocomplete(room.getCanonicalAlias() ?? room.roomId, getRoomName(room));

  const activeIndex = useAutocompleteNavigation({
    count: fallbackAlias ? 1 : rooms.length,
    resetKey: query.text,
    accept: (index) =>
      fallbackAlias
        ? handleAutocomplete(fallbackAlias, fallbackAlias)
        : handleSelectRoom(rooms[index]),
  });

  return (
    <AutocompleteMenu headerContent={<Text size="L400">Rooms</Text>} requestClose={requestClose}>
      {fallbackAlias ? (
        <UnknownRoomMentionItem roomAlias={fallbackAlias} handleAutocomplete={handleAutocomplete} />
      ) : (
        rooms.map((room, index) => {
          const dm = mDirects.has(room.roomId);

          return (
            <AutocompleteItem
              key={room.roomId}
              active={index === activeIndex}
              onSelect={() => handleSelectRoom(room)}
              after={
                <Text size="T200" priority="300" truncate>
                  {room.getCanonicalAlias() ?? ''}
                </Text>
              }
              before={
                <Avatar size="200">
                  {dm ? (
                    <RoomAvatar
                      roomId={room.roomId}
                      src={getDirectRoomAvatarUrl(mx, room)}
                      alt={getRoomName(room)}
                      renderFallback={() => (
                        <RoomIcon
                          size="50"
                          joinRule={room.getJoinRule() ?? JoinRule.Restricted}
                          roomType={room.getType()}
                          filled
                        />
                      )}
                    />
                  ) : (
                    <RoomIcon size="100" joinRule={room.getJoinRule()} roomType={room.getType()} />
                  )}
                </Avatar>
              }
            >
              <Text style={{ flexGrow: 1 }} size="B400" truncate>
                {getRoomName(room)}
              </Text>
            </AutocompleteItem>
          );
        })
      )}
    </AutocompleteMenu>
  );
}
