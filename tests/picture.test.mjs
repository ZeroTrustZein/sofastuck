// What a page shows at the very first moment, and how walls are cut away. Needs a browser for the first part.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { root } from './helpers.mjs';
import { findBrowser } from '../skills/walkthrough-video/scripts/clip/browser.mjs';

test('a page opened in a room is inside at once: no haze from the outside view, no cover over the picture', { skip: findBrowser() ? false : 'no Chrome, Edge, Brave or Chromium here' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-first-')), page = path.join(dir, 'p.html');
  try {
    const spy = '<script>{const t=setInterval(()=>{if(!window.walkable)return;clearInterval(t);const s=walkable.state;document.documentElement.dataset.first=[s.inside,s.room,s.mode,!!document.getElementById("wait")].join(" ")},1)}</script>';
    fs.writeFileSync(page, fs.readFileSync(path.join(root, 'examples/modern-flat/home.html'), 'utf8').replace('</head>', () => `${spy}</head>`));
    const r = spawnSync(findBrowser(), ['--headless=new', '--no-first-run', '--enable-unsafe-swiftshader', `--user-data-dir=${path.join(dir, 'me')}`, '--window-size=600,400', '--virtual-time-budget=20000', '--dump-dom', `file:///${page.replace(/\\/g, '/')}?room=living&still`], { encoding: 'utf8', timeout: 90000, maxBuffer: 1e8 });
    assert.equal(/data-first="([^"]*)"/.exec(r.stdout)?.[1], 'true living walk false');
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
});
test('walls are cut away with a clean edge: no dots, no half-faded parts, and low furniture stays whole', () => {
  const code = fs.readFileSync(path.join(root, 'skills/floorplan-to-3d/assets/viewer/materials.js'), 'utf8'), cut = /const CUT = `([\s\S]*?)`;/.exec(code)[1]; assert.match(cut, /discard/); assert.doesNotMatch(cut, /fract|smoothstep|gl_FragCoord|random/);
  // the same sum as in the page: what goes, for a camera 5 m back and 6 m up, looking at an item at the origin
  const js = cut.split('#ifdef')[0].replace(/\/\/.*/g, '').replace('uSee.w > 0.0', 'true').replace(/vec2 way = [^;]*;/, 'const way = { x: 0, y: 5 }, q = { x: vAt.x, y: vAt.z };').replace(/max\(length\(way\), 0\.01\)/, '5').replace(/float l/, 'const l').replace(/dot\(q, way\)/, '(q.x * way.x + q.y * way.y)').replace(/abs\(/g, 'Math.abs(').replace(/max\(/g, 'Math.max(').replace(/discard/, 'return true');
  const gone = new Function('vAt', 'vPop', 'uSee', 'uSeeY', 'cameraPosition', `${js} return false;`), at = (x, y, z, pop = 0) => gone({ x, y, z }, pop, { w: 1.5 }, 0, { x: 0, y: 6, z: 5 });
  assert.equal(at(0, 2, 1), true, 'a wall in front goes'); assert.equal(at(0, 0.05, 1), false, 'its foot stays'); assert.equal(at(0, 2, -1), false, 'a wall behind stays'); assert.equal(at(1.6, 2, 1), false, 'a wall beside stays');
  assert.equal(at(0, 0.4, 1, 0.5), false, 'a coffee table stays'); assert.equal(at(0, 1.8, 1, 0.5), true, 'a wardrobe in front goes');
});
