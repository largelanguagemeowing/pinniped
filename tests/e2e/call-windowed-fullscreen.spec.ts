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

test('windowed full screen fills the app window and stays chosen until it is chosen off', async ({
  page,
}) => {
  let roomId: string | undefined;
  try {
    await loginWithTestAccount(page);
    roomId = await createRoom(page, { name: `windowed e2e ${Date.now()}`, voice: true });
    await joinVoice(page);
    const viewport = page.viewportSize()!;
    const fullscreenButton = page.getByRole('button', { name: 'Full screen', exact: true });
    const windowedItem = page.getByRole('menuitemcheckbox', { name: 'Fullscreen windowed' });
    const stageIs = (fullscreen: boolean) =>
      page.locator(`${stage}[data-fullscreen="${fullscreen}"]`);
    const windowIsFullscreen = () => page.evaluate(() => document.fullscreenElement !== null);

    // choosing it fills the app window without fullscreening the window
    await wake(page);
    await fullscreenButton.click({ button: 'right' });
    await windowedItem.click();
    await expect(stageIs(true)).toBeVisible();
    expect(await windowIsFullscreen()).toBe(false);
    const box = (await page.locator(stage).boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(viewport.width - 1);

    // the button leaves it, and enters it again: the choice stays
    await wake(page);
    await fullscreenButton.click();
    await expect(stageIs(false)).toBeVisible();
    await wake(page);
    await fullscreenButton.click();
    await expect(stageIs(true)).toBeVisible();
    expect(await windowIsFullscreen()).toBe(false);

    // choosing it off leaves it, and the button fullscreens the window again
    await wake(page);
    await fullscreenButton.click({ button: 'right' });
    await windowedItem.click();
    await expect(stageIs(false)).toBeVisible();
    await wake(page);
    await fullscreenButton.click();
    await expect(stageIs(true)).toBeVisible();
    expect(await windowIsFullscreen()).toBe(true);
  } finally {
    await disconnectQuietly(page);
    await tearDownRoom(roomId, page, []);
  }
});
