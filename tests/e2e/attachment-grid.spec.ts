import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { solidPng } from './support/images';
import { matrixRequest, uploadMedia } from './support/matrix';
import { createRoom, leaveRooms } from './support/rooms';

/**
 * One second of portrait H.265, with and without sound, as phones record it. Made with
 * `ffmpeg -f lavfi -i testsrc2=size=90x160:rate=10:duration=1 [-f lavfi -i sine=duration=1]
 * -c:v libx265 -tag:v hvc1 [-c:a aac]`; browsers can't encode H.265, so it can't be made here.
 */
const HEVC_CLIPS = ['hevc-sound.mp4', 'hevc-silent.mp4'] as const;
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

/** Whether this browser decodes H.265; Chromium does only through a hardware decoder. */
const playsHevc = (page: Page) =>
  page.evaluate(
    () => document.createElement('video').canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"') !== ''
  );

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

for (const clip of HEVC_CLIPS) {
  test(`an H.265 video from a phone (${clip}) that this browser can't decode offers its download instead of playing`, async ({
    page,
  }) => {
    test.skip(await playsHevc(page), 'this browser decodes H.265');
    // a phone decodes its own recording, so it sends a size and a thumbnail
    const png = await solidPng(page, '#3a3');
    const bytes = Array.from(fixture(clip));
    const [photoUrl, clipUrl] = await Promise.all([
      uploadMedia(page, { bytes: png, contentType: 'image/png', filename: 'photo.png' }),
      uploadMedia(page, { bytes, contentType: 'video/mp4', filename: clip }),
    ]);
    const group = { 'club.stablecat.pinniped.attachments': `group-${Date.now()}` };
    const send = (content: object) =>
      matrixRequest(page, {
        method: 'PUT',
        path: `/rooms/${encodeURIComponent(roomId)}/send/m.room.message/${Date.now()}-${Math.random()}`,
        body: { ...content, ...group },
      });
    const image = { mimetype: 'image/png', size: png.length };
    await send({
      msgtype: 'm.image',
      body: 'photo.png',
      url: photoUrl,
      info: { w: 64, h: 64, ...image },
    });
    await send({
      msgtype: 'm.video',
      body: clip,
      url: clipUrl,
      info: {
        w: 90,
        h: 160,
        duration: 1000,
        mimetype: 'video/mp4',
        size: bytes.length,
        thumbnail_url: photoUrl,
        thumbnail_info: { w: 64, h: 64, ...image },
      },
    });

    const cells = page.locator('[data-message-id] [data-attachment-cell]');
    await expect(cells).toHaveCount(2);
    const videoCell = cells.filter({ has: page.locator(`img[alt="${clip}"]`) });
    await videoCell.getByRole('button', { name: 'Watch' }).click();

    // no sound over a blank picture, no retry that can't help
    await expect(videoCell.getByRole('alert')).toContainText("Can't play this format here");
    await expect(videoCell.locator('video')).toHaveCount(0);
    await expect(videoCell.getByRole('button', { name: /Retry/ })).toHaveCount(0);

    const download = page.waitForEvent('download');
    await videoCell.getByRole('button', { name: 'Download' }).click();
    expect((await download).suggestedFilename()).toBe(clip);
  });
}

test("H.265 videos sent from a browser that can't decode them still go out and show as videos", async ({
  page,
}) => {
  test.skip(await playsHevc(page), 'this browser decodes H.265');
  const png = await solidPng(page, '#3a3');
  const sent: Record<string, unknown>[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PUT' && /\/send\/m\.room\.message\//.test(request.url())) {
      sent.push(request.postDataJSON());
    }
  });

  await sendFiles(page, [
    { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(png) },
    ...HEVC_CLIPS.map((name) => ({ name, mimeType: 'video/mp4', buffer: fixture(name) })),
  ]);

  const cells = page.locator('[data-message-id] [data-attachment-cell]');
  await expect(cells).toHaveCount(3);
  // the cells show from the local echo, before the events go out
  await expect.poll(() => sent.length).toBe(3);
  for (const clip of HEVC_CLIPS) {
    const content = sent.find((event) => event.body === clip);
    // its type and size, so a client that decodes it plays it; no size this browser couldn't see
    expect(content).toMatchObject({
      msgtype: 'm.video',
      info: { mimetype: 'video/mp4', size: fixture(clip).length },
    });
    expect(content?.info).not.toHaveProperty('w');
    expect(content?.info).not.toHaveProperty('h');
  }
  // both are video cells, not file cards, and the silent one, whose length is unknown, shows none
  await expect(cells.getByRole('button', { name: 'Watch' })).toHaveCount(2);
  await expect(cells.filter({ hasText: '0:00' })).toHaveCount(0);
});
