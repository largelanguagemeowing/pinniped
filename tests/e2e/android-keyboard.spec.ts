import { execFileSync } from 'node:child_process';
import { _android as android, expect, test } from '@playwright/test';
import { loginWithTestAccount } from './support/auth';
import { matrixRequest } from './support/matrix';

// Real Chrome on a running Android emulator or device (adb): the soft keyboard exists only there.
// Opt in with E2E_ANDROID=1; the app and the homeserver are reached through `adb reverse`.
test.skip(!process.env.E2E_ANDROID, 'needs an Android emulator or device (E2E_ANDROID=1)');

const adb = (...args: string[]) => execFileSync('adb', args, { encoding: 'utf8' });

type Geometry = {
  visualTop: number;
  visualBottom: number;
  composerBottom: number;
  layoutHeight: number;
  pageScrollY: number;
};

test('the composer stays above the soft keyboard when it opens', async () => {
  const baseURL = new URL(process.env.PLAYWRIGHT_BASE_URL ?? '');
  const homeserverPort = new URL(`https://${process.env.E2E_HOMESERVER}`).port;
  for (const port of [baseURL.port, homeserverPort]) {
    if (port) adb('reverse', `tcp:${port}`, `tcp:${port}`);
  }

  const [device] = await android.devices();
  expect(device, 'no adb device').toBeTruthy();
  // Chrome asks about notifications over the page on a fresh device
  await device.shell('pm grant com.android.chrome android.permission.POST_NOTIFICATIONS');
  await device.shell('am force-stop com.android.chrome');
  const context = await device.launchBrowser({
    baseURL: baseURL.href,
    ignoreHTTPSErrors: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    // the emulator's Chrome keeps its profile between runs
    await page.goto('/home/');
    await page.waitForFunction(
      () => location.pathname.includes('/login') || localStorage.getItem('cinny_user_id')
    );
    if (page.url().includes('/login')) await loginWithTestAccount(page);
    // the room comes from the API: the Create Room form is not what is under test
    const created = await matrixRequest<{ room_id: string }>(page, {
      method: 'POST',
      path: '/createRoom',
      body: { name: `android keyboard e2e ${Date.now()}`, preset: 'private_chat' },
    });
    await page.goto(`/home/${encodeURIComponent(created!.room_id)}/`);

    const editor = page.locator('[data-editable-name="RoomInput"]');
    await expect(editor).toBeVisible();

    const measure = () =>
      editor.evaluate((element): Geometry => {
        const { visualViewport } = window;
        if (!visualViewport) throw new Error('no visualViewport');
        const composer = element.closest('div:has(button)') ?? element;
        return {
          visualTop: visualViewport.offsetTop,
          visualBottom: visualViewport.offsetTop + visualViewport.height,
          composerBottom: composer.getBoundingClientRect().bottom,
          layoutHeight: window.innerHeight,
          pageScrollY: window.scrollY,
        };
      });

    await editor.tap();
    const samples: Record<string, Geometry> = { tap: await measure() };
    // the pan to the composer lands a few hundred ms after the tap
    let elapsed = 0;
    for (const step of [100, 200, 700, 1500]) {
      await page.waitForTimeout(step);
      elapsed += step;
      samples[`+${elapsed}ms`] = await measure();
    }
    await editor.pressSequentially('a');
    samples.typed = await measure();
    console.log(JSON.stringify(samples, null, 1));

    const settled = samples['+2500ms'];
    expect(
      settled.composerBottom,
      'composer is under the keyboard before any character is typed'
    ).toBeLessThanOrEqual(settled.visualBottom);
  } finally {
    await context.close();
    await device.close();
  }
});
