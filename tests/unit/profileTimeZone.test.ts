import { describe, expect, it } from 'vitest';
import {
  getProfileTimeZone,
  getTimeZoneWriteKey,
  isTimeZone,
  USER_PROFILE_FIELDS,
} from '../../src/types/matrix/profile';
import { timeHourMinuteInZone } from '../../src/app/utils/time';

describe('getProfileTimeZone', () => {
  it('reads the stable field', () => {
    expect(getProfileTimeZone({ 'm.tz': 'Europe/Berlin' })).toBe('Europe/Berlin');
  });

  it('reads the unstable field', () => {
    expect(getProfileTimeZone({ 'us.cloke.msc4175.tz': 'Asia/Tokyo' })).toBe('Asia/Tokyo');
  });

  it('prefers the stable field when both are set', () => {
    expect(
      getProfileTimeZone({ 'm.tz': 'Europe/Berlin', 'us.cloke.msc4175.tz': 'Asia/Tokyo' })
    ).toBe('Europe/Berlin');
  });

  it('falls back to the other field when one holds no time zone', () => {
    expect(getProfileTimeZone({ 'm.tz': 'Not/AZone', 'us.cloke.msc4175.tz': 'Asia/Tokyo' })).toBe(
      'Asia/Tokyo'
    );
  });

  it.each([
    [{}],
    [{ 'm.tz': 5 }],
    [{ 'm.tz': '' }],
    [{ 'm.tz': 'Mars/Olympus' }],
    [{ 'm.tz': {} }],
  ])('finds nothing in %j', (profile) => {
    expect(getProfileTimeZone(profile)).toBeUndefined();
  });

  it('is part of the profile fields the sync carries', () => {
    expect(USER_PROFILE_FIELDS).toEqual(expect.arrayContaining(['m.tz', 'us.cloke.msc4175.tz']));
  });
});

describe('isTimeZone', () => {
  it('accepts IANA names and UTC', () => {
    expect(isTimeZone('America/New_York')).toBe(true);
    expect(isTimeZone('UTC')).toBe(true);
  });

  it('rejects names the runtime does not know and non-strings', () => {
    expect(isTimeZone('Berlin')).toBe(false);
    expect(isTimeZone(undefined)).toBe(false);
  });
});

describe('getTimeZoneWriteKey', () => {
  it('writes the stable key from spec v1.16 on', () => {
    expect(getTimeZoneWriteKey(['v1.15', 'v1.16'])).toBe('m.tz');
  });

  it('writes the unstable key before that', () => {
    expect(getTimeZoneWriteKey(['v1.15'])).toBe('us.cloke.msc4175.tz');
  });
});

describe('timeHourMinuteInZone', () => {
  const noonUtc = Date.UTC(2026, 11, 8, 12, 0);

  it('shows the wall clock of the zone', () => {
    expect(timeHourMinuteInZone(noonUtc, 'Asia/Tokyo', true)).toBe('21:00');
    expect(timeHourMinuteInZone(noonUtc, 'America/New_York', true)).toBe('07:00');
  });

  it('follows daylight saving time', () => {
    const summerNoonUtc = Date.UTC(2026, 6, 8, 12, 0);
    expect(timeHourMinuteInZone(summerNoonUtc, 'America/New_York', true)).toBe('08:00');
  });

  it('shows midnight as 00 on the 24 hour clock', () => {
    expect(timeHourMinuteInZone(Date.UTC(2026, 11, 8, 0, 5), 'UTC', true)).toBe('00:05');
  });

  it('uses am and pm on the 12 hour clock', () => {
    expect(timeHourMinuteInZone(noonUtc, 'Asia/Tokyo', false)).toMatch(/^9:00\s?PM$/);
  });
});
