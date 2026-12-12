import { expect, Page, test } from '@playwright/test';
import { createRoom, leaveRooms } from './support/rooms';

const attachButton = (page: Page) => page.getByRole('button', { name: 'Attach', exact: true });
const uploadItem = (page: Page) => page.getByRole('button', { name: 'Upload a File', exact: true });

const withRoom = async (page: Page, run: () => Promise<void>) => {
  const roomId = await createRoom(page, { name: `attach e2e ${Date.now()}` });
  try {
    await run();
  } finally {
    await leaveRooms(page, [roomId]);
  }
};

const countFileChoosers = (page: Page) => {
  const choosers = { opened: 0 };
  page.on('filechooser', () => {
    choosers.opened += 1;
  });
  return choosers;
};

test('the attach button opens its menu, and clicked again goes to the file picker', async ({
  page,
}) => {
  await withRoom(page, async () => {
    const choosers = countFileChoosers(page);

    await attachButton(page).click();
    await expect(uploadItem(page)).toBeVisible();
    expect(choosers.opened).toBe(0);

    const chooser = page.waitForEvent('filechooser');
    // fails if anything covers the button
    await attachButton(page).click({ timeout: 5_000 });
    await chooser;
    await expect(uploadItem(page)).toBeHidden();
    expect(choosers.opened).toBe(1);
  });
});

test('a click elsewhere only closes the attach menu', async ({ page }) => {
  await withRoom(page, async () => {
    const choosers = countFileChoosers(page);
    const settings = page.getByRole('button', { name: 'More Options' }).first();
    const target = await settings.boundingBox();

    await attachButton(page).click();
    await expect(uploadItem(page)).toBeVisible();
    await page.mouse.click(target!.x + target!.width / 2, target!.y + target!.height / 2);

    await expect(uploadItem(page)).toBeHidden();
    await expect(page.getByText('Room Settings')).toBeHidden();
    expect(choosers.opened).toBe(0);
  });
});

test('the keyboard does the same', async ({ page }) => {
  await withRoom(page, async () => {
    await attachButton(page).press('Enter');
    await expect(uploadItem(page)).toBeVisible();

    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Enter');
    await chooser;
    await expect(uploadItem(page)).toBeHidden();
  });
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('tapping the attach button again goes to the file picker', async ({ page }) => {
    await withRoom(page, async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await attachButton(page).tap();
      await expect(uploadItem(page)).toBeVisible();

      const chooser = page.waitForEvent('filechooser');
      await attachButton(page).tap({ timeout: 5_000 });
      await chooser;
      await expect(uploadItem(page)).toBeHidden();
    });
  });
});
