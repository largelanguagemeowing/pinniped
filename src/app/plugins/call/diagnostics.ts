import { filter, interval, map, mergeMap, scan } from 'rxjs';

import { type CallStatsConnection, sampleConnection } from './engine/livekit/callStats';
import { undecryptableParticipants$ } from './engine/livekit/decryptionHealth';
import {
  type EncryptionEvent,
  encryptionEvents$,
  retainEncryptionEvents,
} from './engine/livekit/encryptionLog';
import { type Behavior } from './engine/state/Behavior';
import { type CallViewModel } from './engine/state/CallViewModel/CallViewModel';
import { type ObservableScope } from './engine/state/ObservableScope';

/** One second of WebRTC counters across every SFU connection of the call. */
export type CallStatsSample = { time: number; connections: CallStatsConnection[] };

/** How much stats history a call keeps for the stats view. */
export const STATS_WINDOW_MS = 5 * 60 * 1000;

const STATS_INTERVAL_MS = 1000;

/** The most encryption events kept; a key rotation or a failing stream can make many. */
const ENCRYPTION_LOG_LIMIT = 500;

export type CallDiagnostics = {
  /** WebRTC stats of the last {@link STATS_WINDOW_MS}, oldest first. */
  stats$: Behavior<CallStatsSample[]>;
  /** Key arrivals and decryption failures of the last {@link STATS_WINDOW_MS}, oldest first. */
  encryptionLog$: Behavior<EncryptionEvent[]>;
  /** Remote participants, by LiveKit identity, whose media cannot be decrypted at the moment. */
  undecryptable$: Behavior<ReadonlySet<string>>;
};

/** Samples every SFU connection, naming remote streams by Matrix user; null when none answered. */
async function sampleCall(vm: CallViewModel): Promise<CallStatsSample | null> {
  // When the counters were asked for, not when they arrived.
  const time = Date.now();
  const items = vm.livekitRoomItems$.value;
  const sampled = await Promise.all(
    vm.allConnections$.value.getConnections().map((c) => {
      const url = c.transport.livekit_service_url;
      const userIds = items.find((item) => item.url === url)?.userIds ?? {};
      return sampleConnection(url, c.livekitRoom, userIds).catch(() => null);
    })
  );
  const connections = sampled.filter((c): c is CallStatsConnection => c !== null);
  return connections.length === 0 ? null : { time, connections };
}

/** What the stats view and the call's decryption warnings show about a running call. */
export function createCallDiagnostics(scope: ObservableScope, vm: CallViewModel): CallDiagnostics {
  const stats$ = scope.behavior(
    interval(STATS_INTERVAL_MS).pipe(
      mergeMap(() => sampleCall(vm)),
      filter((sample): sample is CallStatsSample => sample !== null),
      scan<CallStatsSample, CallStatsSample[]>(
        (window, sample) => [
          ...window.filter((s) => s.time > sample.time - STATS_WINDOW_MS),
          sample,
        ],
        []
      )
    ),
    []
  );

  const rooms$ = vm.livekitRoomItems$.pipe(map((items) => items.map((item) => item.livekitRoom)));

  const encryptionLog$ = scope.behavior(
    encryptionEvents$(rooms$).pipe(
      map((event): EncryptionEvent => {
        const participant = vm.livekitRoomItems$.value
          .map((item) => (event.identity === undefined ? undefined : item.userIds[event.identity]))
          .find((userId) => userId !== undefined);
        return { ...event, participant };
      }),
      scan<EncryptionEvent, EncryptionEvent[]>(
        (log, event) =>
          retainEncryptionEvents(
            [...log, event],
            event.time - STATS_WINDOW_MS,
            ENCRYPTION_LOG_LIMIT
          ),
        []
      )
    ),
    []
  );

  const undecryptable$ = scope.behavior(
    undecryptableParticipants$(rooms$, stats$, STATS_INTERVAL_MS),
    new Set<string>()
  );

  return { stats$, encryptionLog$, undecryptable$ };
}
