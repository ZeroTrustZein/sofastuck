// The furnish skill copied alone, run as a person would run it. In its own file so that it runs beside the others.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { root } from './helpers.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'furnish-')), run = (...a) => execFileSync(process.execPath, [path.join(dir, 'furnish/scripts/furnish.mjs'), ...a], { encoding: 'utf8' }); fs.cpSync(path.join(root, 'skills/furnish'), path.join(dir, 'furnish'), { recursive: true });
/** The wishes of the example, on a copy of one of the example homes. */
const wish = (home, change = {}) => { fs.cpSync(path.join(root, 'examples', home), path.join(dir, home), { recursive: true, filter: (p) => !p.endsWith('.html') }); const w = { ...JSON.parse(fs.readFileSync(path.join(root, 'examples/furnish/reading-room.json'), 'utf8')), plan: `${home}/plan.json`, ...change }, f = path.join(dir, home + '.json'); fs.writeFileSync(f, JSON.stringify(w)); return { f, plan: path.join(dir, home, 'plan.json') }; };

test('the example wishes: two done, one refused with what fits instead', () => {
  const text = run('check', wish('blueprint-house').f); assert.equal((text.match(/^DONE/gm) || []).length, 2, text); assert.equal((text.match(/^REFUSED/gm) || []).length, 1); assert.match(text, /REFUSED.*grand piano.*Nearest that works: .*does fit in/);
});
test('the page holds every style and the changes, needs no network, and leaves the plan alone', () => {
  const { f, plan } = wish('modern-flat', { edits: [{ room: 'living', do: 'add', piece: 'grand piano' }] }), before = fs.readFileSync(plan), out = path.join(dir, 'page.html'); run('build', f, out, '--quick'); assert.ok(before.equals(fs.readFileSync(plan)), 'the plan was changed');
  const html = fs.readFileSync(out, 'utf8'), files = JSON.parse(/<script type="application\/json" id="files">(.*?)<\/script>/s.exec(html)[1]), open = (b) => zlib.gunzipSync(Buffer.from(b, 'base64')).toString(), { plug } = JSON.parse(open(files.data)); assert.deepEqual(plug.styles.map((s) => s.id), ['reading-room-by-the-sea', 'warm-modern', 'japanese-calm']); assert.equal(plug.changes.length, 1);
  assert.deepEqual(files.code.map((c) => c[0]).slice(-3), ['looks.mjs', 'style.js', 'plug.js']); assert.ok(!files.code.some((c) => /from '\.\.\//.test(open(c[1]))), 'a module of the page points outside it'); assert.ok(!/(src|href)="https?:/.test(html));
});
test('the finished example pages stay under 4 MB', () => { for (const n of ['styles', 'reading-room']) assert.ok(fs.statSync(path.join(root, `examples/furnish/${n}.html`)).size < 4e6, n); });
