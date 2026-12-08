import { describe, expect, it, vi } from 'vitest';
import { MatrixClient } from 'matrix-js-sdk';
import { migrateLegacyAccountData } from '../../src/app/state/accountDataMigration';

const client = (accountData: Record<string, unknown>) => {
  const set = vi.fn(async () => ({}));
  const mx = {
    getAccountData: (type: string) =>
      type in accountData ? { getContent: () => accountData[type] } : undefined,
    setAccountData: set,
  } as unknown as MatrixClient;
  return { mx, set };
};

describe('migrateLegacyAccountData', () => {
  const list = { rooms: { '!r:hs': { cats: {} } } };

  it('copies the unstable global pack list to the spec event', async () => {
    const { mx, set } = client({ 'im.ponies.emote_rooms': list });
    await migrateLegacyAccountData(mx);
    expect(set).toHaveBeenCalledWith('m.image_pack.rooms', list);
  });

  it('keeps a spec list that exists', async () => {
    const { mx, set } = client({
      'im.ponies.emote_rooms': list,
      'm.image_pack.rooms': { rooms: {} },
    });
    await migrateLegacyAccountData(mx);
    expect(set).not.toHaveBeenCalled();
  });

  it('copies the renamed room order once', async () => {
    const { mx, set } = client({ 'im.kibby.room_order': { a: 1 } });
    await migrateLegacyAccountData(mx);
    expect(set).toHaveBeenCalledWith('club.stablecat.pinniped.room_order', { a: 1 });
  });
});
