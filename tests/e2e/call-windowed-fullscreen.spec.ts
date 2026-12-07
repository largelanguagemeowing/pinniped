import { expect, test, type Page } from '@playwright/test';
import { loginWithTestAccount } from './support/auth';
import { disconnectQuietly, fakeMedia, joinVoice, tearDownRoom } from './support/calls';
import { createRoom } from './support/rooms';

test.use(fakeMedia());

const stage = '[data-call-stage]';

// The call controls fade while the pointer rests; moving it brings them back.
const wake = async (page: Page) => {
  await page.mouse.move(700, 400);
  await page.mouse.move(720, 420);
};

test('windowed full screen fills the app window without fullscreening the window', async ({
  page,
}) => {
  let roomId: string | undefined;
  try {
    await loginWithTestAccount(page);
    roomId = await createRoom(page, { name: `windowed e2e ${Date.now()}`, voice: true });
    await joinVoice(page);
    const viewport = page.viewportSize()!;

    await wake(page);
    await page.getByRole('button', { name: 'Full screen', exact: true }).click({ button: 'right' });
    await page.getByRole('menuitemcheckbox', { name: 'Fullscreen windowed' }).click();

    await expect(page.locator(`${stage}[data-fullscreen="true"]`)).toBeVisible();
    expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
    const box = (await page.locator(stage).boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(viewport.width - 1);

    // the same button leaves it
    await wake(page);
    await page.getByRole('button', { name: 'Full screen', exact: true }).click();
    await expect(page.locator(`${stage}[data-fullscreen="false"]`)).toBeVisible();
    const left = (await page.locator(stage).boundingBox())!;
    expect(left.width).toBeLessThan(viewport.width);
  } finally {
    await disconnectQuietly(page);
    await tearDownRoom(roomId, page, []);
  }
});
