import { devices, expect, test, type Page } from '@playwright/test';
import { loginWithTestAccount } from './support/auth';
import { fakeMedia, tearDownRoom } from './support/calls';
import { createRoom } from './support/rooms';

test.use({ ...devices['Pixel 5'], viewport: { width: 360, height: 640 }, ...fakeMedia() });

/** Joins the open voice room's call; the phone layout has no "Voice Connected" label to wait for. */
async function joinCall(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Join Voice', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'End call', exact: true })).toBeVisible();
}

/** The call bar's buttons that overlap another one, so that one covers part of the other, or lie beyond the window's edges. */
const misplacedControls = (page: Page) =>
  page.evaluate(() => {
    const endCall = document.querySelector('button[aria-label="End call"]');
    let bar = endCall?.parentElement ?? null;
    while (bar && !bar.querySelector('button[aria-label="Invite to call"]'))
      bar = bar.parentElement;
    if (!bar) throw new Error('no call bar');
    const name = (button: Element) =>
      button.getAttribute('aria-label') ?? button.innerHTML.slice(0, 60);
    const buttons = Array.from(bar.querySelectorAll('button')).map((button) => ({
      name: name(button),
      box: button.getBoundingClientRect(),
    }));
    const pairs: string[] = buttons
      .filter(({ box }) => box.left < 0 || box.right > window.innerWidth)
      .map((button) => `${button.name} | window edge`);
    buttons.forEach((a, i) =>
      buttons.slice(i + 1).forEach((b) => {
        const wide = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const high = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        if (wide > 0 && high > 0) pairs.push(`${a.name} | ${b.name}`);
      })
    );
    return pairs;
  });

for (const width of [320, 360, 430, 560, 700, 900]) {
  test(`no call control covers another or leaves the screen in a ${width}px window`, async ({
    page,
  }) => {
    let roomId: string | undefined;
    try {
      await page.setViewportSize({ width, height: 640 });
      await loginWithTestAccount(page);
      roomId = await createRoom(page, {
        name: `mobile call e2e ${Date.now()}`,
        voice: true,
        encrypted: true,
      });
      await joinCall(page);

      expect(await misplacedControls(page)).toEqual([]);
    } finally {
      await tearDownRoom(roomId, page, []);
    }
  });
}

test('a tap brings the call controls back after they faded in fullscreen', async ({ page }) => {
  let roomId: string | undefined;
  try {
    await loginWithTestAccount(page);
    roomId = await createRoom(page, {
      name: `mobile fullscreen e2e ${Date.now()}`,
      voice: true,
      encrypted: true,
    });
    await joinCall(page);

    await page.getByRole('button', { name: 'Full screen', exact: true }).tap();
    await expect(page.locator('[data-call-stage][data-fullscreen="true"]')).toBeVisible();

    const controls = page.locator('[data-call-controls]');
    // at rest the controls fade away
    await expect(controls).toHaveCSS('opacity', '0', { timeout: 10_000 });

    const { width, height } = page.viewportSize()!;
    await page.touchscreen.tap(width / 2, height / 2);
    await expect(controls).toHaveCSS('opacity', '1');
  } finally {
    await tearDownRoom(roomId, page, []);
  }
});
