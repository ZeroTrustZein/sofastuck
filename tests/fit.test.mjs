// The fit maths against cases whose answer is known from a formula or by plain arithmetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolve, tidy, inPolygon } from '../skills/will-it-fit/scripts/lib/geometry.mjs';
import { furnish } from '../skills/will-it-fit/scripts/lib/furnish.mjs';
import { buildWorld, clearance, restOnStair, onStair, reach, FRAME } from '../skills/will-it-fit/scripts/fit/moves.mjs';
import { search, refine, measure } from '../skills/will-it-fit/scripts/fit/route.mjs';
import { places as placesIn, keepFree, stays } from '../skills/will-it-fit/scripts/lib/stand.mjs';
import { judge, shape } from '../skills/will-it-fit/scripts/fit/judge.mjs';
import { steady, film } from '../skills/will-it-fit/scripts/fit/film.mjs';
import { readAsk } from '../skills/will-it-fit/scripts/fit.mjs';
import { differences, COPIES } from '../tools/sync-shared.mjs';
import { twoFloors, root } from './helpers.mjs';

const Q = Math.PI / 2, home = (walls, openings = [], heights = {}, rooms = []) => tidy(resolve({ version: 1, units: 'm', heights: { ceiling: 2.6, door: 2.05, ...heights }, floors: [{ id: 'g', points: {}, walls: walls.map(([a, b], i) => ({ id: `w${i}`, a, b, thickness: 0.1, kind: 'inner' })), openings, rooms }] }));
/** Best clearance on any way, in metres to each side. No doubt about the plan here: these are pure geometry. */
const best = (h, size, a, b, opt) => { const w = buildWorld(h), s = search(w, size, { f: 0, roll: 0, ph: 0, ...a }, { f: 0, roll: 0, ph: 0, ...b }, opt); return s.path ? measure(w, size, refine(w, size, s.path).path, 0, 0.06, 0.005).c : -1; };

test('round an L-corner, the longest box is the one the textbook formula gives', () => {
  const corner = (a, b) => home([[[-0.05, -0.05], [5.05, -0.05]], [[-0.05, -0.05], [-0.05, 5.05]], [[a + 0.05, b + 0.05], [a + 0.05, 5.05]], [[a + 0.05, b + 0.05], [5.05, b + 0.05]], [[-0.05, 5.05], [a + 0.05, 5.05]], [[5.05, -0.05], [5.05, b + 0.05]]]);
  // corridors a and b wide, box w wide: L = min over t of (a sin t + b cos t - w) / (sin t cos t)
  const longest = (a, b, w) => { let m = 9; for (let t = 0.01; t < 1.56; t += 0.001) m = Math.min(m, (a * Math.sin(t) + b * Math.cos(t) - w) / (Math.sin(t) * Math.cos(t))); return m; };
  for (const [a, b, w] of [[1, 1, 0.6], [1.2, 0.9, 0.5], [0.9, 1.4, 0.7]]) for (const [more, fits] of [[-0.03, true], [0.03, false]]) {
    const L = longest(a, b, w) + more, c = best(corner(a, b), [L, w, 2.5], { th: Q, x: a / 2 + 0.05, y: 5 - L / 2 }, { th: 0, x: 5 - L / 2, y: b / 2 + 0.05 }, { tilt: false, side: false });
    assert.equal(c > 0, fits, `corridors ${a} and ${b}, box ${L.toFixed(2)} x ${w}: ${c.toFixed(3)}`);
  }
});

