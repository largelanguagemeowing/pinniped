import { describe, expect, it } from 'vitest';
import { canSendRoomMessage, getRoomPermissionsAPI } from '../../src/app/hooks/useRoomPermissions';

const permissionsFor = (events: Record<string, number>) =>
  getRoomPermissionsAPI(new Set(), { users_default: 0, events_default: 0, events });

describe('canSendRoomMessage', () => {
  it('gates an encrypted room on m.room.encrypted', () => {
    const permissions = permissionsFor({ 'm.room.encrypted': 50 });
    expect(canSendRoomMessage(permissions, '@a:x', true)).toBe(false);
    expect(canSendRoomMessage(permissions, '@a:x', false)).toBe(true);
  });

  it('gates an unencrypted room on m.room.message', () => {
    const permissions = permissionsFor({ 'm.room.message': 50 });
    expect(canSendRoomMessage(permissions, '@a:x', false)).toBe(false);
    expect(canSendRoomMessage(permissions, '@a:x', true)).toBe(true);
  });

  it('lets room creators send either way', () => {
    const permissions = getRoomPermissionsAPI(new Set(['@a:x']), {
      events: { 'm.room.encrypted': 100, 'm.room.message': 100 },
    });
    expect(canSendRoomMessage(permissions, '@a:x', true)).toBe(true);
  });
});
