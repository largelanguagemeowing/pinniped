import { expect, test, type Locator, type Page } from '@playwright/test';
import { ownUserId, signIn } from './support/auth';
import { e2eCredentials, peerCredentials } from './support/env';
import {
  acceptDirectInvite,
  createDirectMessage,
  leaveRooms,
  openHome,
  sendMessage,
} from './support/rooms';

// `user` archives the chat they share with `peer`, each signed in on a device of their own; the
// tests run in order on these two sessions.
test.skip(!process.env.E2E_PEER_USERNAME, 'needs a second account (E2E_PEER_USERNAME)');
test.describe.configure({ mode: 'serial' });

let user: Page;
let peer: Page;
let roomId: string;
/** The bodies of the user's sync responses, to tell when an event has reached their client. */
const userSyncs: string[] = [];

type ShownNotification = { title: string; body?: string; tag?: string };

/** Desktop notifications are granted, and each one the app shows is recorded. */
const recordNotifications = () => {
  const shown: ShownNotification[] = [];
  class RecordedNotification {
    static permission = 'granted';

    static requestPermission = async () => 'granted';

    onclick: unknown = null;

    constructor(title: string, options?: NotificationOptions) {
      shown.push({ title, body: options?.body, tag: options?.tag });
    }

    close() {}
  }
  Object.defineProperty(window, 'Notification', { value: RecordedNotification, writable: true });
  Object.defineProperty(window, 'shownNotifications', { value: shown });
};

/** The bodies of the desktop notifications shown for the chat. */
const chatNotifications = (page: Page): Promise<(string | undefined)[]> =>
  page.evaluate(
    (tag) =>
      (window as unknown as { shownNotifications: ShownNotification[] }).shownNotifications
        .filter((notification) => notification.tag === tag)
        .map((notification) => notification.body),
    roomId
  );

const dmRow = (page: Page): Locator =>
  page.locator(`a[href^=${JSON.stringify(`/home/${encodeURIComponent(roomId)}`)}]`);

/** The Archived link; its name includes the unread count when there is one. */
const archivedLink = (page: Page): Locator => page.getByRole('link', { name: /^Archived( \d+)?$/ });

/** The chat's entry on the Archived page, by its Unarchive button: the page lists only this one. */
const unarchiveButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Unarchive', exact: true });

/** Archives the chat from the menu of its row in the Home list. */
async function archiveFromRow(page: Page): Promise<void> {
  await dmRow(page).hover();
  await dmRow(page)
    .locator('..')
    .getByRole('button', { name: 'More Options', exact: true })
    .click();
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
}

test.beforeAll(async ({ browser }) => {
  user = await signIn(browser, e2eCredentials);
  peer = await signIn(browser, peerCredentials());
  roomId = await createDirectMessage(user, await ownUserId(peer));
  await acceptDirectInvite(peer, roomId);

  await user.context().addInitScript(recordNotifications);
  user.on('response', (response) => {
    if (!new URL(response.url()).pathname.endsWith('/client/v3/sync')) return;
    response.text().then(
      (body) => userSyncs.push(body),
      () => undefined
    );
  });
  await user.reload();
  await openHome(user);
});

test.afterAll(async () => {
  if (roomId) {
    await leaveRooms(peer, [roomId]).catch(() => undefined);
    await leaveRooms(user, [roomId]);
  }
  await user?.context().close();
  await peer?.context().close();
});

test('archiving moves the chat out of the list onto the Archived page, and it stays there', async () => {
  await expect(dmRow(user)).toBeVisible();
  await expect(archivedLink(user)).toHaveCount(0);
  await archiveFromRow(user);
  await expect(dmRow(user)).toHaveCount(0);

  await archivedLink(user).click();
  await expect(unarchiveButton(user)).toBeVisible();

  // the archive is the account's, so a fresh start of the app still has it
  await user.reload();
  await expect(unarchiveButton(user)).toBeVisible();
  await expect(dmRow(user)).toHaveCount(0);

  // the chat opens from the page, and the link stays selected while it is open
  await user.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(user.locator('[data-editable-name="RoomInput"]')).toBeVisible();
  await expect(archivedLink(user).locator('..')).toHaveAttribute('aria-selected', 'true');
  await expect(dmRow(user)).toHaveCount(0);
  await archivedLink(user).click();
});

test('an archived chat does not notify and counts on the Archived link only; unarchived, it counts and notifies as before', async () => {
  const silent = `while archived ${Date.now()}`;
  const silentId = await sendMessage(peer, silent);
  await expect.poll(() => userSyncs.some((body) => body.includes(silentId))).toBe(true);
  await expect(archivedLink(user).getByText('1', { exact: true })).toBeVisible();
  // the chat's entry on the page counts it too, beside its buttons
  await expect(unarchiveButton(user).locator('..').getByText('1', { exact: true })).toBeVisible();
  expect(await chatNotifications(user)).toEqual([]);

  await unarchiveButton(user).click();
  await expect(user.getByText('No Archived Chats', { exact: true })).toBeVisible();
  await expect(archivedLink(user).locator('..')).toHaveAttribute('aria-selected', 'true');
  await expect(archivedLink(user).getByText(/^\d+$/)).toHaveCount(0);
  // the message that came in while archived is unread now, but was never notified
  await user.mouse.move(1, 1);
  await expect(dmRow(user).getByText('1', { exact: true })).toBeVisible();

  const notified = `after unarchiving ${Date.now()}`;
  await sendMessage(peer, notified);
  await expect.poll(() => chatNotifications(user)).toEqual([notified]);
});
