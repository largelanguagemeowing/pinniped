// Times the composer's per-file preparation (safeFile, stripMetadata, encryptFile) on synthetic
// files; run with `npm run bench:upload`. Node's WebCrypto (OpenSSL) differs from a browser's, so
// read the numbers as relative cost per stage and per size.
import { it } from 'vitest';
import { safeFile } from '../../src/app/utils/mimeTypes';
import { stripMetadata } from '../../src/app/utils/stripMetadata';
import { encryptFile } from '../../src/app/utils/matrix';

(globalThis as { window?: unknown }).window ??= globalThis; // browser-encrypt-attachment reads window.crypto

const MB = 1024 * 1024;
const noise = (n: number): Uint8Array => {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536)
    crypto.getRandomValues(out.subarray(i, Math.min(i + 65536, n)));
  return out;
};

const u32 = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  parts.forEach((p) => {
    out.set(p, o);
    o += p.length;
  });
  return out;
};

/** SOI, an APP1 Exif segment with a big comment-like payload, SOS and `size` bytes of scan data. */
const jpeg = (size: number): File => {
  const exif = cat(new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0]), noise(60000));
  const app1 = cat(
    new Uint8Array([0xff, 0xe1, (exif.length + 2) >> 8, (exif.length + 2) & 255]),
    exif
  );
  const sos = new Uint8Array([0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0]);
  return new File(
    [cat(new Uint8Array([0xff, 0xd8]), app1, sos, noise(size), new Uint8Array([0xff, 0xd9]))],
    'photo.jpg',
    { type: 'image/jpeg' }
  );
};

const chunk = (type: string, data: Uint8Array) =>
  cat(u32(data.length), new TextEncoder().encode(type), data, new Uint8Array(4)); // CRC unchecked
const png = (size: number): File =>
  new File(
    [
      cat(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', new Uint8Array(13)),
        chunk('tEXt', noise(2000)),
        chunk('IDAT', noise(size)),
        chunk('IEND', new Uint8Array(0))
      ),
    ],
    'shot.png',
    { type: 'image/png' }
  );

const binary = (size: number): File =>
  new File([noise(size)], 'archive.zip', { type: 'application/zip' });

const SIZES = [0.1, 1, 8, 32, 128, 256].map((mb) => Math.round(mb * MB));
const RUNS = 5;

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Median wall time in ms over RUNS runs after one warm-up. */
const time = async (run: () => Promise<unknown>): Promise<number> => {
  await run();
  const samples: number[] = [];
  for (let i = 0; i < RUNS; i += 1) {
    const start = performance.now();
    await run();
    samples.push(performance.now() - start);
  }
  return median(samples);
};

it('prints the preparation cost per stage and size', { timeout: 600_000 }, async () => {
  const rows: Record<string, Record<string, string>> = {};
  for (const size of SIZES) {
    const files = { jpeg: jpeg(size), png: png(size), binary: binary(size) };
    const stages: [string, () => Promise<unknown>][] = [
      ['strip jpeg', () => stripMetadata(safeFile(files.jpeg))],
      ['strip png', () => stripMetadata(safeFile(files.png))],
      ['strip binary', () => stripMetadata(safeFile(files.binary))],
      ['encrypt binary', () => encryptFile(files.binary)],
      ['strip+encrypt jpeg', async () => encryptFile(await stripMetadata(files.jpeg))],
    ];
    const row: Record<string, string> = {};
    for (const [name, run] of stages) {
      const ms = await time(run);
      row[name] = `${ms.toFixed(1)} ms (${(size / MB / (ms / 1000)).toFixed(0)} MB/s)`;
    }
    rows[`${(size / MB).toFixed(1)} MB`] = row;
  }
  console.table(rows);
});
