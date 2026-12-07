/*
Copyright 2025 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import {
  type CallMembership,
  type IRTCNotificationContent,
  type MatrixRTCSession,
  MatrixRTCSessionEvent,
} from 'matrix-js-sdk/lib/matrixrtc';
import {
  combineLatest,
  concat,
  distinctUntilChanged,
  EMPTY,
  endWith,
  filter,
  fromEvent,
  ignoreElements,
  map,
  merge,
  NEVER,
  type Observable,
  of,
  pairwise,
  scan,
  startWith,
  switchMap,
  takeUntil,
  timer,
} from 'rxjs';
import {
  type EventTimelineSetHandlerMap,
  EventType,
  type Room as MatrixRoom,
  RoomEvent,
} from 'matrix-js-sdk';

import { type Behavior } from '../Behavior';
import { type Epoch, mapEpoch, type ObservableScope } from '../ObservableScope';

/** How long everyone else must stay gone before an auto-leave call ends. */
export const ALL_OTHERS_LEFT_GRACE_MS = 5 * 60_000;

export type AutoLeaveReason = 'allOthersLeft' | 'timeout' | 'decline';
export type CallPickupState = 'unknown' | 'ringing' | 'timeout' | 'decline' | 'success' | 'none';

export type CallNotificationWrapper = {
  event_id: string;
} & IRTCNotificationContent;

export function createSentCallNotification$(
  scope: ObservableScope,
  matrixRTCSession: MatrixRTCSession
): Behavior<CallNotificationWrapper | null> {
  const sentCallNotification$ = scope.behavior(
    fromEvent(matrixRTCSession, MatrixRTCSessionEvent.DidSendCallNotification),
    null
  ) as Behavior<CallNotificationWrapper | null>;
  return sentCallNotification$;
}

export function createReceivedDecline$(
  matrixRoom: MatrixRoom
): Observable<Parameters<EventTimelineSetHandlerMap[RoomEvent.Timeline]>> {
  return (
    fromEvent(matrixRoom, RoomEvent.Timeline) as Observable<
      Parameters<EventTimelineSetHandlerMap[RoomEvent.Timeline]>
    >
  ).pipe(filter(([event]) => event.getType() === EventType.RTCDecline));
}

export interface Props {
  scope: ObservableScope;
  memberships$: Behavior<Epoch<CallMembership[]>>;
  sentCallNotification$: Observable<CallNotificationWrapper | null>;
  receivedDecline$: Observable<Parameters<EventTimelineSetHandlerMap[RoomEvent.Timeline]>>;
  options: { waitForCallPickup?: boolean; autoLeaveWhenOthersLeft?: boolean };
  localUser: { deviceId: string; userId: string };
}

/**
 * @returns two observables:
 * `callPickupState$` The current call pickup state of the call.
 *  - "unknown": The client has not yet sent the notification event. We don't know if it will because it first needs to send its own membership.
 *     Then we can conclude if we were the first one to join or not.
 *  - "ringing": The call is ringing on other devices in this room (This client should give audiovisual feedback that this is happening).
 *  - "timeout": No-one picked up in the defined time this call should be ringing on others devices.
 *     The call failed. If desired this can be used as a trigger to exit the call.
 *  - "success": Someone else joined. The call is in a normal state. No audiovisual feedback.
 *  - "none": the call does not wait for anyone to pick up, so there is no waiting state.
 *
 * `autoLeave$` An observable that emits the reason when the call should be automatically left.
 *  - if options.autoLeaveWhenOthersLeft is set to true it emits when all others left.
 *  - if options.waitForCallPickup is set to true it emits if noone picked up the ring or if the ring got declined.
 *  - if options.autoLeaveWhenOthersLeft && options.waitForCallPickup is false it will never emit.
 *
 */
