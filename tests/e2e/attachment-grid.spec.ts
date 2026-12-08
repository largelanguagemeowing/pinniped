import { expect, test, type Locator, type Page } from '@playwright/test';
import { solidPng } from './support/images';
import { createRoom, leaveRooms } from './support/rooms';

/** Sends files together through the composer, as one attachment group. */
const sendFiles = async (
  page: Page,
  files: { name: string; mimeType: string; buffer: Buffer }[]
) => {
  await page.getByRole('button', { name: 'Attach', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload a File', exact: true }).click();
  await (await chooser).setFiles(files);
  await page.locator('[data-editable-name="RoomInput"]').click();
  await page.keyboard.press('Enter');
};

/** Half a second of a portrait WebM (like a phone clip), recorded from a canvas in the page. */
const portraitWebm = (page: Page): Promise<number[]> =>
  page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 180;
    canvas.height = 320;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No 2D canvas');
    let frame = 0;
    const draw = () => {
      context.fillStyle = frame % 2 === 0 ? '#c33' : '#33c';
      context.fillRect(0, 0, canvas.width, canvas.height);
      frame += 1;
    };
    draw();
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: 'video/webm' });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();
    const timer = setInterval(draw, 33);
    await new Promise((resolve) => {
      setTimeout(resolve, 500);
    });
    clearInterval(timer);
    recorder.stop();
    await stopped;
    const blob = new Blob(chunks, { type: 'video/webm' });
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });

const box = async (locator: Locator) => {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('Not rendered');
  return rect;
};

/** Whether `inner` covers exactly the box of `outer`, to the pixel. */
const expectSameBox = async (inner: Locator, outer: Locator) => {
  const [a, b] = await Promise.all([box(inner), box(outer)]);
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(a[key] - b[key]), key).toBeLessThanOrEqual(1);
  }
};

let roomId: string;
test.beforeEach(async ({ page }) => {
  roomId = await createRoom(page, { name: `attachment grid e2e ${Date.now()}` });
});
test.afterEach(async ({ page }) => {
  await leaveRooms(page, [roomId]);
});

test('a video sent with a photo fills its grid cell like the photo, before and while it plays', async ({
  page,
}) => {
  const [png, webm] = await Promise.all([solidPng(page, '#3a3'), portraitWebm(page)]);

  await sendFiles(page, [
    { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(png) },
    { name: 'clip.webm', mimeType: 'video/webm', buffer: Buffer.from(webm) },
  ]);

  const cells = page.locator('[data-message-id] [data-attachment-cell]');
  await expect(cells).toHaveCount(2);
  const photoCell = cells.filter({ has: page.locator('img[alt="photo.png"]') });
  const videoCell = cells.filter({ hasNot: page.locator('img[alt="photo.png"]') });

  const photo = photoCell.locator('img[alt="photo.png"]');
  await expect(photo).toBeVisible();
  await expectSameBox(photo, photoCell);

  // the thumbnail is cropped to the cell like the photo, with no file header above it
  const thumbnail = videoCell.locator('img[alt="clip.webm"]');
  await expect(thumbnail).toBeVisible();
  await expectSameBox(videoCell.locator(':scope > *'), videoCell);
  await expectSameBox(thumbnail, videoCell);
  await expect(thumbnail).toHaveCSS('object-fit', 'cover');

  // the video plays inside the cell, its whole frame in view
  await videoCell.getByRole('button', { name: 'Watch' }).click();
  const video = videoCell.locator('video');
  await expect(video).toBeVisible();
  await expectSameBox(video, videoCell);
  await expect(video).toHaveCSS('object-fit', 'contain');
});