const door = (width, head = 2.05, ceiling = 2.6, len = 4) => home([[[0, 0], [2 * len, 0]], [[2 * len, 0], [2 * len, 4]], [[2 * len, 4], [0, 4]], [[0, 4], [0, 0]], [[len, 0], [len, 4]]], [{ id: 'd', type: 'door', wall: 'w4', at: [len, 2], width: width + 2 * FRAME, head: head + FRAME }], { ceiling }, [0, len].map((x, i) => ({ id: `r${i}`, name: `r${i}`, type: 'room', polygon: [[x, 0], [x + len, 0], [x + len, 4], [x, 4]] })));
const through = (h, size, opt) => best(h, size, { th: 0, x: 1.6, y: 2 }, { th: 0, x: 6.4, y: 2 }, opt);
test('through a straight doorway, half of what is left over is free on each side', () => {
  assert.ok(Math.abs(through(door(0.8), [2, 0.72, 1]) - 0.04) < 0.004);
  assert.ok(Math.abs(through(door(0.8), [2, 0.9, 0.74]) - 0.03) < 0.004, 'laid on its side'); assert.ok(through(door(0.8), [2, 0.9, 0.74], { tilt: false, side: false }) < -0.03, 'without laying it down');
  assert.ok(through(door(0.8), [2, 0.84, 0.83]) < 0);
});
test('a tall thing tilts under a door head, and stands up again only if its diagonal is below the ceiling', () => {
  // 2.3 m tall, 0.6 m deep: the diagonal is 2.377 m
  const up = (ceiling) => best(door(0.9, 2.05, ceiling), [2.3, 0.6, 0.6], { th: 0, x: 1.6, y: 2 }, { th: 0, x: 6.4, y: 2, ph: Q }, {});
  assert.ok(up(2.45) > 0); assert.ok(up(2.35) < 0);
});
test('a tilted box is measured exactly', () => {
  const w = buildWorld(door(0.9)), s = [2, 0.6, 0.5], ph = 0.7, top = 2 * Math.sin(ph) + 0.5 * Math.cos(ph), h = home([[[0, 0], [9, 0]]]), W = buildWorld(h);
  assert.ok(Math.abs(2 * reach(s, { ph, roll: 0 }).hz - top) < 1e-9);
  // in the middle of the doorway the head is the closest thing above it
  const flat = [2, 0.6, 1.95]; assert.ok(Math.abs(clearance(w, flat, { f: 0, x: 4, y: 2, th: 0, ph: 0, roll: 0 }, 0, 0.3) - 0.1) < 1e-6);
  // lower end 5 cm from a wall behind it
  const p = { f: 0, x: 4, y: 0.05 + 0.05 + reach(s, { ph, roll: 0 }).hu, th: Q, ph, roll: 0 }; assert.ok(Math.abs(clearance(W, s, p, 0, 0.3) - 0.05) < 1e-6);
});
test('an item on a stair lies on the edges of the steps', () => {
  const p = twoFloors(), h = tidy(resolve(p)), w = buildWorld(h), st = w.stairs[0]; assert.ok(st.straight); const slope = Math.atan2(h.floors[1].y / st.steps.slice(1, -1).length, (st.length) / st.steps.slice(1, -1).length), s = [1.2, 0.4, 0.5], pose = onStair(st, { st: 0, s: st.length / 2, ph: slope, roll: 0 }), z = restOnStair(st, s, pose), R = reach(s, pose);
  // its underside touches the highest nosing and passes under none
  const under = (a) => z + R.hz + (-R.hz) + (a - (-R.l * R.C + R.h * R.S)) * Math.tan(slope), gaps = st.steps.filter(([a]) => a > pose.s - R.l * R.C + R.h * R.S && a < pose.s + R.l * R.C).map(([a, , top]) => under(a - pose.s) - top); assert.ok(gaps.length > 2); assert.ok(Math.abs(Math.min(...gaps)) < 0.001, String(gaps)); // the home is rounded to millimetres
});

// ---- real plans ---------------------------------------------------------------------
const load = (n) => tidy(resolve(JSON.parse(fs.readFileSync(path.join(root, 'examples', n, 'plan.json'), 'utf8')))), flat = load('modern-flat'), house = load('blueprint-house');
const M = { doors: {}, ceilings: {}, stairs: {} }, ask = (h, room, kind, w, d, t, more = {}) => ({ room, measured: M, item: { name: kind, kind, model: kind, width: w, depth: d, height: t }, ...more }), run = (h, a) => judge(h, furnish(h).items, a, { limit: 900 });
test('a sofa far too high for the door is a no, also on its side', () => assert.equal(run(flat, ask(flat, 'living', 'sofa', 2.1, 0.88, 0.9)).route.answer, 'no'));
test('places keep clear of doors, windows and what is built in, and leave a way to walk', () => {
  const things = furnish(house).items.filter(stays), places = (w, room, size) => placesIn(house, room, things, size), w = null, room = house.floors[0].rooms.find((r) => r.id === 'living'), P = places(w, room, [2.4, 0.95, 1.4]); assert.ok(P.length > 1);
  const Z = keepFree(house, room).zones.filter((z) => z.above < 1.38); for (const p of P) { assert.ok(p.walk >= 0.6); for (const z of Z) for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const [a, b, , d] = z.poly, q = [a[0] + ((b[0] - a[0]) * i) / 10 + ((d[0] - a[0]) * j) / 10, a[1] + ((b[1] - a[1]) * i) / 10 + ((d[1] - a[1]) * j) / 10]; if (z.poly.length === 4 && i % 10 && j % 10) assert.ok(!inPolygon(q, p.foot), z.why); } }
  // windows, straight from the plan: a point 30 cm inside a low window is never inside a tall item
  const front = house.floors[0].walls.flatMap((l) => l.openings.filter((o) => o.type === 'window' && o.y0 < 1.3).flatMap((o) => [-1, 1].map((s) => [o.at[0] + l.n[0] * s * 0.3, o.at[1] + l.n[1] * s * 0.3]))).filter((q) => inPolygon(q, room.polygon));
  assert.ok(front.length > 1, 'the room has low windows'); for (const p of P) for (const q of front) assert.ok(!inPolygon(q, p.foot), 'in front of a window');
  assert.equal(places(w, room, [9, 1, 1]).length, 0); assert.equal(places(w, room, [1, 1, 2.8]).length, 0);
});
test('a tall item is carried by its longest side and ends upright', () => {
  const s = shape({ width: 0.8, depth: 0.35, height: 2.1 }); assert.deepEqual(s.size, [2.1, 0.35, 0.8]); const R = reach(s.size, s.stand({ c: [0, 0], angle: 0 })); assert.ok(Math.abs(R.hz - 1.05) < 1e-9 && Math.abs(R.hu - 0.4) < 1e-9 && Math.abs(R.b - 0.175) < 1e-9);
});

