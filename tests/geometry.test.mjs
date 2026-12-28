import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve, wallPieces, wallOutline, parseLength, parseArea, dist, polygonArea, Walker, Nav, inPolygon, stairOpen } from '../skills/floorplan-to-3d/scripts/lib/geometry.mjs';
import { sideQuads } from '../skills/floorplan-to-3d/scripts/lib/surfaces.mjs';
import { furnish } from '../skills/floorplan-to-3d/scripts/lib/furnish.mjs';
import { sample, changed, twoFloors } from './helpers.mjs';

const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const wall = (h, id, f = 0) => h.floors[f].walls.find((w) => w.id === id);

test('lengths and areas are read the way plans print them', () => {
  near(parseLength('13\'-3"'), 4.0386, 1e-4); near(parseLength('6\'-7 3/4"'), 2.0257, 1e-3); near(parseLength('3.45 m'), 3.45); near(parseLength('3,45 m'), 3.45); near(parseLength('345 cm'), 3.45); near(parseLength('3450 mm'), 3.45);
  near(parseArea('17.5 m2'), 17.5); near(parseArea('100 sq ft'), 9.29); assert.ok(!parseLength('big'));
});

test('the scale turns pixels into metres', () => { const h = resolve(sample()); near(h.metresPerUnit, 0.01, 1e-6); near(wall(h, 'w5').L, 4.8); near(wall(h, 'w1').t, 0.2); });

test('a room is measured inside its walls', () => { const r = resolve(sample()).floors[0].rooms[0]; near(r.area, 3.75 * 4.6, 0.03); });

test('an opening leaves exactly its hole in the wall', () => {
  const h = resolve(sample()), w = wall(h, 'w5'), o = w.openings[0], P = wallPieces(w), solid = P.reduce((s, p) => s + (p.t1 - p.t0) * (p.y1 - p.y0), 0);
  near(solid, w.L * w.h - o.width * o.y1, 0.12); // the ends may be trimmed or stretched by the joints
  for (const y of [0.1, 1, o.y1 - 0.05]) assert.ok(!P.some((p) => o.tc > p.t0 && o.tc < p.t1 && y > p.y0 && y < p.y1), `something fills the door at ${y} m`);
  assert.ok(P.some((p) => o.tc > p.t0 && o.tc < p.t1 && p.y0 >= o.y1 - 0.01), 'the wall above the door is missing');
});

test('a window keeps the wall below and above it', () => {
  const w = wall(resolve(sample()), 'w1'), o = w.openings[0], P = wallPieces(w).filter((p) => o.tc > p.t0 && o.tc < p.t1);
  assert.ok(P.some((p) => p.y0 === 0 && Math.abs(p.y1 - o.y0) < 0.01)); assert.ok(P.some((p) => Math.abs(p.y0 - o.y1) < 0.01 && Math.abs(p.y1 - w.h) < 0.01));
});

test('the visible wall faces leave the door open too', () => {
  const h = resolve(sample()), f = h.floors[0], w = wall(h, 'w5'), o = w.openings[0];
  for (const side of [1, -1]) assert.ok(!sideQuads(f, w, side).some((q) => o.tc > q.t0 && o.tc < q.t1 && 1 > q.y0 && 1 < q.y1));
});

// the two faces and the middle of the joint, 3 shared points in all
const cornersMeet = (w, v) => { let n = 0; for (const p of wallOutline(w)) for (const q of wallOutline(v)) if (dist(p, q) < 0.002) n++; return n; };
test('square corners are mitred: both faces of both walls meet', () => { const h = resolve(sample()); assert.equal(cornersMeet(wall(h, 'w1'), wall(h, 'w2')), 3); });

test('angled walls keep their length, meet cleanly and give the right area', () => {
  const p = changed((f) => { f.points.B = [890, 210]; f.openings = f.openings.filter((o) => o.wall !== 'w1'); f.walls[4].a = [500, 160]; f.rooms[0].polygon[1] = [500, 160]; f.rooms[1].polygon[0] = [500, 160]; delete f.rooms[0].printed; delete f.rooms[1].printed; }), h = resolve(p), w = wall(h, 'w1');
  near(w.L, Math.hypot(7.8, 1)); assert.equal(cornersMeet(w, wall(h, 'w2')), 3);
  const O = wallOutline(w); near(Math.abs(polygonArea(O)), w.L * w.t, 0.03);
  const r = h.floors[0].rooms[1]; near(Math.abs(polygonArea(r.polygon)), 3.9 * (4.3 + 3.8) / 2, 0.02); assert.ok(r.area < Math.abs(polygonArea(r.polygon)));
});

