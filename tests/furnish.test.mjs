// Styles and changes to rooms: which are allowed, which are refused, and that the plan stays as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolve, tidy, inPolygon, rectCorners, add, dist, segDistance } from '../skills/furnish/scripts/lib/geometry.mjs';
import { furnish } from '../skills/furnish/scripts/lib/furnish.mjs';
import { checkWalk } from '../skills/furnish/scripts/lib/check.mjs';
import { applyEdits, addExtras, PIECES, find, rules } from '../skills/furnish/scripts/style/edit.mjs';
import { builtIn, readStyle, readStyles, apart, ALIKE } from '../skills/furnish/scripts/style/styles.mjs';
import { LOOKS, shapesIn } from '../skills/furnish/scripts/style/looks.mjs';
import { prepare } from '../skills/furnish/scripts/furnish.mjs';
import { root } from './helpers.mjs';

const planFile = path.join(root, 'examples/blueprint-house/plan.json');
const load = (n) => { const h = tidy(resolve(JSON.parse(fs.readFileSync(path.join(root, `examples/${n}/plan.json`), 'utf8')))); return { h, items: furnish(h).items }; }, homes = Object.fromEntries(['blueprint-house', 'modern-flat', 'round-cabin'].map((n) => [n, load(n)]));
/** One empty room, 4 x 3 m inside, door in the left wall opening inwards, window on the right with its sill at 90 cm. */
const bare = (w = 4, d = 3) => tidy(resolve({ version: 1, units: 'm', heights: { ceiling: 2.5, door: 2.05 }, floors: [{ id: 'g', points: {}, walls: [[[0, 0], [w, 0]], [[w, 0], [w, d]], [[w, d], [0, d]], [[0, d], [0, 0]]].map(([a, b], i) => ({ id: `w${i}`, a, b, thickness: 0.1, kind: 'outer' })), openings: [{ id: 'door', type: 'door', wall: 'w3', at: [0, d / 2], width: 0.9, entrance: true, swing: 'room' }, { id: 'win', type: 'window', wall: 'w1', at: [w, d / 2], width: 1.2 }], rooms: [{ id: 'room', name: 'Room', type: 'office', polygon: [[0, 0], [w, 0], [w, d], [0, d]] }] }] }));
const room = (h, id = 'room') => h.floors.flatMap((f) => f.rooms.map((r) => ({ ...r, floor: f.index }))).find((r) => r.id === id), one = (h, items, e) => { const r = applyEdits(h, items, [e]); return { ...r, log: r.log[0] }; };
const box = (c, w, d, a = 0, type = 'desk', h = 0.75) => ({ id: 'x', type, floor: 0, room: 'room', c, w, d, h, angle: a, solid: true });

