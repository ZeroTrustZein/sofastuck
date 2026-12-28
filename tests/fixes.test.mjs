// One test for each thing that went wrong when a stranger's assistant used the skill.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkPlan, entrance } from '../skills/floorplan-to-3d/scripts/lib/check.mjs';
import { resolve, tidy, sub, dot, cross, add, dist, facePoint, Walker, stairHeight } from '../skills/floorplan-to-3d/scripts/lib/geometry.mjs';
import { sideQuads, wallCaps, hasCeiling } from '../skills/floorplan-to-3d/scripts/lib/surfaces.mjs';
import { furnish, invented } from '../skills/floorplan-to-3d/scripts/lib/furnish.mjs';
import { viewpoints } from '../skills/floorplan-to-3d/scripts/lib/build.mjs';
import { snapPlan } from '../skills/floorplan-to-3d/scripts/lib/trace.mjs';
import { Picture } from '../skills/floorplan-to-3d/scripts/lib/image.mjs';
import { sample, changed, twoFloors, root } from './helpers.mjs';

const errors = (p) => checkPlan(p).errors;

test('a key nobody reads is an error that names the right one', () => {
  const e = errors(changed((f, p) => { f.stairs = []; f.walls[0].thicknes = 3; p.assumption = []; }));
  assert.ok(e.some((x) => /"stairs" is not a known key.*inside "fixed"/.test(x))); assert.ok(e.some((x) => /wall w1: "thicknes".*"thickness"/.test(x))); assert.ok(e.some((x) => /"assumption".*"assumptions"/.test(x)));
  assert.deepEqual(errors(changed((f) => { f.rooms[0].note = 'remarks are welcome'; })), []);
});

test('an outer wall may end in the open when the plan says so', () => {
  const porch = (free) => changed((f) => { f.walls.push({ id: 'porch', a: 'D', b: [110, 700], thickness: 20, kind: 'outer', ...(free ? { free_end: true } : {}) }); });
  assert.deepEqual(errors(porch(true)), []); assert.ok(errors(porch(false)).some((x) => /porch.*free_end/.test(x)));
});

// ---- stairs --------------------------------------------------------------------
const turning = (turn, up) => { const p = twoFloors(); p.floors[0].fixed = [{ type: 'stairs', path: [[4.4, 0.7], [0.7, 0.7], [0.7, 4.6]], width: 1, turn, ...(up ? { to_floor: 'up' } : {}) }]; if (!up) p.floors.pop(); return p; };
test('a stair on a one-floor plan is drawn, through an opening in the ceiling', () => {
  const p = turning('landing', false), h = resolve(p), st = h.floors[0].fixed[0]; assert.deepEqual(errors(p), []);
  assert.ok(st.treads.length > 12); assert.ok(st.treads.at(-1).y > h.floors[0].ceiling); assert.ok(!hasCeiling(h, h.floors[0], [0.7, 4])); assert.ok(hasCeiling(h, h.floors[0], [4, 5]));
  assert.ok(checkPlan(p).notes.some((n) => /not in the plan/.test(n)));
});
test('landings are flat, winders climb, and both can be walked to the top', () => {
  for (const turn of ['landing', 'winders']) {
    const p = turning(turn, true), h = resolve(p), st = h.floors[0].fixed[0], ys = st.treads.map((t) => t.y), corners = st.treads.filter((t) => t.poly); assert.deepEqual(errors(p), []);
    assert.equal(corners.length, turn === 'winders' ? 3 : 1); for (let i = 1; i < ys.length; i++) assert.ok(Math.abs(ys[i] - ys[i - 1] - st.rise / ys.length) < 1e-9);
    if (turn === 'landing') assert.equal(stairHeight(st, st.cum[1] - 0.4), stairHeight(st, st.cum[1] + 0.4));
    const W = new Walker(h); let q = { x: 4.8, y: 0, z: 0.7 }; for (let i = 0; i < 84; i++) q = W.move(q, -0.05, 0); for (let i = 0; i < 110; i++) q = W.move(q, 0, 0.05);
    assert.ok(Math.abs(q.y - h.floors[1].y) < 0.03, `${turn}: ended at ${q.y}`);
  }
});

