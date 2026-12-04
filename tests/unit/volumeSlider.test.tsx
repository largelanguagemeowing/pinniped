// @vitest-environment jsdom
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/app/components/slider/Slider.css', () => ({ Slider: 'slider' }));

import { VolumeSlider, volumePercent } from '../../src/app/components/slider';

const renderers: ReactTestRenderer[] = [];
afterEach(() => {
  renderers.splice(0).forEach((r) => act(() => r.unmount()));
});

/** A controlled slider that keeps what it reports, as its settings do. */
const mount = (initial: number, max?: number) => {
  let volume = initial;
  let renderer!: ReactTestRenderer;
  const element = () => (
    <VolumeSlider
      aria-label="Volume"
      value={volume}
      max={max}
      onChange={(next) => {
        volume = next;
        act(() => renderer.update(element()));
      }}
    />
  );
  act(() => {
    renderer = create(element());
  });
  renderers.push(renderer);
  const input = () => renderer.root.findByType('input');
  return {
    volume: () => volume,
    thumb: () => Number(input().props.value),
    end: () => Number(input().props.max),
    /** Moves the thumb to `position`, as dragging or an arrow key does. */
    moveTo: (position: number) =>
      input().props.onChange({ currentTarget: { value: String(position) } }),
  };
};

describe('user volume (up to ×4)', () => {
  it('rests in the middle of the track at 100%, unchanged', () => {
    const slider = mount(1, 4);
    expect(slider.thumb()).toBe(slider.end() / 2);
    expect(volumePercent(slider.volume())).toBe(100);
  });

  it('ends at 200%, twice as loud heard: ×4', () => {
    const slider = mount(1, 4);
    slider.moveTo(slider.end());
    expect(slider.volume()).toBe(4);
    expect(volumePercent(slider.volume())).toBe(200);
  });

  it('is at 50% a quarter of the way along: ×0.25', () => {
    const slider = mount(1, 4);
    slider.moveTo(slider.end() / 4);
    expect(slider.volume()).toBe(0.25);
    expect(volumePercent(slider.volume())).toBe(50);
  });

  it('shows a volume set under the old ×2 limit at its own place', () => {
    const slider = mount(2, 4);
    expect(volumePercent(slider.volume())).toBe(141.4);
    expect(slider.thumb()).toBe(1414);
  });
});

describe.each([
  ['user volume', 4],
  ['a 0-100% volume', undefined],
])('%s', (_, max) => {
  it('stops on every step along the track and the label follows it in 0.1% steps', () => {
    const slider = mount(0, max);
    for (let position = 0; position <= slider.end(); position += 1) {
      slider.moveTo(position);
      expect(slider.thumb()).toBe(position);
      expect(volumePercent(slider.volume())).toBeCloseTo(position / 10, 6);
    }
  });

  it('leaves silence one arrow-key step at a time', () => {
    const slider = mount(0, max);
    slider.moveTo(1);
    expect(slider.volume()).toBeGreaterThan(0);
    slider.moveTo(slider.thumb() + 1);
    expect(slider.thumb()).toBe(2);
  });

  it('keeps the thumb at the end for a volume past its maximum', () => {
    const slider = mount(16, max);
    expect(slider.thumb()).toBe(slider.end());
  });
});