export function createCallNotificationLifecycle$({
  scope,
  memberships$,
  sentCallNotification$,
  receivedDecline$,
  options,
  localUser,
}: Props): {
  callPickupState$: Behavior<CallPickupState>;
  autoLeave$: Observable<AutoLeaveReason>;
} {
  /**
   * Whether some Matrix user other than ourself is joined to the call.
   */
  const someoneElseJoined$ = memberships$.pipe(
    mapEpoch((ms) => ms.some((m) => m.userId !== localUser.userId))
  ) as Behavior<Epoch<boolean>>;

  // Someone else's membership vanishing is not proof they left: an app that is
  // closed without hanging up keeps its membership until the server fires its
  // delayed leave event, and is usually reopened soon after. Only give up on the
  // call once everyone else has stayed gone for a grace period.
  const allOthersLeft$ = someoneElseJoined$.pipe(
    map(({ value }) => value),
    distinctUntilChanged(),
    pairwise(),
    // switchMap drops a pending timer as soon as someone else shows up again.
    switchMap(([prev, current]) => (prev && !current ? timer(ALL_OTHERS_LEFT_GRACE_MS) : EMPTY)),
    map(() => {})
  );

  /**
   * The state of the current ringing attempt, if the RTC session is indeed
   * ringing the remote participant's devices. Otherwise `null`.
   */
  const remoteRingState$: Behavior<'ringing' | 'timeout' | 'decline' | null> = scope.behavior(
    sentCallNotification$.pipe(
      filter(
        (notificationEventArgs: CallNotificationWrapper | null) =>
          // only care about new events (legacy do not have decline pattern)
          notificationEventArgs?.notification_type === 'ring'
      ),
      map((e) => e as CallNotificationWrapper),
      switchMap((notificationEvent) => {
        const lifetimeMs = notificationEvent?.lifetime ?? 0;
        return concat(
          lifetimeMs === 0
            ? // If no lifetime, skip the ring state
              of(null)
            : // Ring until lifetime ms have passed
              timer(lifetimeMs).pipe(ignoreElements(), startWith('ringing' as const)),
          // The notification lifetime has timed out, meaning ringing has likely
          // stopped on all receiving clients.
          of('timeout' as const),
          // This makes sure we will not drop into the `endWith("decline" as const)` state
          NEVER
        ).pipe(
          takeUntil(
            receivedDecline$.pipe(
              filter(
                ([event]) =>
                  event.getRelation()?.rel_type === 'm.reference' &&
                  event.getRelation()?.event_id === notificationEvent.event_id &&
                  event.getSender() !== localUser.userId &&
                  callPickupState$.value !== 'timeout'
              )
            )
          ),
          endWith('decline' as const)
        );
      })
    ),
    null
  );

  /**
   * Whether someone else has joined at any point. Ringing is over once they have: if they leave
   * again, the call is not ringing and has not timed out, and `allOthersLeft$` decides its end.
   */
  const someoneElseHasJoined$ = scope.behavior(
    someoneElseJoined$.pipe(
      map(({ value }) => value),
      scan((joined, now) => joined || now, false)
    ),
    false
  );

  const callPickupState$ = scope.behavior(
    options.waitForCallPickup === true
      ? combineLatest([someoneElseHasJoined$, remoteRingState$], (someoneElseHasJoined, ring) => {
          if (someoneElseHasJoined) {
            return 'success' as const;
          }
          // Show the ringing state of the most recent ringing attempt.
          // as long as we have not yet sent an RTC notification event or noone else joined,
          // ring will be null -> callPickupState$ = unknown.
          return ring ?? ('unknown' as const);
        })
      : NEVER,
    'none'
  );

  const autoLeave$ = merge(
    options.autoLeaveWhenOthersLeft === true
      ? allOthersLeft$.pipe(map(() => 'allOthersLeft' as const))
      : NEVER,
    callPickupState$.pipe(filter((state) => state === 'timeout' || state === 'decline'))
  );
  return { autoLeave$, callPickupState$ };
}