test('a visitor walks through the door but not through the wall beside it', () => {
  const h = resolve(sample()), W = new Walker(h), w = wall(h, 'w5'), o = w.openings[0], go = (z) => { let p = { x: o.at[0] - 1, y: 0, z }; for (let i = 0; i < 40; i++) p = W.move(p, 0.05, 0); return p.x - o.at[0]; };
  assert.ok(go(o.at[1]) > 0.5, 'stopped in the doorway'); assert.ok(go(o.at[1] - 1.5) < -0.25, 'went through the wall');
});
test('one very long step does not jump over a wall', () => { const h = resolve(sample()), W = new Walker(h), w = wall(h, 'w5'); const p = W.move({ x: w.a[0] - 1, y: 0, z: w.a[1] + 1 }, 3, 0); assert.ok(p.x < w.a[0]); });
test('a window to the floor does not let anyone out', () => {
  const h = resolve(changed((f) => { f.openings[2].sill = 0; })), W = new Walker(h), o = wall(h, 'w1').openings[0]; let p = { x: o.at[0], y: 0, z: o.at[1] + 1 }; for (let i = 0; i < 60; i++) p = W.move(p, 0, -0.05); assert.ok(p.z > o.at[1]);
});

test('the stair carries a visitor to the upper floor', () => {
  const h = resolve(twoFloors()), W = new Walker(h), st = h.floors[0].fixed.find((x) => x.type === 'stairs'), a = st.path[0]; let p = { x: a[0], y: 0, z: a[1] + 0.4 };
  for (let i = 0; i < 120; i++) p = W.move(p, 0, -0.05); near(p.y, h.floors[1].y, 0.02); assert.ok(p.z < st.path[1][1]);
});
test('the floor above is open over the stair, but not over its first steps', () => {
  const st = resolve(twoFloors()).floors[0].fixed.find((x) => x.type === 'stairs'), at = (u) => [st.path[0][0], st.path[0][1] + (st.path[1][1] - st.path[0][1]) * u];
  assert.ok(!stairOpen(st, at(0.05))); assert.ok(stairOpen(st, at(0.6))); assert.ok(!stairOpen(st, [st.path[0][0] + 1.5, st.path[0][1]]));
});

test('furniture stays inside its room, clear of doors, and leaves every room reachable', () => {
  for (const plan of [sample(), twoFloors()]) {
    const h = resolve(plan), { items } = furnish(h), solid = items.filter((i) => i.solid); assert.ok(solid.length > 0);
    for (const i of solid) { const f = h.floors[i.floor], r = f.rooms.find((q) => q.id === i.room), c = Math.cos(i.angle), s = Math.sin(i.angle);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = (a * i.w) / 2 * 0.97, y = (b * i.d) / 2 * 0.97; assert.ok(inPolygon([i.c[0] + x * c - y * s, i.c[1] + x * s + y * c], r.polygon), `${i.id} sticks out of ${r.id}`); }
      for (const o of f.walls.flatMap((w) => w.openings).filter((q) => q.type === 'door')) assert.ok(dist(i.c, o.at) > Math.min(i.w, i.d) / 2 + 0.25, `${i.id} stands in ${o.id}`); }
    const W = new Walker(h, items), nav = new Nav(h, W); for (const f of h.floors) for (const r of f.rooms) assert.ok(nav.path(nav.cellPoint(nav.near(h.floors[0].rooms[0].spot, 0, 2)), 0, r.spot, f.index), `${r.id} is cut off`);
  }
});
test('nobody walks on air over the stair opening', () => {
  const h = resolve(twoFloors()), W = new Walker(h), st = h.floors[0].fixed.find((x) => x.type === 'stairs'), y = h.floors[1].y; let p = { x: st.path[0][0] + 1.6, y, z: (st.path[0][1] + st.path[1][1]) / 2 };
  for (let i = 0; i < 40; i++) p = W.move(p, -0.05, 0); assert.ok(p.x > st.path[0][0] + st.width / 2 - 0.06 && p.y === y);
});