// ---- joints between walls --------------------------------------------------------
/** What a visitor sees of the walls in plan view: segments that show only from the side n points to. */
const skin = (f) => f.walls.flatMap((w) => [...[1, -1].flatMap((s) => sideQuads(f, w, s).filter((q) => q.y0 === 0).map((q) => ({ p: facePoint(w, s, q.t0), q: facePoint(w, s, q.t1), n: [w.n[0] * s, w.n[1] * s] }))), ...wallCaps(w)]);
const crosses = (o, d, p, q) => { const e = sub(q, p), c = cross(d, e); if (Math.abs(c) < 1e-12) return null; const t = cross(sub(p, o), e) / c, u = cross(sub(p, o), d) / c; return t > 1e-9 && u >= -1e-7 && u <= 1 + 1e-7 ? t : null; };
/** Shoots thousands of sight lines at a joint. Every line that passes a wall's middle must meet a visible face first. */
const build = (walls) => {
  const plan = { version: 1, units: 'm', floors: [{ id: 'f', points: {}, walls: walls.map(([a, b, thickness], i) => ({ id: `w${i}`, a, b, thickness, kind: 'inner' })), openings: [], rooms: [] }] };
  return tidy(resolve(plan)).floors[0];
};
function slits(f, at, more = []) {
  const S = skin(f), mids = f.walls.map((w) => [facePoint({ ...w, t: 0 }, 1, (w.s.L0 + w.s.R0) / 2), facePoint({ ...w, t: 0 }, 1, (w.s.L1 + w.s.R1) / 2)]).concat(more); let bad = 0, shot = 0;
  for (let i = 0; i < 90; i++) for (let k = -60; k <= 60; k++) {
    const a = (i / 90) * 2 * Math.PI + 0.0123, d = [Math.cos(a), Math.sin(a)], o = add(add(at, d, -0.9), [-d[1], d[0]], k * 0.00417); if (f.walls.some((w) => { const r = sub(o, w.a); return Math.abs(dot(r, w.n)) < w.t / 2 + 1e-6 && dot(r, w.d) > -w.t && dot(r, w.d) < w.L + w.t; })) continue;
    const mid = Math.min(...mids.map(([p, q]) => crosses(o, d, p, q) ?? Infinity)); if (mid > 1.8) continue; shot++;
    const seen = Math.min(...S.filter((s) => dot(s.n, d) < 0).map((s) => crosses(o, d, s.p, s.q) ?? Infinity)); if (seen > mid + 1e-6) bad++;
  }
  assert.ok(shot > 200, 'the sight lines miss the joint');
  return bad;
}
test('no joint between walls can be seen through', () => {
  const c = [3.0004, 2.9996], cases = {
    'thick wall running on as a thin one': [[[0, 3], c, 0.27], [c, [6, 3], 0.1]],
    'square corner': [[[0, 3], c, 0.2], [c, [3, 6], 0.1]],
    'sharp corner': [[[0, 3], c, 0.2], [c, [0.5, 4.2], 0.15]],
    'three walls of three sizes': [[[0, 3], c, 0.28], [c, [6, 3], 0.2], [c, [3, 6], 0.1]],
    'a wall that stops 2 cm short of the one it meets': [[[0, 3], [6, 3], 0.2], [[3, 3.12], [3, 6], 0.1]],
    'a wall that meets another at an angle': [[[0, 3], [6, 3], 0.2], [[3, 3.09], [4.7, 6], 0.12]],
  };
  for (let i = 0; i < 24; i++) { const a = 0.4 + (i / 24) * 5.4; cases[`corner turned by ${a.toFixed(2)}`] = [[[0, 3], c, 0.12 + (i % 4) * 0.05], [c, [3 + 3 * Math.cos(Math.PI + a), 3 + 3 * Math.sin(Math.PI + a)], 0.1 + (i % 3) * 0.07]]; }
  for (const [name, walls] of Object.entries(cases)) {
    // the reader moves the origin, so take the joint from the house and not from the plan
    const f = build(walls), [one, two] = f.walls, back = dot(sub(two.a, one.a), one.n) / dot(two.d, one.n), gap = /short|angle/.test(name) ? [[add(two.a, two.d, -back), two.a]] : [];
    assert.equal(slits(f, two.a, gap), 0, name);
  }
});
test('no joint in the examples can be seen through', () => {
  for (const name of ['modern-flat', 'round-cabin', 'blueprint-house']) for (const g of tidy(resolve(JSON.parse(fs.readFileSync(path.join(root, 'examples', name, 'plan.json'), 'utf8')))).floors) {
    const f = { ...g, walls: g.walls.filter((w) => w.kind === 'inner' || w.kind === 'outer') }; for (const w of f.walls) for (const p of [w.a, w.b]) assert.equal(slits({ ...f, walls: f.walls.map((v) => ({ ...v, openings: [] })) }, p), 0, `${name}: joint of ${w.id}`);
  }
});