test('a piece is refused by the rule it breaks, and only by that one', () => {
  const h = bare(), R = rules(h, room(h), []), why = (i, front) => R.test(i, front)?.[0] ?? null;
  assert.equal(why(box([2, 1.5], 1, 0.6)), null, 'free in the middle'); assert.equal(why(box([2, 0.3], 1, 0.6)), 'room', 'five centimetres into the wall'); assert.equal(why(box([2, 0.36], 1, 0.6)), null, 'just clear of the wall');
  assert.equal(why(box([0.6, 1.5], 0.6, 0.6)), 'door', 'under the door leaf'); assert.equal(why(box([0.6, 2.6], 0.6, 0.6)), null, 'beside the door');
  assert.equal(why(box([3.6, 1.5], 0.6, 0.6, 0, 'wardrobe', 2.1)), 'window', 'tall, before the window'); assert.equal(why(box([3.6, 1.5], 0.6, 0.6)), null, 'low, before the window'); assert.equal(why(box([2, 1.5], 0.6, 0.6, 0, 'wardrobe', 2.6)), 'ceiling');
  const taken = rules(h, room(h), [{ ...box([2, 1.5], 1, 1, 0, 'bed'), id: 'bed' }]); assert.equal(taken.test(box([2.7, 1.5], 0.6, 0.6), 0)?.[0], 'taken'); assert.equal(taken.test(box([2, 0.4], 0.6, 0.6), 0), null); assert.equal(taken.test(box([2, 0.4], 0.6, 0.6), 0.75)?.[0], 'taken', 'no room left to sit at it');
});
test('a desk goes where asked, and a wish that cannot be is refused with what does fit', () => {
  const h = bare(), near = (i, p) => dist(i.c, p), desk = one(h, [], { room: 'room', do: 'add', piece: 'desk', where: 'window' }), corner = one(h, [], { room: 'room', do: 'add', piece: 'desk', where: 'corner' });
  assert.ok(desk.log.done && near(desk.items[0], [4, 1.5]) < 0.6, 'at the window'); assert.ok(near(corner.items[0], [4, 1.5]) > 1);
  const big = one(bare(2.2, 2), [], { room: 'room', do: 'add', piece: 'sofa' }); assert.equal(big.log.done, false); assert.equal(big.items.length, 0, 'nothing is placed'); assert.match(big.log.words, /2?1?0 x 92 cm does not fit in Room/);
  assert.ok(big.log.near.length, 'says what fits'); const m = /(\d+) x (\d+) cm/.exec(big.log.near[0]); assert.ok(m && +m[1] < 210, big.log.near[0]);
});
test('what is offered instead really fits', () => {
  const { h, items } = homes['blueprint-house'], r = one(h, items, { room: 'bednw', do: 'add', piece: 'grand piano' }); assert.equal(r.log.done, false); assert.deepEqual(r.items, items, 'nothing moved');
  const to = /this one does fit in (.+)$|does fit in (.+)$/.exec(r.log.near[0]), room = h.floors.flatMap((f) => f.rooms).find((q) => q.name === (to?.[1] || to?.[2])); assert.ok(room && room.id !== 'bednw', r.log.near[0]); const id = room.id; assert.equal(one(h, items, { room: id, do: 'add', piece: 'grand piano' }).log.done, true);
});
test('swap, move and remove change one piece, and drawn or plumbed things stay', () => {
  const { h, items } = homes['blueprint-house'], of = (L, r, t) => L.filter((i) => i.room === r && i.type === t);
  const a = one(h, items, { room: 'bedsw', do: 'swap', item: 'wardrobe', piece: 'bookcase' }); assert.ok(a.log.done); assert.equal(of(a.items, 'bedsw', 'wardrobe').length, 0); assert.equal(of(a.items, 'bedsw', 'shelf').length, 1);
  const b = one(h, items, { room: 'bednw', do: 'remove', item: 'bed' }); assert.equal(of(b.items, 'bednw', 'bed').length + of(b.items, 'bednw', 'nightstand').length, 0, 'the bedside table goes with the bed'); assert.equal(of(b.items, 'bednw', 'desk').length, 1);
  const c = one(h, items, { room: 'living', do: 'move', item: 'lamp', by: { up: 0.1 } }), was = of(items, 'living', 'lamp')[0]; if (c.log.done) assert.ok(Math.abs(of(c.items, 'living', 'lamp')[0].c[1] - was.c[1] + 0.1) < 1e-9); else assert.ok(c.log.near.length || c.log.words);
  assert.match(one(h, items, { room: 'bath', do: 'remove', item: 'toilet' }).log.words, /stays/); assert.match(one(h, items, { room: 'living', do: 'remove', item: 'fireplace' }).log.words, /drawn on the plan/); assert.match(one(h, items, { room: 'hall', do: 'remove', item: 'bed' }).log.words, /there is no bed/);
});
/** The same rules, worked out again in another way: corners and points instead of the code's own box tests. */
function audit(h, items, name) {
  const inside = (p, i) => { const q = [p[0] - i.c[0], p[1] - i.c[1]], c = Math.cos(i.angle), s = Math.sin(i.angle); return Math.abs(q[0] * c + q[1] * s) < i.w / 2 - 0.03 && Math.abs(-q[0] * s + q[1] * c) < i.d / 2 - 0.03; };
  for (const i of items.filter((q) => q.solid && !q.fixed && !q.rides && (q.piece || q.extra))) {
    const f = h.floors[i.floor], r = f.rooms.find((q) => q.id === i.room), C = rectCorners(i.c, i.w - 0.05, i.d - 0.05, i.angle); assert.ok(C.every((p) => inPolygon(p, r.clear)), `${name}: ${i.id} stands in a wall`);
    const pts = []; for (let u = -0.5; u <= 0.5; u += 0.1) for (let v = -0.5; v <= 0.5; v += 0.1) pts.push([i.c[0] + Math.cos(i.angle) * u * i.w - Math.sin(i.angle) * v * i.d, i.c[1] + Math.sin(i.angle) * u * i.w + Math.cos(i.angle) * v * i.d]);
    for (const o of items) if (o !== i && o.solid && o.floor === i.floor && !o.rides && !o.high && o.type !== 'rug') assert.ok(!pts.some((p) => inside(p, i) && inside(p, o)), `${name}: ${i.id} stands in ${o.id}`);
    for (const w of f.walls) for (const o of w.openings) if (o.type !== 'window' && o.sides.includes(r.id)) for (const s of [-1, 1]) for (const t of [-0.35, 0, 0.35]) for (const k of [0.1, 0.35, 0.6]) assert.ok(!inside(add(add(o.at, w.d, t * o.width), w.n, s * (w.t / 2 + k)), i), `${name}: ${i.id} blocks ${o.id}`);
  }
}
test('in every style on every example, extras stand free, block no door and close off no room', () => {
  for (const [n, { h, items }] of Object.entries(homes)) { const before = checkWalk(h, items).reach; for (const s of builtIn()) { const all = addExtras(h, items, s.extras), name = `${n}, ${s.id}`; audit(h, all, name); const now = checkWalk(h, all).reach; for (const k of Object.keys(before)) if (before[k]) assert.ok(now[k], `${name}: ${k} is shut off`); if (n === 'blueprint-house') assert.ok(all.some((i) => i.extra), `${name}: no signature piece found a place`); } }
});
test('a picture hangs on a wall of its own room and never over an opening', () => {
  for (const [n, { h, items }] of Object.entries(homes)) for (const i of items.filter((q) => ['art', 'ledge', 'mirror', 'clock', 'towels', 'bottles', 'sconce'].includes(q.type))) {
    const f = h.floors[i.floor], r = f.rooms.find((q) => q.id === i.room), u = [Math.cos(i.angle), Math.sin(i.angle)], v = [-u[1], u[0]]; for (const s of [-0.48, 0, 0.48]) { const p = add(i.c, u, i.w * s); assert.ok(inPolygon(add(p, v, 0.06), r.clear), `${n}: ${i.id} hangs outside ${r.id}`); assert.ok(f.walls.some((w) => w.kind !== 'railing' && segDistance(add(p, v, -0.05), w.a, w.b).d < w.t / 2 + 0.05), `${n}: no wall behind ${i.id}`); for (const w of f.walls) for (const o of w.openings) if (i.y0 < o.y1 && i.y0 + i.h > o.y0) assert.ok(segDistance(add(p, v, -0.05), add(w.a, w.d, o.t0), add(w.a, w.d, o.t1)).d > w.t / 2, `${n}: ${i.id} hangs over ${o.id}`); }
  }
});
test('no two built-in styles look alike, and every one is free of mistakes', () => {
  const all = builtIn(), read = all.map((s) => { const [st, bad] = readStyle(s, all); assert.deepEqual(bad, []); return st; }); assert.equal(read.length, 5);
  read.forEach((a, i) => read.slice(i + 1).forEach((b) => assert.ok(apart(a, b) > ALIKE, `${a.id} and ${b.id}: ${apart(a, b).toFixed(1)}`))); assert.equal(apart(read[0], read[0]), 0); assert.ok(apart(read[0], { ...read[0], colours: { ...read[0].colours, wood: '#c09a70' } }) < ALIKE);
});
test('every make keeps to the width and depth its piece has in the plan', () => {
  const size = { sofa: [2.2, 0.92, 0.8], armchair: [0.78, 0.8, 0.8], coffee: [1.1, 0.6, 0.4], bed: [1.7, 2.1, 0.6], nightstand: [0.44, 0.4, 0.55], wardrobe: [1.5, 0.6, 2.2], shelf: [1.2, 0.3, 2] };
  for (const [t, [w, d, h]] of Object.entries(size)) for (const m of Object.keys(LOOKS[t] || {})) { let x = 0, z = 0; for (const q of shapesIn({ [t]: m })({ type: t, w, d, h, tone: 0 })) { const [a, b] = q.k === 'box' ? [q.s[0] / 2, q.s[2] / 2] : q.k === 'cyl' && !q.rx && !q.rz ? [Math.max(q.s[0], q.s[1]), Math.max(q.s[0], q.s[1]) * (q.sz || 1)] : [0, 0]; if (q.ry) continue; x = Math.max(x, Math.abs(q.p[0]) + a); z = Math.max(z, Math.abs(q.p[2]) + b); } assert.ok(x < w / 2 + 0.08 && z < d / 2 + (m === 'ladder' ? 0.3 : 0.12), `${t} ${m}: ${(2 * x).toFixed(2)} x ${(2 * z).toFixed(2)}`); }
});
test('mistakes in an own style and in edits are named', () => {
  const own = { id: 'sea', name: 'By the sea', from: 'by the sea', base: 'warm-modern' }, bad = (o) => readStyle({ ...own, ...o })[1].join('\n'); assert.equal(bad({}), '');
  assert.match(bad({ from: undefined }), /"from" is missing/); assert.match(bad({ colours: { wood: 'brown' } }), /colours\.wood/); assert.match(bad({ colours: { sofa: '#ffffff' } }), /not a known key/); assert.match(bad({ floors: { default: { pattern: 'marble', colour: '#ffffff' } } }), /no pattern "marble"/); assert.match(bad({ walls: { default: { colour: '#ffffff', low: { colour: '#000000', height: 95 } } } }), /length with its unit/); assert.match(bad({ makes: { sofa: 'round' } }), /makes\.sofa/); assert.match(bad({ light: { strength: 3 } }), /strength/); assert.match(bad({ base: 'nope' }), /not a built-in/);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'furnish-')), 's.json'), err = (o) => { fs.writeFileSync(f, JSON.stringify({ plan: planFile, ...o })); return prepare(f).bad.join('\n'); };
  assert.match(err({ styles: ['art deco'] }), /no style "art deco"/); assert.match(err({ edits: [{ room: 'attic', do: 'add', piece: 'desk' }] }), /no room "attic"/); assert.match(err({ edits: [{ room: 'living', do: 'add', piece: 'spaceship' }] }), /do not know/); assert.match(err({ edits: [{ room: 'living', do: 'add', piece: 'desk', size: { width: 120 } }] }), /length with a unit/); assert.equal(err({ styles: ['Japanese calm'] }), '');
});
test('new floors in an own style keep the bathroom of its base', () => { const [s] = readStyle({ id: 'a-b', name: 'A', from: 'x', base: 'warm-modern', floors: { default: { pattern: 'boards', colour: '#112233' } } }); assert.equal(s.floors.living, undefined); assert.equal(s.floors.bath.pattern, 'checks'); });
