import { M_POLL_END, type MatrixEvent } from 'matrix-js-sdk';
import { MessageEvent, StateEvent } from '../../../types/matrix/room';
import { isOoyeEmbed } from '../../utils/ooye';
import { isMembershipChanged, reactionOrEditEvent } from '../../utils/room';

export type EventVisibilityOpts = {
  ignoredUsers: ReadonlySet<string>;
  showHiddenEvents: boolean;
  hideMembershipEvents: boolean;
  hideNickAvatarEvents: boolean;
  hideBridgedEmbeds: boolean;
  // whether the timeline has a dedicated renderer for this event type
  hasRenderer: (eventType: string) => boolean;
};

export type HidePreferences = Pick<
  EventVisibilityOpts,
  'hideMembershipEvents' | 'hideNickAvatarEvents' | 'hideBridgedEmbeds'
>;

/**
 * Whether the bridge's link cards are hidden: when the user asks for it, and whenever link
 * previews show, since those show the same links.
 */
export const hidesBridgedEmbeds = (hideSetting: boolean, previewsOn: boolean): boolean =>
  hideSetting || previewsOn;

/** The events the user's settings hide; every view of the timeline applies the same rules. */
export const isHiddenByPreference = (mEvent: MatrixEvent, prefs: HidePreferences): boolean => {
  const type = mEvent.getType();
  if (type === StateEvent.RoomMember) {
    return isMembershipChanged(mEvent) ? prefs.hideMembershipEvents : prefs.hideNickAvatarEvents;
  }
  return (
    prefs.hideBridgedEmbeds && type === MessageEvent.RoomMessage && isOoyeEmbed(mEvent.getContent())
  );
};

/**
 * Whether the timeline draws nothing for `mEvent`. The single source for that decision: the
 * renderer skips these events, and the window that follows the live end must not slide for them.
 * Encrypted events count as visible; what they decrypt to is only known to their renderer.
 */
export const isEventHidden = (mEvent: MatrixEvent, opts: EventVisibilityOpts): boolean => {
  const sender = mEvent.getSender();
  if (sender && opts.ignoredUsers.has(sender)) return true;
  if (mEvent.isRedacted() && !opts.showHiddenEvents) return true;
  if (reactionOrEditEvent(mEvent) || mEvent.isRedaction()) return true;

  const type = mEvent.getType();
  if (type === StateEvent.RoomMember) return isHiddenByPreference(mEvent, opts);
  if (M_POLL_END.matches(type)) return !mEvent.getRelation()?.event_id;
  if (type === StateEvent.GroupCallMemberPrefix) {
    // a call member event that only refreshes an existing membership
    return Boolean(mEvent.getContent().application && 'application' in mEvent.getPrevContent());
  }
  if (isHiddenByPreference(mEvent, opts)) return true;
  if (opts.hasRenderer(type)) return false;

  // generic renderers for events without a dedicated one
  if (!opts.showHiddenEvents) return true;
  if (typeof mEvent.getStateKey() === 'string') return false;
  return Object.keys(mEvent.getContent()).length === 0 || Boolean(mEvent.getRelation());
};
