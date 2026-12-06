import { expect, test, type Locator, type Page } from '@playwright/test';
import { createRoom, leaveRooms } from './support/rooms';

let roomId: string;
test.beforeEach(async ({ page }) => {
  roomId = await createRoom(page, { name: `autocomplete e2e ${Date.now()}` });
});
test.afterEach(async ({ page }) => {
  await leaveRooms(page, [roomId]);
});

const editorOf = (page: Page): Locator => page.locator('[data-editable-name="RoomInput"]');

/** Types `:smile`, which lists :smile: then :smile_cat: and others; returns the menu's rows. */
async function openEmojiMenu(page: Page): Promise<Locator> {
  const editor = editorOf(page);
  await editor.click();
  await editor.pressSequentially(':smile');
  const items = page.getByRole('button').filter({ hasText: /:[a-z_]+:$/ });
  await expect(items.nth(2)).toBeVisible();
  return items;
}

test('the first emoji is active, and the arrows move the active emoji while typing continues', async ({
  page,
}) => {
  const items = await openEmojiMenu(page);
  await expect(items.first()).toHaveAttribute('aria-pressed', 'true');

  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(items.first()).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowUp');
  await expect(items.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(items.last()).toHaveAttribute('aria-pressed', 'true');

  // focus never left the editor: more typing narrows the list and starts over at the first
  await expect(editorOf(page)).toBeFocused();
  await page.keyboard.type('_cat');
  await expect(items.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(items.first()).toContainText(':smile_cat:');
});

test('Enter and Tab accept the active emoji', async ({ page }) => {
  const editor = editorOf(page);
  const items = await openEmojiMenu(page);
  await expect(items.nth(1)).toContainText(':smile_cat:');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(items.first()).toBeHidden();
  await expect(editor).toContainText('😸');
  // the message was not sent
  await expect(editor).not.toBeEmpty();

  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await openEmojiMenu(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(editor).toContainText('😸');
});

test('clicking an emoji accepts it, and Escape closes the menu', async ({ page }) => {
  const editor = editorOf(page);
  const items = await openEmojiMenu(page);
  await items.nth(1).click();
  await expect(items.first()).toBeHidden();
  await expect(editor).toContainText('😸');

  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await openEmojiMenu(page);
  await page.keyboard.press('Escape');
  await expect(items.first()).toBeHidden();
  await expect(editor).toContainText(':smile');
});

test('the command menu moves and accepts the same way', async ({ page }) => {
  const editor = editorOf(page);
  await editor.click();
  await editor.pressSequentially('/');
  const items = page.getByRole('button').filter({ hasText: /^\/[a-z]+/ });
  await expect(items.nth(2)).toBeVisible();
  const second = (await items.nth(1).innerText()).split('\n')[0];

  await expect(items.first()).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(items.first()).toBeHidden();
  await expect(editor).toContainText(second);
});

test('the room menu lists the rooms, and the arrows choose which one Enter mentions', async ({
  page,
}) => {
  // a second room, newest of the two, so the menu has two rows
  const otherId = await createRoom(page, { name: `autocomplete e2e other ${Date.now()}` });
  try {
    const editor = editorOf(page);
    await editor.click();
    await editor.pressSequentially('#autocomplete');
    const menu = page
      .locator('div')
      .filter({ has: page.getByText('Rooms', { exact: true }) })
      .last();
    const rows = menu.locator('button[aria-pressed]');
    await expect(rows.nth(1)).toBeVisible();
    await expect(rows.first()).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('ArrowDown');
    await expect(rows.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(rows.first()).toHaveAttribute('aria-pressed', 'false');
    const second = (await rows.nth(1).innerText()).split('\n')[0];
    await page.keyboard.press('Enter');
    await expect(rows.first()).toBeHidden();
    await expect(editor).toContainText(second);
  } finally {
    await leaveRooms(page, [otherId]);
  }
});

test('pressing outside the menu closes it', async ({ page }) => {
  const items = await openEmojiMenu(page);
  await page.mouse.click(700, 200);
  await expect(items.first()).toBeHidden();
});
