// A measured door takes the doubt away. In a file of its own so that it runs beside the other fit tests.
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
// the sofa of fit-doubt.test.mjs, 70 cm high on its side at a door of about 75 cm
const tape = (width) => run(flat, ask(flat, 'living', 'sofa', 2.1, 0.88, 0.7, { measured: { ...M, doors: { 'd-living': { width } } } })).route.answer;
test('with the doubtful door measured too narrow, the answer is a plain no', () => assert.equal(tape(0.68), 'no'));
