import React, { useEffect } from 'react';
import { Editor } from 'slate';
import { Avatar, Icon, Icons, Text } from 'folds';
import { MatrixClient, Room, RoomMember } from 'matrix-js-sdk';

import { AutocompleteQuery } from './autocompleteQuery';
import { AutocompleteMenu } from './AutocompleteMenu';
import { AutocompleteItem } from './AutocompleteItem';
import { useAutocompleteNavigation } from './useAutocompleteNavigation';
import { useRoomMembers } from '../../../hooks/useRoomMembers';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import {
  SearchItemStrGetter,
  UseAsyncSearchOptions,
  useAsyncSearch,
} from '../../../hooks/useAsyncSearch';
import { createMentionElement, moveCursor, replaceWithElement } from '../utils';
import { getMxIdLocalPart, getMxIdServer, isUserId } from '../../../utils/matrix';
import { getMemberDisplayName, getMemberSearchStr } from '../../../utils/room';
import { UserAvatar } from '../../user-avatar';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { Membership } from '../../../../types/matrix/room';

type MentionAutoCompleteHandler = (userId: string, name: string) => void;

const userIdFromQueryText = (mx: MatrixClient, text: string) =>
  isUserId(`@${text}`)
    ? `@${text}`
    : `@${text}${text.endsWith(':') ? '' : ':'}${getMxIdServer(mx.getUserId() ?? '')}`;

function UnknownMentionItem({
  userId,
  name,
  active,
  handleAutocomplete,
}: {
  userId: string;
  name: string;
  active: boolean;
  handleAutocomplete: MentionAutoCompleteHandler;
}) {
  return (
    <AutocompleteItem
      active={active}
      onSelect={() => handleAutocomplete(userId, name)}
      before={
        <Avatar size="200">
          <UserAvatar
            userId={userId}
            renderFallback={() => <Icon size="50" src={Icons.User} filled />}
          />
        </Avatar>
      }
    >
      <Text style={{ flexGrow: 1 }} size="B400">
        {name}
      </Text>
    </AutocompleteItem>
  );
}

type MentionOption = { userId: string; name: string; member?: RoomMember };

type UserMentionAutocompleteProps = {
  room: Room;
  editor: Editor;
  query: AutocompleteQuery<string>;
  requestClose: () => void;
};

const withAllowedMembership = (member: RoomMember): boolean =>
  member.membership === Membership.Join ||
  member.membership === Membership.Invite ||
  member.membership === Membership.Knock;

const SEARCH_OPTIONS: UseAsyncSearchOptions = {
  limit: 1000,
  matchOptions: {
    contain: true,
  },
};

const mxIdToName = (mxId: string) => getMxIdLocalPart(mxId) ?? mxId;
const getRoomMemberStr: SearchItemStrGetter<RoomMember> = (m, query) =>
  getMemberSearchStr(m, query, mxIdToName);

export function UserMentionAutocomplete({
  room,
  editor,
  query,
  requestClose,
}: UserMentionAutocompleteProps) {
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const roomId: string = room.roomId!;
  const roomAliasOrId = room.getCanonicalAlias() || roomId;
  const members = useRoomMembers(mx, roomId);

  const [result, search, resetSearch] = useAsyncSearch(members, getRoomMemberStr, SEARCH_OPTIONS);
  const autoCompleteMembers = (result ? result.items.slice(0, 20) : members.slice(0, 20)).filter(
    withAllowedMembership
  );

  useEffect(() => {
    if (query.text) search(query.text);
    else resetSearch();
  }, [query.text, search, resetSearch]);

  const handleAutocomplete: MentionAutoCompleteHandler = (uId, name) => {
    const mentionEl = createMentionElement(
      uId,
      name.startsWith('@') ? name : `@${name}`,
      mx.getUserId() === uId || roomAliasOrId === uId
    );
    replaceWithElement(editor, query.range, mentionEl);
    moveCursor(editor, true);
    requestClose();
  };

  const getName = (member: RoomMember) =>
    getMemberDisplayName(room, member.userId) ?? getMxIdLocalPart(member.userId) ?? member.userId;

  // The rows in the order shown; Enter and Tab accept the active one. A `room` query puts @room
  // first, and a query matching no member offers the user it spells.
  const options: MentionOption[] = [];
  if (query.text === 'room') options.push({ userId: roomAliasOrId, name: '@room' });
  if (autoCompleteMembers.length === 0) {
    const userId = userIdFromQueryText(mx, query.text);
    options.push({ userId, name: userId });
  } else {
    options.push(
      ...autoCompleteMembers.map((member) => ({
        userId: member.userId,
        name: getName(member),
        member,
      }))
    );
  }

  const activeIndex = useAutocompleteNavigation({
    count: options.length,
    resetKey: query.text,
    accept: (index) => handleAutocomplete(options[index].userId, options[index].name),
  });

  return (
    <AutocompleteMenu headerContent={<Text size="L400">Mentions</Text>} requestClose={requestClose}>
      {options.map(({ userId, name, member }, index) => {
        if (!member) {
          return (
            <UnknownMentionItem
              key={userId}
              userId={userId}
              name={name}
              active={index === activeIndex}
              handleAutocomplete={handleAutocomplete}
            />
          );
        }
        const avatarMxcUrl = member.getMxcAvatarUrl();
        const avatarUrl = avatarMxcUrl
          ? mx.mxcUrlToHttp(avatarMxcUrl, 32, 32, 'crop', undefined, false, useAuthentication)
          : undefined;
        return (
          <AutocompleteItem
            key={userId}
            active={index === activeIndex}
            onSelect={() => handleAutocomplete(userId, name)}
            after={
              <Text size="T200" priority="300" truncate>
                {userId}
              </Text>
            }
            before={
              <Avatar size="200">
                <UserAvatar
                  userId={userId}
                  src={avatarUrl ?? undefined}
                  alt={name}
                  renderFallback={() => <Icon size="50" src={Icons.User} filled />}
                />
              </Avatar>
            }
          >
            <Text style={{ flexGrow: 1 }} size="B400" truncate>
              {name}
            </Text>
          </AutocompleteItem>
        );
      })}
    </AutocompleteMenu>
  );
}
