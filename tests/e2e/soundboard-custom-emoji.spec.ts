import { expect, test, type Page } from '@playwright/test';
import { solidPng } from './support/images';
import { matrixRequest, uploadMedia } from './support/matrix';
import { createRoom, leaveRooms } from './support/rooms';

const SOUNDS = 'club.stablecat.pinniped.room_sounds';

/** An emoji pack in the room's state, as a room's own pack is shared. */
async function addRoomEmojiPack(page: Page, roomId: string): Promise<string> {
  const url = await uploadMedia(page, {
    bytes: await solidPng(page, '#16a085'),
    contentType: 'image/png',
    filename: 'teal.png',
  });
  await matrixRequest(page, {
    method: 'PUT',
    path: `/rooms/${encodeURIComponent(roomId)}/state/im.ponies.room_emotes/e2e`,
    body: {
      pack: { display_name: 'e2e emoji', usage: ['emoticon'] },
      images: { teal: { url, body: 'teal', info: { w: 64, h: 64, mimetype: 'image/png' } } },
    },
  });
  return url;
}

/** A tenth of a second of silence as 8 kHz, 16-bit mono WAV. */
function silentWav(): Buffer {
  const samples = 800;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  return wav;
}

test("a room's sound can be marked with the room's custom emoji", async ({ page }) => {
  const roomId = await createRoom(page, { name: `soundboard emoji e2e ${Date.now()}` });

  try {
    const emojiUrl = await addRoomEmojiPack(page, roomId);

    await page
      .getByRole('banner')
      .getByRole('button', { name: 'More Options', exact: true })
      .click();
    await page.getByRole('button', { name: 'Room Settings', exact: true }).click();
    await page.getByText('Emojis & Stickers', { exact: true }).click();

    const addSound = page
      .getByText('Add Sound', { exact: true })
      .locator('xpath=ancestor::*[.//form][1]');
    await addSound.getByRole('button', { name: 'Pick emoji', exact: true }).click();
    await page.getByRole('button', { name: 'teal emoji', exact: true }).click();
    await expect(addSound.getByRole('button', { name: 'Remove emoji', exact: true })).toBeVisible();

    await addSound
      .locator('input[type="file"]')
      .setInputFiles({ name: 'chime.wav', mimeType: 'audio/wav', buffer: silentWav() });
    await addSound.locator('input[name="name"]').fill('Chime');

    const saved = page.waitForRequest(
      (request) =>
        request.method() === 'PUT' && decodeURIComponent(request.url()).includes(`/state/${SOUNDS}`)
    );
    await addSound.getByRole('button', { name: 'Add', exact: true }).click();
    const content = (await saved).postDataJSON() as {
      sounds?: Record<string, { emoji?: string }>;
    };
    expect(content.sounds?.chime?.emoji).toBe(emojiUrl);

    const mediaId = emojiUrl.split('/').pop() ?? '';
    const row = page.getByText('Chime', { exact: true }).locator('xpath=..');
    await expect(row.locator(`img[src*="${mediaId}"]`)).toBeVisible();
  } finally {
    await leaveRooms(page, [roomId]);
  }
});
