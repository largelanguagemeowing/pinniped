import { devices, expect, test } from '@playwright/test';
import { createRoom, leaveRooms } from './support/rooms';

test.use({ ...devices['Pixel 5'] });

test('keeps the mobile composer focused while sending', async ({ page }) => {
  const roomId = await createRoom(page, { name: `mobile composer e2e ${Date.now()}` });

  try {
    const editor = page.locator('[data-editable-name="RoomInput"]');
    await expect(editor).toBeVisible();
    await editor.click();
    await editor.pressSequentially('mobile composer focus test');

    await editor.evaluate((element) => {
      element.setAttribute('data-blur-count', '0');
      element.addEventListener('blur', () => {
        const blurCount = Number(element.getAttribute('data-blur-count'));
        element.setAttribute('data-blur-count', String(blurCount + 1));
      });
    });

    const sendResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        /\/send\/m\.room\.message\//.test(decodeURIComponent(response.url()))
    );
    const composer = editor.locator('xpath=ancestor::div[.//button][1]');
    const sendButton = composer.locator('button').last();
    await sendButton.tap();

    await expect(editor).not.toContainText('mobile composer focus test');
    await expect(editor).toBeFocused();
    await expect(editor).toHaveAttribute('data-blur-count', '0');

    const sendResponse = await sendResponsePromise;
    expect(sendResponse.ok()).toBe(true);
  } finally {
    await leaveRooms(page, [roomId]);
  }
});

test('Enter adds a line break on mobile and the send button sends', async ({ page }) => {
  const roomId = await createRoom(page, { name: `mobile enter e2e ${Date.now()}` });

  try {
    const sends: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'PUT' && /\/send\/m\.room\.message\//.test(request.url())) {
        sends.push(request.url());
      }
    });

    const editor = page.locator('[data-editable-name="RoomInput"]');
    await expect(editor).toBeVisible();
    await editor.click();
    await editor.pressSequentially('first');
    await editor.press('Enter');
    await editor.pressSequentially('second');

    await expect(editor.locator('> *')).toHaveCount(2);
    expect(sends).toHaveLength(0);

    await page.getByRole('button', { name: 'Send', exact: true }).tap();
    await expect.poll(() => sends.length).toBe(1);
    await expect(editor).not.toContainText('second');
  } finally {
    await leaveRooms(page, [roomId]);
  }
});
