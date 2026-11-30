import { expect, test } from '@playwright/test';
import { createRoom, leaveRooms } from './support/rooms';

test('a file sent while it is still uploading leaves the composer, shows as pending, then goes out with its caption', async ({
  page,
}) => {
  const roomId = await createRoom(page, { name: `upload e2e ${Date.now()}` });
  const caption = `caption ${Date.now()}`;

  // the server answers the upload only when this test lets it
  let uploadRequested: () => void = () => undefined;
  const uploadStarted = new Promise<void>((resolve) => {
    uploadRequested = resolve;
  });
  let releaseUpload: () => void = () => undefined;
  const uploadMayFinish = new Promise<void>((resolve) => {
    releaseUpload = resolve;
  });
  await page.route(/\/_matrix\/(client|media)\/.*\/upload/, async (route) => {
    uploadRequested();
    await uploadMayFinish;
    await route.continue();
  });

  try {
    await page.getByRole('button', { name: 'Attach', exact: true }).click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload a File', exact: true }).click();
    await (
      await chooser
    ).setFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('some notes'),
    });
    // the upload starts by itself, before anything is sent
    await uploadStarted;

    const editor = page.locator('[data-editable-name="RoomInput"]');
    await editor.click();
    await page.keyboard.type(caption);
    await page.keyboard.press('Enter');

    // the composer is free again while the file is still on its way
    await expect(editor).not.toContainText(caption);
    const pending = page.locator('[data-pending-send]');
    await expect(pending).toContainText(caption);
    await expect(pending).toContainText('notes.txt');
    await expect(page.locator('[data-message-id]').filter({ hasText: caption })).toHaveCount(0);

    releaseUpload();
    const message = page.locator('[data-message-id]').filter({ hasText: 'notes.txt' });
    await expect(message).toHaveCount(1);
    await expect(message).toContainText(caption);
    await expect(pending).toHaveCount(0);
  } finally {
    await leaveRooms(page, [roomId]);
  }
});
