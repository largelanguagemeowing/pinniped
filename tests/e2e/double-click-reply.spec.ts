import { expect, test, type Locator, type Page } from '@playwright/test';
import { solidPng } from './support/images';
import { createRoom, leaveRooms, sendMessage } from './support/rooms';

const text = 'double click me';

/** The composer with the reply draft above it. */
const composer = (page: Page) =>
  page
    .locator('[data-editable-name="RoomInput"]')
    .locator('xpath=ancestor::*[.//button[@aria-label="Attach"]][1]/..');

const messageRow = (page: Page, eventId: string) => page.locator(`[data-message-id="${eventId}"]`);

/** Double clicks the padding of the nearest box around `content` that has some in its corner. */
const doubleClickPaddingAround = async (page: Page, content: Locator) => {
  const point = await content.evaluate((el) => {
    for (let box = el.parentElement; box; box = box.parentElement) {
      const rect = box.getBoundingClientRect();
      const corner = { x: rect.x + 3, y: rect.y + 3 };
      if (document.elementFromPoint(corner.x, corner.y) === box) return corner;
    }
    throw new Error('No padding around it');
  });
  await page.mouse.dblclick(point.x, point.y);
};

/** Pop-ups are rendered here, outside the message they belong to. */
const popUps = (page: Page) => page.locator('#portalContainer');

const openMessageMenu = async (page: Page, eventId: string) => {
  await messageRow(page, eventId).getByText(text, { exact: true }).click({ button: 'right' });
  await expect(popUps(page).getByRole('button', { name: 'Reply', exact: true })).toBeVisible();
};

let roomId: string;
test.beforeEach(async ({ page }) => {
  roomId = await createRoom(page, { name: `double click e2e ${Date.now()}` });
});
test.afterEach(async ({ page }) => {
  await leaveRooms(page, [roomId]);
});

test('double clicking the padding of a message starts a reply to it', async ({ page }) => {
  const eventId = await sendMessage(page, text);

  await doubleClickPaddingAround(page, messageRow(page, eventId).getByText(text, { exact: true }));

  await expect(composer(page).getByText(text, { exact: true })).toBeVisible();
});

test('double clicking the picture in the image viewer starts no reply', async ({ page }) => {
  const name = 'photo.png';
  const png = await solidPng(page, '#3a3');
  await page.getByRole('button', { name: 'Attach', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload a File', exact: true }).click();
  await (await chooser).setFiles([{ name, mimeType: 'image/png', buffer: Buffer.from(png) }]);
  await page.locator('[data-editable-name="RoomInput"]').click();
  await page.keyboard.press('Enter');

  await page.locator('[data-message-id^="$"]').getByAltText(name).click();
  const zoomIn = page.getByRole('button', { name: 'Zoom In', exact: true });
  await expect(zoomIn).toBeVisible();
  await popUps(page).getByAltText(name).dblclick();
  await page.keyboard.press('Escape');
  await expect(zoomIn).toBeHidden();

  await expect(composer(page).getByText(name)).toBeHidden();
});

const popUpCases = [
  {
    name: 'message menu',
    open: openMessageMenu,
    content: (page: Page) => popUps(page).getByRole('button', { name: 'Reply', exact: true }),
  },
  {
    name: 'emoji picker',
    open: async (page: Page, eventId: string) => {
      await messageRow(page, eventId).hover();
      await page.getByRole('button', { name: 'Add Reaction', exact: true }).click();
    },
    content: (page: Page) => popUps(page).getByPlaceholder('Search or Text Reaction'),
  },
  {
    name: 'read receipts',
    open: async (page: Page, eventId: string) => {
      await openMessageMenu(page, eventId);
      await popUps(page).getByRole('button', { name: 'Read Receipts', exact: true }).click();
    },
    content: (page: Page) => popUps(page).getByText('Seen by', { exact: true }),
  },
];

for (const { name, open, content } of popUpCases) {
  test(`double clicking the padding of the ${name} starts no reply`, async ({ page }) => {
    const eventId = await sendMessage(page, text);
    await open(page, eventId);
    await expect(content(page)).toBeVisible();

    await doubleClickPaddingAround(page, content(page));

    // still open, so the double click landed inside it
    await expect(content(page)).toBeVisible();
    await expect(composer(page).getByText(text, { exact: true })).toBeHidden();
  });
}
