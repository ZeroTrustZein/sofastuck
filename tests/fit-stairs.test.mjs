// Carrying something upstairs, and what happens when the search takes too long. Apart from the other fit tests so that both run at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolve, tidy } from '../skills/will-it-fit/scripts/lib/geometry.mjs';
import { furnish } from '../skills/will-it-fit/scripts/lib/furnish.mjs';
import { reach } from '../skills/will-it-fit/scripts/fit/moves.mjs';
import { judge } from '../skills/will-it-fit/scripts/fit/judge.mjs';
import { steady, film } from '../skills/will-it-fit/scripts/fit/film.mjs';
import { root } from './helpers.mjs';

const house = tidy(resolve(JSON.parse(fs.readFileSync(path.join(root, 'examples/blueprint-house/plan.json'), 'utf8')))), M = { doors: {}, ceilings: {}, stairs: {} };
const ask = (h, room, kind, w, d, t) => ({ room, measured: M, item: { name: kind, kind, model: kind, width: w, depth: d, height: t } }), run = (h, a, o) => judge(h, furnish(h).items, a, { limit: 900, ...o });
test('up the stairs, and the film shows the box exactly where the maths had it', () => {
  const a = ask(house, 'bedse', 'chest', 1.2, 0.5, 0.8), j = run(house, a); assert.equal(j.route.answer, 'yes'); assert.ok(j.report.stairs); assert.ok(j.report.passes.some((p) => /stairs/.test(p.name)));
  const S = steady(j.world, j.sh, a.item, j.route.path); j.route.path.forEach((p, i) => { const R = reach(j.sh.size, p), [x, y, z, w] = S[i].q, rot = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)]], half = [0.6, 0.4, 0.25], hz = half.reduce((s, h, k) => s + Math.abs(rot[1][k]) * h, 0), hx = half.reduce((s, h, k) => s + Math.abs(rot[0][k]) * h, 0); assert.ok(Math.abs(hz - R.hz) < 1e-6); assert.ok(Math.abs(hx - (Math.abs(Math.cos(p.th)) * R.hu + Math.abs(Math.sin(p.th)) * R.b)) < 1e-6); if (i) assert.ok(Math.abs(S[i].q.reduce((s, v, k) => s + v * S[i - 1].q[k], 0)) > 0.65, 'no sudden flips'); });
  const F = film(j, a), end = F.frames.at(-1), p = F.places[0]; assert.ok(Math.hypot(end[1] - p.c[0], end[3] - p.c[1]) < 1e-3 && Math.abs(end[2] - p.y) < 1e-3);
});
test('a search that takes too long ends, and the answer is never a yes', () => {
  // this bed going upstairs once ran without an end
  const a = ask(house, 'bedse', 'bed', 1.6, 2.05, 1), t = Date.now(), j = run(house, a, { limit: 2 }), took = (Date.now() - t) / 1000, W = film(j, a).words;
  assert.ok(took < 6, `took ${took} s`); assert.equal(j.route.answer, 'close'); assert.match(W.carry.lines[0], /could not finish checking this route/); assert.equal(W.tape, null); assert.equal(film(j, a).frames.length, 0);
});
