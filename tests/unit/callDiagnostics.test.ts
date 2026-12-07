import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BehaviorSubject } from 'rxjs';
import { createCallDiagnostics, STATS_WINDOW_MS } from '../../src/app/plugins/call/diagnostics';
import { ObservableScope } from '../../src/app/plugins/call/engine/state/ObservableScope';
import type { CallViewModel } from '../../src/app/plugins/call/engine/state/CallViewModel/CallViewModel';

const sampleConnection = vi.hoisted(() => vi.fn());
vi.mock('../../src/app/plugins/call/engine/livekit/callStats', () => ({ sampleConnection }));

const URL = 'https://sfu.example.org';

// Just the parts of the view model the diagnostics read.
const fakeCall = (connections: number) => {
  const vm = {
    livekitRoomItems$: new BehaviorSubject<unknown[]>([]),
    allConnections$: {
      value: {
        getConnections: () =>
          Array.from({ length: connections }, () => ({
            transport: { livekit_service_url: URL },
            livekitRoom: {},
          })),
      },
    },
  };
  return vm as unknown as CallViewModel;
};

describe('call diagnostics', () => {
  let scope: ObservableScope;
  beforeEach(() => {
    vi.useFakeTimers();
    scope = new ObservableScope();
    sampleConnection.mockReset();
    sampleConnection.mockResolvedValue({ url: URL, streams: [] });
  });
  afterEach(() => {
    scope.end();
    vi.useRealTimers();
  });

  it('takes a sample every second', async () => {
    const { stats$ } = createCallDiagnostics(scope, fakeCall(1));
    await vi.advanceTimersByTimeAsync(3000);
    expect(stats$.value.map((s) => s.connections.length)).toEqual([1, 1, 1]);
  });

  it('keeps only the stats window', async () => {
    const { stats$ } = createCallDiagnostics(scope, fakeCall(1));
    await vi.advanceTimersByTimeAsync(STATS_WINDOW_MS + 10_000);
    const times = stats$.value.map((s) => s.time);
    expect(Math.max(...times) - Math.min(...times)).toBeLessThan(STATS_WINDOW_MS);
  });

  it('skips a connection that cannot be sampled and a second with none left', async () => {
    sampleConnection.mockRejectedValueOnce(new Error('gone'));
    const { stats$ } = createCallDiagnostics(scope, fakeCall(2));
    await vi.advanceTimersByTimeAsync(1000);
    expect(stats$.value[0].connections).toHaveLength(1);

    sampleConnection.mockRejectedValue(new Error('gone'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(stats$.value).toHaveLength(1);
  });

  it('stops sampling when the call ends', async () => {
    const { stats$ } = createCallDiagnostics(scope, fakeCall(1));
    await vi.advanceTimersByTimeAsync(2000);
    scope.end();
    await vi.advanceTimersByTimeAsync(5000);
    expect(stats$.value).toHaveLength(2);
  });
});
