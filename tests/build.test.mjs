import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync, spawnSync } from 'node:child_process';
import { sample, skill, root, twoFloors } from './helpers.mjs';
import { decodePNG } from '../skills/floorplan-to-3d/scripts/lib/image.mjs';
import { resolve } from '../skills/floorplan-to-3d/scripts/lib/geometry.mjs';
import { lightLayout } from '../skills/floorplan-to-3d/scripts/lib/surfaces.mjs';

const open = (html) => { const files = JSON.parse(html.match(/id="files">([\s\S]*?)<\/script>/)[1]), un = (b) => zlib.gunzipSync(Buffer.from(b, 'base64')).toString('utf8'); return { code: Object.fromEntries(files.code.map(([n, b]) => [n, un(b)])), data: JSON.parse(un(files.data)) }; };

test('the skill folder works when copied alone, and makes one complete offline page', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'walkable-')), alone = path.join(dir, 'floorplan-to-3d');
  try {
    fs.cpSync(skill, alone, { recursive: true }); const plan = twoFloors(); fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(plan));
    execFileSync(process.execPath, [path.join(alone, 'scripts/walkable.mjs'), 'build', path.join(dir, 'plan.json'), path.join(dir, 'home.html'), '--quick'], { cwd: dir });
    const html = fs.readFileSync(path.join(dir, 'home.html'), 'utf8'), { code, data } = open(html);
    assert.ok(!/\{\{\w+\}\}/.test(html.replace(/id="files">[\s\S]*?<\/script>/, '')), 'a placeholder was left in the page');
    assert.ok(!/<(script|link|img)[^>]+(src|href)=/i.test(html), 'the page loads something from outside');
    assert.match(html, /three\.js, MIT License/); assert.match(code.three, /SPDX-License-Identifier: MIT/);
    for (const [name, text] of Object.entries(code)) for (const m of text.matchAll(/^\s*import[^'"]*['"](?:\.\/)?([^'"]+)['"]/gm)) assert.ok(code[m[1]], `${name} needs ${m[1]}, which is not in the page`);
    assert.equal(data.house.floors.length, 2); assert.ok(data.items.length > 0);
    // the light map must fit the layout the page works out for itself
    const lay = lightLayout(data.house); assert.equal(Object.keys(data.maps).length, 4);
    for (const src of Object.values(data.maps)) { const p = decodePNG(Buffer.from(src.split(',')[1], 'base64')); assert.deepEqual([p.w, p.h], [lay.w, lay.h]); let s = 0; for (const v of p.data) s += v; assert.ok(s / p.data.length > 3, 'a light map is black'); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a plan with errors is not built', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'walkable-'));
  try {
    const plan = twoFloors(); plan.floors[0].openings[0].at = [4, 7]; fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(plan));
    const r = spawnSync(process.execPath, [path.join(skill, 'scripts/walkable.mjs'), 'build', path.join(dir, 'plan.json'), path.join(dir, 'home.html'), '--quick'], { encoding: 'utf8' });
    assert.notEqual(r.status, 0); assert.match(r.stdout + r.stderr, /not on its wall/); assert.ok(!fs.existsSync(path.join(dir, 'home.html')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the examples in the repo still pass every check against their pictures', () => {
  for (const name of ['modern-flat', 'round-cabin', 'blueprint-house']) { const r = spawnSync(process.execPath, [path.join(skill, 'scripts/walkable.mjs'), 'check', path.join(root, 'examples', name, 'plan.json')], { encoding: 'utf8' }); assert.equal(r.status, 0, `${name}: ${r.stdout}${r.stderr}`); assert.match(r.stdout, /0 errors/); }
});

test('SKILL.md follows the Agent Skills format', () => {
  const t = fs.readFileSync(path.join(skill, 'SKILL.md'), 'utf8'), fm = t.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1], get = (k) => fm.match(new RegExp(`^${k}: (.*)$`, 'm'))?.[1];
  assert.equal(get('name'), path.basename(skill)); assert.ok(get('description').length > 50 && get('description').length <= 1024); assert.ok(get('compatibility').length <= 500); assert.ok(t.split('\n').length < 500);
  for (const m of t.matchAll(/\]\(([^)#]+)\)/g)) assert.ok(fs.existsSync(path.join(skill, m[1])), `${m[1]} is missing`);
});
