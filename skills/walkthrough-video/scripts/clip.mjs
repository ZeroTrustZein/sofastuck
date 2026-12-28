#!/usr/bin/env node
// Make a clip of it: turns a page from the other skills into a short video.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage, clipPage } from './clip/page.mjs';
import { findBrowser, drawIn } from './clip/browser.mjs';
import { makeShot, SHAPES, SHOTS, kindOf } from './clip/shots.mjs';
import { readMp4 } from './clip/mp4.mjs';

const HELP = `Make a clip: turns a page from floorplan-to-3d, will-it-fit or furnish into a short video

  node clip.mjs rooms page.html              which shots this page can do, and its rooms with their ids
  node clip.mjs make page.html clip.mp4      draws the video
  node clip.mjs pictures page.html folder    a few single pictures of the clip, to look at first
  node clip.mjs page page.html clip.html     a page with a "Save clip" button, for when no browser is found

  --shot NAME       ${Object.entries(SHOTS).map(([k, v]) => `${k}: ${v}`).join('\n                    ')}
  --shape NAME      tall (1080 x 1920, the default), wide (1920 x 1080) or both
  --rooms a,b,c     rooms by id, in this order
  --title "TEXT"    the words at the start
  --no-captions     no words at all
  --fps 60          60 or 30 pictures a second
  --at 0,2,4        for "pictures": the moments, in seconds
  --browser PATH    a Chrome, Edge, Brave or Chromium to use`;

function read(argv) {
  const o = { rest: [] }, takes = ['shot', 'shape', 'rooms', 'title', 'fps', 'at', 'browser'];
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--no-captions') o.captions = false; else if (a.startsWith('--')) { const k = a.slice(2); if (!takes.includes(k)) throw new Error(`"${a}" is not a known setting. Run without anything to see them all.`); if (argv[i + 1] === undefined) throw new Error(`"${a}" needs a value.`); o[k] = argv[++i]; } else o.rest.push(a); }
  if (o.shape && o.shape !== 'both' && !SHAPES[o.shape]) throw new Error('--shape is tall, wide or both.'); if (o.fps && !['30', '60'].includes(o.fps)) throw new Error('--fps is 30 or 60.'); if (o.rooms) o.rooms = o.rooms.split(',').map((s) => s.trim()).filter(Boolean); return o;
}
export async function main(argv) {
  const [what, ...more] = argv; if (!what || /^(-h|--help|help)$/.test(what)) return console.log(HELP); const o = read(more), [from, to] = o.rest; if (!['rooms', 'make', 'pictures', 'page'].includes(what)) throw new Error(`"${what}" is not a known command. Run without anything to see them all.`);
  if (!from) throw new Error('Which page? Give the HTML file from one of the other skills.'); const page = openPage(from), home = page.data;
  if (what === 'rooms') { const k = kindOf(home); console.log(`${page.title}\nShots: ${k === 'home' ? 'walk (default), tour' : `${k} (default), walk, tour`}`); for (const f of home.house.floors) for (const r of f.rooms) console.log(`  ${r.id.padEnd(14)} ${r.name}, ${r.area.toFixed(1)} m\u00b2, ${f.name}`); return; }
  if (!to) throw new Error('Where should it go? Give a name for the result.');
  const shapes = o.shape === 'both' ? ['tall', 'wide'] : [o.shape || 'tall'], ask = { name: path.basename(to).replace(/\.\w+$/, ''), ...(o.shot && { shot: o.shot }), ...(o.rooms && { rooms: o.rooms }), ...(o.title && { title: o.title }), ...(o.captions === false && { captions: false }) };
  const shots = Object.fromEntries(shapes.map((s) => [s, makeShot(home, { ...ask, shape: s })])), one = shots[shapes[0]]; console.log(`Shot "${one.shot}": ${one.notes.join('; ')}. ${one.seconds.toFixed(1)} seconds.`);
  const asPage = (file) => { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, clipPage(page, { ...ask, shape: shapes[0] })); };
  if (what === 'page') { asPage(to); console.log(`Written: ${to}. Open it in a recent Chrome or Edge and press "Save clip".`); return; }
  const browser = findBrowser(o.browser); if (!browser) { const file = path.join(path.dirname(to), `${ask.name}.html`); asPage(file); console.error(`No Chrome, Edge, Brave or Chromium was found on this computer, so no video was drawn.\nInstead there is ${file}: open it in a recent Chrome or Edge, on this or any other computer, and press "Save clip". Nothing has to be installed for that.`); process.exitCode = 2; return; }
  const html = clipPage(page, ask), fps = Number(o.fps) || 60;
  for (const shape of shapes) {
    const shot = shots[shape], started = Date.now();
    if (what === 'pictures') { const at = o.at ? o.at.split(',').map(Number) : [0, 0.2, 0.4, 0.6, 0.8, 0.98].map((k) => +(k * shot.seconds).toFixed(1)); if (at.some((t) => !(t >= 0 && t <= shot.seconds))) throw new Error(`--at: this clip runs from 0 to ${shot.seconds.toFixed(1)} seconds.`); fs.mkdirSync(to, { recursive: true }); await drawIn(browser, html, { shape, only: at.join(',') }, { onPicture: (t, b) => { const f = path.join(to, `${shape}-${t}s.jpg`); fs.writeFileSync(f, b); console.log(`  ${f}`); } }); continue; }
    // about 9 megabits a second, less for a long clip: it stays under 15 MB
    const rate = Math.round(Math.min(9e6, (14e6 * 8) / shot.seconds)), file = shapes.length > 1 ? to.replace(/(\.\w+)?$/, `-${SHAPES[shape].name}.mp4`) : /\.mp4$/i.test(to) ? to : `${to}.mp4`; let told = 0;
    const bytes = await drawIn(browser, html, { shape, fps, rate }, { onStep: (k) => { const q = Math.floor(k * 4); if (q > told) { told = q; console.log(`  ${shape}: ${q * 25}%`); } } });
    const is = readMp4(bytes), want = SHAPES[shape]; if (is.codec !== 'avc1' || is.width !== want.width || is.height !== want.height || Math.abs(is.fps - fps) > 0.01 || is.frames !== Math.round(shot.seconds * fps)) throw new Error('The browser gave back a video that is not what was asked for. Try --browser with another one.');
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, bytes); console.log(`Written: ${file}. ${is.width} x ${is.height}, ${is.seconds.toFixed(1)} seconds, ${is.fps} pictures a second, ${(is.bytes / 1e6).toFixed(1)} MB, no sound. Drawn in ${Math.round((Date.now() - started) / 1000)} seconds.`);
  }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exitCode = 1; });
