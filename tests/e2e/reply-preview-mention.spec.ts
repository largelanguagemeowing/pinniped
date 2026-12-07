import { expect, test } from '@playwright/test';
import { ownUserId } from './support/auth';
import { createRoom, leaveRooms } from './support/rooms';

test('a mention in a reply preview, composing or sent, shows the display name instead of the full user ID', async ({
  page,
}) => {
  const roomId = await createRoom(page, { name: `reply mention e2e ${Date.now()}` });
  try {
    const userId = await ownUserId(page);
    const localpart = userId.slice(1, userId.indexOf(':'));

    // a message mentioning someone, picked from the autocomplete like a person would
    const editor = page.locator('[data-editable-name="RoomInput"]');
    await editor.click();
    await editor.pressSequentially(`hello @${localpart}`);
    await expect(page.getByRole('button').filter({ hasText: userId }).first()).toBeVisible();
    await editor.press('Tab');
    await editor.pressSequentially(' marker');
    await editor.press('Enter');

    const message = page.locator('[data-message-id]').filter({ hasText: 'marker' });
    await expect(message).toBeVisible();
    await message.hover();
    await message.locator('button[data-event-id]').first().click();

    const preview = page.getByRole('button', { name: /hello/ });
    await expect(preview).toContainText(`@${localpart}`);
    await expect(preview).not.toContainText(userId);

    // the sent reply shows the same preview above its text
    await editor.pressSequentially('the answer');
    await editor.press('Enter');
    const sent = page.locator('[data-message-id]').filter({ hasText: 'the answer' });
    const quoted = sent.getByRole('button', { name: /hello/ });
    await expect(quoted).toContainText(`@${localpart}`);
    await expect(quoted).not.toContainText(userId);
  } finally {
    await leaveRooms(page, [roomId]);
  }
});
