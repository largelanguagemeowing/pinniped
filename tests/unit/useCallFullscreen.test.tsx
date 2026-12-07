// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { createStore, Provider, useAtomValue } from 'jotai';
import { CallFullscreen, useCallFullscreen } from '../../src/app/features/call/useCallFullscreen';
import { callFullscreenAtom } from '../../src/app/state/call';

let fullscreenElement: Element | null = null;

beforeEach(() => {
  fullscreenElement = null;
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => fullscreenElement,
  });
  document.documentElement.requestFullscreen = vi.fn(async () => {
    fullscreenElement = document.documentElement;
    document.dispatchEvent(new Event('fullscreenchange'));
  });
  document.exitFullscreen = vi.fn(async () => {
    fullscreenElement = null;
    document.dispatchEvent(new Event('fullscreenchange'));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

type Harness = { fullscreen: CallFullscreen; layout: boolean };

const setup = () => {
  const store = createStore();
  const current = {} as Harness;
  function Probe() {
    current.fullscreen = useCallFullscreen();
    current.layout = useAtomValue(callFullscreenAtom);
    return null;
  }
  let renderer: ReactTestRenderer;
  act(() => {
    renderer = create(
      <Provider store={store}>
        <Probe />
      </Provider>
    );
  });
  return { store, result: { current }, unmount: () => act(() => renderer.unmount()) };
};

describe('useCallFullscreen', () => {
  it('hides the app chrome in windowed mode without fullscreening the window', () => {
    const { result } = setup();
    act(() => result.current.fullscreen.toggleWindowed());
    expect(result.current.layout).toBe(true);
    expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
  });

  it('keeps the windowed mode when the window leaves fullscreen', async () => {
    const { result } = setup();
    act(() => result.current.fullscreen.toggleWindowed());
    await act(async () => {
      await document.documentElement.requestFullscreen();
    });
    await act(async () => {
      await document.exitFullscreen();
    });
    expect(result.current.layout).toBe(true);
    expect(result.current.fullscreen.windowed).toBe(true);
  });

  it('leaves the windowed mode through the fullscreen toggle', () => {
    const { result } = setup();
    act(() => result.current.fullscreen.toggleWindowed());
    act(() => result.current.fullscreen.toggle());
    expect(result.current.layout).toBe(false);
    expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
  });

  it('leaves both modes when the call view goes away', () => {
    const { result, unmount, store } = setup();
    act(() => result.current.fullscreen.toggleWindowed());
    unmount();
    expect(store.get(callFullscreenAtom)).toBe(false);
  });
});
