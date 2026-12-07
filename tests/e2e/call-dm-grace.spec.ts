import { expect, test, type Page } from '@playwright/test';
import { loginWithTestAccount, ownUserId, signIn } from './support/auth';
import { disconnectQuietly, fakeMedia, tearDownRoom } from './support/calls';
import { peerCredentials } from './support/env';
import { acceptDirectInvite, createDirectMessage, sendMessage } from './support/rooms';

test.use(fakeMedia());
test.skip(!process.env.E2E_PEER_USERNAME, 'needs a second account (E2E_PEER_USERNAME)');

const SECOND = 1000;
const MINUTE = 60 * SECOND;
// the call's ring lasts 90 s; the wait for the other person starts only once it is over
const RING_LIFETIME = 90 * SECOND;

// When the other person of a DM call leaves, the call waits five minutes for them to come back
// before it ends, also when the call has lasted longer than its ring. The caller's clock is fake
// so the waits do not run in real time.
test('a DM call stays up for five minutes after the other person leaves, then ends', async ({
  page,
  browser,
}) => {
  let caller: Page | undefined;
  let roomId: string | undefined;
  try {
    await loginWithTestAccount(page);
    caller = await signIn(browser, peerCredentials());
    // the timers of the call, the ring's among them, run on this clock
    await caller.clock.install();
    const userId = await ownUserId(page);
    roomId = await createDirectMessage(page, await ownUserId(caller));
    await acceptDirectInvite(caller, roomId);
    await sendMessage(page, `grace ${Date.now()}`);

    await caller.getByRole('button', { name: 'Call', exact: true }).click();
    await caller.getByRole('button', { name: 'Voice', exact: true }).click();
    await expect(caller.getByText('Voice Connected', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Answer', exact: true }).click();
    await expect(page.getByText('Voice Connected', { exact: true })).toBeVisible();
    const calleeTile = caller.locator(`[data-pinniped-user-id=${JSON.stringify(userId)}]`).first();
    await expect(calleeTile).toBeVisible();

    // the ring is over by the time they leave: only the wait for them to return ends the call
    await caller.clock.fastForward(RING_LIFETIME + SECOND);
    await expect(caller.getByText('Voice Connected', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Disconnect', exact: true }).click();
    await expect(calleeTile).toHaveCount(0);

    // still within the five minutes
    await caller.clock.fastForward(MINUTE);
    await expect(caller.getByText('Voice Connected', { exact: true })).toBeVisible();

    await caller.clock.fastForward(4 * MINUTE + 30 * SECOND);
    await expect(caller.getByText('Voice Connected', { exact: true })).toHaveCount(0);
  } finally {
    if (caller) await disconnectQuietly(caller);
    await tearDownRoom(roomId, page, caller ? [caller] : []);
  }
});
