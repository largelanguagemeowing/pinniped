import React, { CSSProperties } from 'react';
import classNames from 'classnames';
import * as css from './Slider.css';

type SliderProps = {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  'aria-label': string;
  disabled?: boolean;
  className?: string;
};
export function Slider({
  value,
  min = 0,
  max = 1,
  step = 0.05,
  onChange,
  disabled,
  className,
  'aria-label': ariaLabel,
}: SliderProps) {
  const fill = ((value - min) / (max - min)) * 100;

  return (
    <input
      type="range"
      className={classNames(css.Slider, className)}
      aria-label={ariaLabel}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(evt) => onChange(Number(evt.currentTarget.value))}
      style={{ '--fill': `${fill}%` } as CSSProperties}
    />
  );
}

// Loudness is perceived roughly as a power of amplitude, so the slider travels
// in perceptual space and the volume is its square.
const VOLUME_EXPONENT = 2;
// Steps per 100% of perceived level; 0.1% resolution, so the low end is not coarse.
const STEPS_PER_UNIT = 1000;
// Fine enough that every step's gain maps back to that step.
const GAIN_DECIMALS = 1e6;

/** Perceived level of a linear gain, 1 being unchanged. */
const perceived = (gain: number): number => Math.max(0, gain) ** (1 / VOLUME_EXPONENT);

/**
 * How loud a linear gain is heard, in percent of unchanged, on the slider's 0.1% grid: ×4 is
 * 200%, ×0.25 is 50%. It moves in step with the slider's thumb.
 */
export function volumePercent(value: number): number {
  return Math.round(perceived(value) * STEPS_PER_UNIT) / (STEPS_PER_UNIT / 100);
}

type VolumeSliderProps = Omit<SliderProps, 'min' | 'max' | 'step' | 'value' | 'onChange'> & {
  /** Linear gain, 0..max. */
  value: number;
  max?: number;
  onChange: (volume: number) => void;
};
/** A slider for a linear volume/gain, travelling in 0.1% steps of perceived level. */
export function VolumeSlider({ value, max = 1, onChange, ...props }: VolumeSliderProps) {
  const steps = Math.round(perceived(max) * STEPS_PER_UNIT);
  const position = Math.min(steps, Math.round(perceived(value) * STEPS_PER_UNIT));
  return (
    <Slider
      {...props}
      min={0}
      max={steps}
      step={1}
      value={position}
      onChange={(next) =>
        onChange(
          Math.round((next / STEPS_PER_UNIT) ** VOLUME_EXPONENT * GAIN_DECIMALS) / GAIN_DECIMALS
        )
      }
    />
  );
}
