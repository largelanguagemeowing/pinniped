import { expect, test } from '@playwright/test';
import { createRoom, leaveRooms, sendMessage } from './support/rooms';
import { distanceFromBottom, rowInView, rowTop, seedMessages } from './support/timeline';

// more than a timeline page, so the replied-to message is no longer rendered when it is clicked
const NEWER_MESSAGES = 150;

test('the reply preview in the composer scrolls the timeline to the replied-to message', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const roomId = await createRoom(page, { name: `reply preview jump e2e ${Date.now()}` });

  try {
    const marker = `reply target e2e ${Date.now()}`;
    const targetId = await sendMessage(page, marker);

    // start the reply, then bury its message under newer ones
    const targetItem = page.locator(`[data-message-id="${targetId}"]`);
    await targetItem.hover();
    await targetItem.locator('button[data-event-id]').first().click();
    const preview = page.getByRole('button', { name: new RegExp(marker) });
    await expect(preview).toBeVisible();

    const newest = (i: number) => `newer ${String(i).padStart(3, '0')}`;
    await seedMessages(page, roomId, NEWER_MESSAGES, newest);
    await expect(page.getByText(newest(NEWER_MESSAGES - 1), { exact: true })).toBeVisible();
    await expect.poll(() => distanceFromBottom(page)).toBeLessThanOrEqual(1);
    expect(await rowTop(page, targetId)).toBeNull();

    await preview.click();

    await expect.poll(() => rowInView(page, targetId), { timeout: 15_000 }).toBe(true);
    await expect(page.getByRole('button', { name: 'Jump to Latest' })).toBeVisible();
    // the reply is still being composed
    await expect(preview).toBeVisible();
  } finally {
    await leaveRooms(page, [roomId]);
  }
});
