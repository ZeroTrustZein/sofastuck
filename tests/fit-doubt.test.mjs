// How sure the plan is decides the answer. In a file of its own so that it runs beside the other fit tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolve, tidy } from '../skills/will-it-fit/scripts/lib/geometry.mjs';
import { furnish } from '../skills/will-it-fit/scripts/lib/furnish.mjs';
import { judge } from '../skills/will-it-fit/scripts/fit/judge.mjs';
import { root } from './helpers.mjs';

const flat = tidy(resolve(JSON.parse(fs.readFileSync(path.join(root, 'examples/modern-flat/plan.json'), 'utf8')))), M = { doors: {}, ceilings: {}, stairs: {} };
const ask = (h, room, kind, w, d, t, more = {}) => ({ room, measured: M, item: { name: kind, kind, model: kind, width: w, depth: d, height: t }, ...more }), run = (h, a, o) => judge(h, furnish(h).items, a, { limit: 900, ...o });
test('the plan\'s own error decides between yes, no and too close', () => {
  const sofa = (h) => run(flat, ask(flat, 'living', 'sofa', 2.1, 0.88, h)); const close = sofa(0.7); assert.equal(close.route.answer, 'close'); assert.match(close.spot.name, /Hall and Living room/); assert.ok(Math.abs(close.spot.spare - (0.807 - 0.06 - 0.7)) < 0.006); assert.ok(close.spot.err > 0.05);
});
const tape = (width) => run(flat, ask(flat, 'living', 'sofa', 2.1, 0.88, 0.7, { measured: { ...M, doors: { 'd-living': { width } } } })).route.answer;
test('with the doubtful door measured wide enough, the answer is a plain yes', () => assert.equal(tape(0.76), 'yes'));