// ---- what the tool adds ------------------------------------------------------------
const bath = (more, fixed = []) => { const p = changed((f) => { Object.assign(f.rooms[1], { type: 'bath', ...more }); f.fixed.push(...fixed); }), h = resolve(p), { items } = furnish(h); return { h, items, types: items.filter((i) => i.room === 'bed').map((i) => i.type) }; };
test('fixtures are only made up where the plan shows none, and then they are named', () => {
  const free = bath({}); for (const t of ['toilet', 'basin', 'bath']) assert.ok(free.types.includes(t)); assert.ok(invented(free.h, free.items).some((q) => q.room === 'Bedroom' && q.what.includes('toilet')));
  const basin = { type: 'basin', box: [800, 125, 860, 165] }, drawn = bath({}, [basin]); assert.ok(drawn.types.includes('basin')); assert.ok(!drawn.types.includes('toilet')); assert.ok(!invented(drawn.h, drawn.items).some((q) => q.room === 'Bedroom'));
  assert.ok(bath({ add: 'all' }, [basin]).types.includes('toilet')); assert.ok(!bath({ add: 'furniture' }).types.includes('toilet'));
  assert.deepEqual([...new Set(bath({ add: 'nothing' }).types)], ['ceiling']);
});
test('a bookcase that stands free has books on both sides, one at a wall does not', () => {
  const make = (box) => furnish(resolve(changed((f) => { f.fixed.push({ type: 'shelves', box }); }))).items.find((i) => i.type === 'shelf' && i.fixed);
  assert.ok(make([250, 300, 400, 340]).both); assert.ok(!make([250, 545, 400, 578]).both);
});
test('"faces" turns an item the way the plan shows it', () => {
  const at = (faces) => furnish(resolve(changed((f) => { f.fixed.push({ type: 'sofa', box: [250, 300, 430, 390], faces }); }))).items.find((i) => i.type === 'sofa' && i.fixed), front = (i) => [-Math.sin(i.angle), Math.cos(i.angle)];
  assert.ok(front(at('up'))[1] < -0.99); assert.ok(front(at('down'))[1] > 0.99);
});
test('the first view has nothing close in front of it', () => {
  for (const name of ['modern-flat', 'round-cabin', 'blueprint-house']) { const h = resolve(JSON.parse(fs.readFileSync(path.join(root, 'examples', name, 'plan.json'), 'utf8'))), { items } = furnish(h), v = viewpoints(h, items).first(entrance(h)); assert.ok(v.clear > 1.1, `${name}: something stands ${v.clear.toFixed(2)} m away`); }
});

// ---- snap ----------------------------------------------------------------------------
test('snap measures a door from wall to wall, not from lining to lining', () => {
  const p = sample(); p.units = 'px'; const pic = new Picture(1000, 700, new Uint8Array(1000 * 700 * 3).fill(255)), rect = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let k = 0; k < 3; k++) pic.data[(y * 1000 + x) * 3 + k] = v; };
  rect(100, 100, 900, 120, 0); rect(880, 100, 900, 600, 0); rect(100, 580, 900, 600, 0); rect(100, 100, 120, 600, 0); rect(495, 100, 505, 600, 0);
  rect(140, 580, 246, 600, 255); rect(140, 588, 147, 596, 0); rect(239, 588, 246, 596, 0); rect(495, 360, 505, 440, 255); rect(220, 100, 380, 120, 255); rect(620, 100, 780, 120, 255);
  const front = p.floors[0].openings[0]; front.at = [193, 590]; front.width = 90; snapPlan(pic, resolve(p), p, 0); assert.ok(Math.abs(front.width - 106) < 1.6, `width became ${front.width}`);
});
