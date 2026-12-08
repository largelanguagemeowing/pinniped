// Times the upload path's stages in headless Chromium against a local sink server that answers
// the media upload endpoint; run with `npm run bench:upload:browser`.
import http from 'node:http';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';

const here = new URL('.', import.meta.url).pathname;
const bundle = await build({
  entryPoints: [`${here}entry.ts`],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: 'es2023',
  define: { global: 'globalThis' },
  logLevel: 'error',
});
const js = bundle.outputFiles[0].text;

const server = http.createServer((req, res) => {
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
  };
  if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
  if (req.method === 'GET' && req.url === '/') {
    return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><body></body>');
  }
  if (req.url.startsWith('/_matrix/media/v3/upload')) {
    req.resume(); // discard the body
    return req.on('end', () =>
      res
        .writeHead(200, { ...cors, 'content-type': 'application/json' })
        .end('{"content_uri":"mxc://b/b"}')
    );
  }
  return res.writeHead(404).end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(origin);
await page.addScriptTag({ content: js });

const result = await page.evaluate(async () => {
  const { bench } = window;
  const MB = 1024 * 1024;
  const RUNS = 5;
  const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
  const time = async (run) => {
    await run();
    const s = [];
    for (let i = 0; i < RUNS; i += 1) {
      const t = performance.now();
      await run();
      s.push(performance.now() - t);
    }
    return median(s);
  };
  const noise = (n) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i += 65536)
      crypto.getRandomValues(out.subarray(i, Math.min(i + 65536, n)));
    return out;
  };
  // a decodable photo of about `mp` megapixels: noisy pixels, encoded by the browser
  const photo = async (mp, type) => {
    const w = Math.round(Math.sqrt(mp * 1e6 * (4 / 3)));
    const h = Math.round(w * 0.75);
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    img.data.set(noise(w * h * 4));
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    ctx.putImageData(img, 0, 0);
    const blob = await canvas.convertToBlob({ type, quality: 0.8 });
    return new File([blob], type === 'image/png' ? 'photo.png' : 'photo.jpg', { type });
  };
  const rows = {};
  const add = async (name, file, withContent) => {
    const row = {};
    const stripped = await bench.stripMetadata(bench.safeFile(file));
    const stages = [
      ['strip', () => bench.stripMetadata(bench.safeFile(file))],
      ['encrypt', () => bench.encryptFile(stripped)],
      ['upload', () => bench.upload(stripped)],
    ];
    if (withContent) stages.push(['content', () => bench.imageContent(stripped)]);
    for (const [stage, run] of stages) {
      const ms = await time(run);
      row[stage] = `${ms.toFixed(1)} ms`;
    }
    row['size'] = `${(file.size / MB).toFixed(1)} MB`;
    rows[name] = row;
  };
  await add('jpeg 2 MP', await photo(2, 'image/jpeg'), true);
  await add('jpeg 12 MP', await photo(12, 'image/jpeg'), true);
  await add('png 2 MP', await photo(2, 'image/png'), true);
  for (const mb of [1, 32, 128]) {
    await add(
      `binary ${mb} MB`,
      new File([noise(mb * MB)], 'a.zip', { type: 'application/zip' }),
      false
    );
  }
  // where the image content build spends its time
  const parts = {};
  for (const [name, file] of [
    ['jpeg 2 MP', await photo(2, 'image/jpeg')],
    ['jpeg 12 MP', await photo(12, 'image/jpeg')],
  ]) {
    const img = await bench.loadImage(file);
    parts[name] = {
      decode: `${(await time(() => bench.loadImage(file))).toFixed(1)} ms`,
      animation: `${(await time(() => bench.detectImageAnimation(file))).toFixed(1)} ms`,
      blurhash: `${(await time(async () => bench.encodeBlurHash(img))).toFixed(1)} ms`,
    };
  }
  // how far the 64 px hash is from one taken at 512 px on a smooth, photo-like image
  const smooth = async () => {
    const canvas = new OffscreenCanvas(3000, 2000);
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 3000, 2000);
    g.addColorStop(0, '#1b3a6b');
    g.addColorStop(0.5, '#e8a33d');
    g.addColorStop(1, '#2f7d4f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 3000, 2000);
    ctx.fillStyle = '#d8d8f0';
    ctx.beginPath();
    ctx.arc(900, 700, 450, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#7a1f2b';
    ctx.fillRect(1800, 900, 900, 700);
    return new File([await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })], 's.jpg', {
      type: 'image/jpeg',
    });
  };
  const img = await bench.loadImage(await smooth());
  const reference = (() => {
    const w = 512;
    const h = Math.round((img.height / img.width) * w);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cx = c.getContext('2d');
    cx.drawImage(img, 0, 0, w, h);
    const d = cx.getImageData(0, 0, w, h);
    return bench.encode(d.data, w, h, 4, 4);
  })();
  const candidate = bench.encodeBlurHash(img);
  const a = bench.decode(reference, 32, 32);
  const b = bench.decode(candidate, 32, 32);
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff += Math.abs(a[i] - b[i]);
  parts['smooth 3000x2000, hash 512 vs 64'] = {
    'mean abs diff (of 255)': (diff / a.length).toFixed(2),
  };
  return { rows, parts };
});
console.table(result.rows);
console.table(result.parts);
await browser.close();
server.close();
