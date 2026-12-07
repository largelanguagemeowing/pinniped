import { describe, expect, it, vi } from 'vitest';
import { createStore } from 'jotai';
import type { Call, CallEnd } from '../../src/app/plugins/call/Call';
import type { ElementCallError } from '../../src/app/plugins/call/engine/utils/errors';
import { callAtom, callFailureAtom } from '../../src/app/state/call';

// A call that ends when the test says so; disposing it ends it as the real one does.
const fakeCall = (roomId = '!room:example.org') => {
  let end!: (value: CallEnd) => void;
  const left = new Promise<CallEnd>((resolve) => {
    end = resolve;
  });
  const dispose = vi.fn(() => end({ reason: 'disposed' }));
  return { call: { roomId, left, dispose } as unknown as Call, end, dispose };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('callAtom', () => {
  it('removes a call that ends', async () => {
    const store = createStore();
    const { call, end } = fakeCall();
    store.set(callAtom, call);
    end({ reason: 'user' });
    await settle();
    expect(store.get(callAtom)).toBeUndefined();
    expect(store.get(callFailureAtom)).toBeUndefined();
  });

  it('keeps the error that ended a call for its room', async () => {
    const store = createStore();
    const { call, end } = fakeCall('!broken:example.org');
    const error = new Error('lost') as unknown as ElementCallError;
    store.set(callAtom, call);
    end({ reason: 'error', error });
    await settle();
    expect(store.get(callAtom)).toBeUndefined();
    expect(store.get(callFailureAtom)).toEqual({ roomId: '!broken:example.org', error });
  });

  it('disposes the previous call for a new one, which stays', async () => {
    const store = createStore();
    const first = fakeCall();
    const second = fakeCall();
    store.set(callAtom, first.call);
    store.set(callAtom, second.call);
    await settle();
    expect(first.dispose).toHaveBeenCalledOnce();
    expect(store.get(callAtom)).toBe(second.call);
  });

  it('clears the failure of the last call when another starts', async () => {
    const store = createStore();
    const failed = fakeCall();
    store.set(callAtom, failed.call);
    failed.end({ reason: 'error', error: new Error('x') as unknown as ElementCallError });
    await settle();
    store.set(callAtom, fakeCall().call);
    expect(store.get(callFailureAtom)).toBeUndefined();
  });
});