test('nothing is carried through the air over the open stairwell', () => {
  const w = buildWorld(house), st = w.stairs.find((s) => s.straight), s = (st.hole + st.length) / 2 - 0.3, p = { f: st.to, x: st.a[0] + st.u[0] * s, y: st.a[1] + st.u[1] * s, th: 0, ph: 0, roll: 0 };
  assert.ok(clearance(w, [0.3, 0.3, 0.3], p, 0, 0.3) < 0);
});
test('every point of a carried item stays out of the walls', () => {
  // a second way to look at it: points on the drawn box, moved the way the page moves it
  const a = ask(house, 'living', 'sofa', 2.4, 0.8, 0.7), j = run(house, a), F = film(j, a); assert.equal(j.route.answer, 'yes'); let near = 0, bad = 0;
  const pts = []; for (let i = 0; i <= 12; i++) for (let k = 0; k <= 4; k++) for (const [u, v, n] of [[0, 1, 2], [0, 2, 1], [1, 2, 0]]) for (const e of [-1, 1]) { const q = [0, 0, 0]; q[u] = i / 6 - 1; q[v] = k / 2 - 1; q[n] = e; pts.push([q[0] * 1.2, (q[1] + 1) * 0.35, q[2] * 0.4]); }
  const walls = j.world.floors[0].prisms.filter((p) => p.kind !== 'item' && p.kind !== 'railing');
  for (const f of F.frames) { if (f[11]) continue; const [, X, Y, Z, x, y, z, w] = f; for (const [a0, b0, c0] of pts) { const tx = 2 * (y * c0 - z * b0), ty = 2 * (z * a0 - x * c0), tz = 2 * (x * b0 - y * a0), q = [X + a0 + w * tx + y * tz - z * ty, Y + b0 + w * ty + z * tx - x * tz, Z + c0 + w * tz + x * ty - y * tx]; for (const p of walls) { if (q[1] <= p.z0 + 0.002 || q[1] >= p.z1 - 0.002) continue; if (q[0] < p.box[0] - 0.1 || q[0] > p.box[2] + 0.1 || q[2] < p.box[1] - 0.1 || q[2] > p.box[3] + 0.1) continue; near++; if (inPolygon([q[0], q[2]], p.P)) bad++; } } }
  assert.ok(near > 200, `only ${near} points came near a wall`); assert.equal(bad, 0);
});

// ---- what a person writes ---------------------------------------------------------------
test('sizes are never guessed', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fit-')), 'ask.json'), read = (o) => { fs.writeFileSync(f, JSON.stringify(o)); return readAsk(f).bad; }, good = { plan: 'plan.json', room: 'x', item: { kind: 'sofa', width: '240 cm', depth: "3'1\"", height: '85 cm', source: 'typed by the person' } };
  assert.deepEqual(read(good), []); assert.ok(read({ ...good, item: { ...good.item, height: undefined } }).some((b) => /height is missing/.test(b))); assert.ok(read({ ...good, item: { ...good.item, source: undefined } }).some((b) => /source/.test(b))); assert.ok(read({ ...good, item: { ...good.item, width: 240 } }).some((b) => /unit/.test(b))); assert.ok(read({ ...good, itme: 1 }).some((b) => /itme/.test(b)));
  fs.rmSync(path.dirname(f), { recursive: true });
});
test('every skill carries an exact copy of the shared files', () => { for (const s of COPIES) assert.deepEqual(differences(s), [], s + ': run node tools/sync-shared.mjs'); });
