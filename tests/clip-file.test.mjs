// The video file itself: written right, refused when damaged, and drawn by a browser when there is one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { root } from './helpers.mjs';
import { writeMp4, readMp4 } from '../skills/walkthrough-video/scripts/clip/mp4.mjs';
import { findBrowser } from '../skills/walkthrough-video/scripts/clip/browser.mjs';
import { openPage, clipPage } from '../skills/walkthrough-video/scripts/clip/page.mjs';

const tool = path.join(root, 'skills/walkthrough-video/scripts/clip.mjs'), clips = path.join(root, 'examples/clips'), flat = path.join(root, 'examples/modern-flat/home.html'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-test-')); test.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }));
const run = (args, env = process.env) => spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', env, timeout: process.env.CI ? 1080000 : 170000 });
const setup = Uint8Array.from([1, 100, 0, 42, 255, 225, 0, 0]), picture = (i) => ({ data: new Uint8Array(100 + i).fill(i), key: i % 60 === 0, at: i }), make = (n, more = {}) => writeMp4({ width: 1080, height: 1920, fps: 60, setup, samples: Array.from({ length: n }, (_, i) => picture(i)), ...more });

test('an MP4 file says what is in it, and its index comes first', () => {
  const is = readMp4(make(150)); assert.deepEqual([is.codec, is.width, is.height, is.fps, is.frames, is.keys, is.seconds, is.level, is.profile], ['avc1', 1080, 1920, 60, 150, 3, 2.5, 4.2, 100]); assert.ok(is.indexFirst && is.steady);
});
test('pictures stored out of order get their right moment', () => {
  const s = [0, 2, 1, 3].map((at, i) => ({ ...picture(i), key: i === 0, at })), b = Buffer.from(writeMp4({ width: 64, height: 64, fps: 30, setup, samples: s })), p = b.indexOf('ctts'); assert.ok(p > 0); const late = [0, 1, 2, 3].map((i) => b.readUInt32BE(p + 12 + i * 8 + 4) / 3000); assert.deepEqual(late.map((d, i) => i + d - 1), [0, 2, 1, 3]); assert.equal(Buffer.from(make(4)).indexOf('ctts'), -1);
});
test('a cut off file, a file with a wrong index and a clip without a first picture are refused', () => {
  const b = make(90); assert.throws(() => readMp4(b.subarray(0, b.length - 50)), /cut off/); const c = Uint8Array.from(b), p = Buffer.from(c.buffer).indexOf('stsz'); c[p + 15]++; assert.throws(() => readMp4(c), /index/); assert.throws(() => writeMp4({ width: 2, height: 2, fps: 30, setup, samples: [{ ...picture(1), key: false }] }), /full picture/);
});
test('the example clips are H.264, the right size, 60 pictures a second, 8 to 20 seconds and under 15 MB', () => {
  const all = fs.readdirSync(clips).filter((f) => f.endsWith('.mp4')); for (const name of ['blueprint-house', 'sofa-stuck', 'five-styles']) for (const shape of ['vertical', 'wide']) assert.ok(all.includes(`${name}-${shape}.mp4`), `${name}-${shape}`);
  for (const f of all) { const is = readMp4(fs.readFileSync(path.join(clips, f))), tall = f.includes('vertical'); assert.equal(is.codec, 'avc1', f); assert.deepEqual([is.width, is.height], tall ? [1080, 1920] : [1920, 1080], f); assert.equal(is.fps, 60, f); assert.ok(is.seconds >= 8 && is.seconds <= 20, f); assert.ok(is.bytes < 15e6 && is.bytes > 2e6, f); assert.ok(is.indexFirst && is.level === 4.2, f); }
});
test('a clip page keeps the whole home and brings the button', () => {
  const page = openPage(flat), html = clipPage(page, { shape: 'tall' }), file = path.join(dir, 'c.html'); fs.writeFileSync(file, html); assert.throws(() => openPage(file), /already a clip page/); const f = JSON.parse(html.match(/id="files">([\s\S]*?)<\/script>/)[1]); assert.equal(f.code.at(-1)[0], 'plug.js'); assert.ok(f.code.some(([n]) => n === 'mp4.mjs')); fs.writeFileSync(path.join(dir, 'x.html'), '<p>hello</p>'); assert.throws(() => openPage(path.join(dir, 'x.html')), /not a page from floorplan-to-3d/);
});
test('without a browser there is one clear message, and a page with the button instead', () => {
  const env = { ...process.env, PATH: '', Path: '', PROGRAMFILES: dir, ProgramFiles: dir, ProgramW6432: dir, 'PROGRAMFILES(X86)': dir, 'ProgramFiles(x86)': dir, LOCALAPPDATA: dir, HOME: dir }; delete env.CLIP_BROWSER; if (process.platform === 'darwin' && findBrowser()) return;
  const r = run(['make', flat, path.join(dir, 'none.mp4')], env); assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, /No Chrome, Edge, Brave or Chromium/); assert.match(r.stderr, /Save clip/); assert.ok(fs.existsSync(path.join(dir, 'none.html'))); assert.ok(!fs.existsSync(path.join(dir, 'none.mp4')));
});
test('a browser on this computer draws a real clip', { skip: findBrowser() ? false : 'no Chrome, Edge, Brave or Chromium here' }, () => {
  const temp = path.join(dir, 'temp'); fs.mkdirSync(temp); const out = path.join(dir, 'real.mp4'), r = run(['make', flat, out, '--shape', 'wide', '--fps', '30'], { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp }); assert.equal(r.status, 0, r.stderr); const is = readMp4(fs.readFileSync(out)); assert.deepEqual([is.width, is.height, is.fps, is.codec], [1920, 1080, 30, 'avc1']); assert.ok(is.seconds >= 8 && is.bytes / is.frames > 8000, 'pictures with something in them');
  assert.deepEqual(fs.readdirSync(temp).filter((n) => n.startsWith('clip-')), [], 'nothing is left behind');
});
