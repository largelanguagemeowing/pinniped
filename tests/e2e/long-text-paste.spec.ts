import { expect, test } from '@playwright/test';
import { createRoom, leaveRooms } from './support/rooms';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('pasting text past the length limit attaches it as message.txt instead of inserting it', async ({
  page,
}) => {
  const roomId = await createRoom(page, { name: `long paste e2e ${Date.now()}` });
  const marker = `long paste ${Date.now()}`;
  const text = `${marker}\n${'lorem ipsum dolor sit amet\n'.repeat(200)}`;

  try {
    const editor = page.locator('[data-editable-name="RoomInput"]');
    await editor.click();
    await page.evaluate((t) => navigator.clipboard.writeText(t), text);
    await page.keyboard.press('ControlOrMeta+V');

    await expect(page.getByText('message.txt', { exact: true })).toBeVisible();
    await expect(editor).not.toContainText(marker);

    // a short paste still goes into the editor
    await page.evaluate(() => navigator.clipboard.writeText('short caption'));
    await page.keyboard.press('ControlOrMeta+V');
    await expect(editor).toContainText('short caption');

    await page.keyboard.press('Enter');
    const message = page.locator('[data-message-id]').filter({ hasText: 'message.txt' });
    await expect(message).toHaveCount(1);
    await expect(message).toContainText('short caption');

    await message.getByRole('button', { name: 'Open File' }).click();
    await expect(page.getByRole('code').filter({ hasText: marker })).toBeVisible();
  } finally {
    await leaveRooms(page, [roomId]);
  }
});
