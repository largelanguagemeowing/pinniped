import { MatrixEvent, Room, RoomEvent, RoomEventHandlerMap } from 'matrix-js-sdk';
import { useEffect, useMemo, useState } from 'react';
import { settingsAtom } from '../state/settings';
import { useSetting } from '../state/hooks/settings';
import { MessageEvent, StateEvent } from '../../types/matrix/room';
import { reactionOrEditEvent } from '../utils/room';
import { hidesBridgedEmbeds, isHiddenByPreference } from '../features/room/eventVisibility';
import { useUrlPreviewSetting } from './useUrlPreview';

export const useRoomLatestRenderedEvent = (room: Room) => {
  const [hideMembershipEvents] = useSetting(settingsAtom, 'hideMembershipEvents');
  const [hideNickAvatarEvents] = useSetting(settingsAtom, 'hideNickAvatarEvents');
  const [hideBridgedEmbeds] = useSetting(settingsAtom, 'hideBridgedEmbeds');
  const [showHiddenEvents] = useSetting(settingsAtom, 'showHiddenEvents');
  const previewsOn = useUrlPreviewSetting()(room);
  const preferences = useMemo(
    () => ({
      hideMembershipEvents,
      hideNickAvatarEvents,
      hideBridgedEmbeds: hidesBridgedEmbeds(hideBridgedEmbeds, previewsOn),
    }),
    [hideMembershipEvents, hideNickAvatarEvents, hideBridgedEmbeds, previewsOn]
  );
  const [latestEvent, setLatestEvent] = useState<MatrixEvent>();

  useEffect(() => {
    const getLatestEvent = (): MatrixEvent | undefined => {
      const liveEvents = room.getLiveTimeline().getEvents();
      for (let i = liveEvents.length - 1; i >= 0; i -= 1) {
        const evt = liveEvents[i];

        if (!evt) continue;
        if (reactionOrEditEvent(evt)) continue;
        if (isHiddenByPreference(evt, preferences)) continue;
        if (evt.getType() === StateEvent.RoomMember) return evt;

        if (
          evt.getType() === MessageEvent.RoomMessage ||
          evt.getType() === MessageEvent.RoomMessageEncrypted ||
          evt.getType() === MessageEvent.Sticker ||
          evt.getType() === StateEvent.RoomName ||
          evt.getType() === StateEvent.RoomTopic ||
          evt.getType() === StateEvent.RoomAvatar
        ) {
          return evt;
        }

        if (showHiddenEvents) return evt;
      }
      return undefined;
    };

    const handleTimelineEvent: RoomEventHandlerMap[RoomEvent.Timeline] = () => {
      setLatestEvent(getLatestEvent());
    };
    setLatestEvent(getLatestEvent());

    room.on(RoomEvent.Timeline, handleTimelineEvent);
    return () => {
      room.removeListener(RoomEvent.Timeline, handleTimelineEvent);
    };
  }, [room, preferences, showHiddenEvents]);

  return latestEvent;
};
