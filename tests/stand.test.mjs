// "Does it stand here?" has one answer for every skill, and a yes says what it depends on.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolve, tidy } from '../skills/will-it-fit/scripts/lib/geometry.mjs';
import { furnish } from '../skills/will-it-fit/scripts/lib/furnish.mjs';
import { checkPlan } from '../skills/floorplan-to-3d/scripts/lib/check.mjs';
import { stands, stays, takeOut, openSides, standing } from '../skills/will-it-fit/scripts/lib/stand.mjs';
import { judge } from '../skills/will-it-fit/scripts/fit/judge.mjs';
import { film, words } from '../skills/will-it-fit/scripts/fit/film.mjs';
import { applyEdits } from '../skills/furnish/scripts/style/edit.mjs';
import { question } from '../skills/walkthrough-video/scripts/clip/carry.mjs';
import { root } from './helpers.mjs';

/** Two rooms side by side, 4 x 4 m each, with a wide way in and a double door between them. */
const flat = ({ leaf, fixed = [], width = 1.46 } = {}) => tidy(resolve({ version: 1, units: 'm', heights: { ceiling: 2.6, door: 2.1 }, floors: [{ id: 'g', points: {},
  walls: [[[0, 0], [8, 0]], [[8, 0], [8, 4]], [[8, 4], [0, 4]], [[0, 4], [0, 0]], [[4, 0], [4, 4]]].map(([a, b], i) => ({ id: `w${i}`, a, b, thickness: 0.1, kind: i < 4 ? 'outer' : 'inner' })),
  openings: [{ id: 'front', type: 'opening', wall: 'w3', at: [0, 2], width: 2.4, entrance: true }, { id: 'pair', type: 'door', style: 'double', wall: 'w4', at: [4, 2], width, hinge: [4, 2 - width / 2], opens_into: 'far', ...(leaf ? { main_leaf: leaf } : {}) }],
  rooms: [{ id: 'near', name: 'Near room', type: 'hall', polygon: [[0, 0], [4, 0], [4, 4], [0, 4]] }, { id: 'far', name: 'Far room', type: 'living', polygon: [[4, 0], [8, 0], [8, 4], [4, 4]] }], fixed }] }));
const ask = (over = {}) => ({ room: 'far', measured: {}, item: { name: 'Your sofa', kind: 'sofa', width: 2, depth: 0.95, height: 0.9, source: 'test' }, ...over });
const fit = (h, a = ask(), all = furnish(h).items) => { const j = judge(h, all, a); return { j, film: film(j, a) }; };

test('a double door: when both leaves have to be open, the answer says so in every place', () => {
  const { j, film: F } = fit(flat()); assert.equal(j.route.answer, 'yes'); assert.equal(j.pairs.one, 'no');
  assert.equal(F.words.carry.word, 'Yes, with both doors open'); assert.match(F.words.carry.lines[0], /Both leaves of the door between .* have to be open. With only one leaf open \(69 cm, if both are equally wide\) it does not go through/); assert.ok(F.gates.some((g) => g.both === true), 'the page marks the door');
});
test('a double door with one wide leaf: that leaf is enough, and the answer is a plain yes', () => {
  const small = ask({ item: { name: 'Sofa', kind: 'sofa', width: 1.6, depth: 0.85, height: 0.8, source: 'test' } }), { j, film: F } = fit(flat({ leaf: 1.16 }), small); assert.equal(j.pairs.one, 'yes'); assert.equal(F.words.carry.word, 'Yes'); assert.ok(F.words.carry.lines.some((l) => /One leaf of .* is enough/.test(l)));
  const narrow = fit(flat({ leaf: 0.8 })); assert.equal(narrow.j.pairs.one, 'no'); assert.match(narrow.film.words.carry.lines[0], /one leaf open \(7\d cm\)/);
});
test('the wider leaf hangs at the hinge, and mistakes in it are named', () => {
  const o = flat({ leaf: 1.0 }).floors[0].walls.flatMap((w) => w.openings).find((q) => q.id === 'pair'); assert.deepEqual([...o.leaves].map((x) => +x.toFixed(2)).sort(), [0.46, 1]); assert.equal(+o.leaves[o.main].toFixed(2), 1);
  const plan = JSON.parse(fs.readFileSync(path.join(root, 'examples/blueprint-house/plan.json'), 'utf8')), d = plan.floors[0].openings.find((q) => q.type === 'door' && q.hinge), said = (over) => { const p = structuredClone(plan); Object.assign(p.floors[0].openings.find((q) => q.id === d.id), over); return checkPlan(p).errors.join('\n'); };
  assert.match(said({ style: 'hinged', main_leaf: d.width * 0.6 }), /belongs to a door with "style": "double"/); assert.match(said({ style: 'double', main_leaf: d.width * 0.3 }), /at least half/); assert.doesNotMatch(said({ style: 'double', main_leaf: d.width * 0.6 }), /main_leaf/);
});

const homes = Object.fromEntries(['blueprint-house', 'modern-flat', 'round-cabin'].map((n) => { const h = tidy(resolve(JSON.parse(fs.readFileSync(path.join(root, `examples/${n}/plan.json`), 'utf8')))); return [n, { h, items: furnish(h).items }]; }));
test('will-it-fit and furnish give the same answer for the same item and room', () => {
  const seen = { yes: 0, no: 0, close: 0 };
  for (const [n, { h, items }] of Object.entries(homes)) for (const room of h.floors.flatMap((f) => f.rooms).filter((r) => ['living', 'bedroom', 'dining', 'kitchen', 'study'].includes(r.type))) for (const size of [[2.28, 0.95, 0.83], [3.4, 1.1, 0.8], [5.2, 1.3, 0.8]]) {
    if (size[0] > 3 && ['kitchen', 'dining'].includes(room.id) && n === 'blueprint-house') continue; if (size[0] > 5 && !['bednw', 'living', 'kitchen'].includes(room.id)) continue; // a no takes long, because furnish looks for what does fit
    const s = stands(h, items, room, size), others = items.filter((i) => i.room !== room.id || i.fixed), log = applyEdits(h, others, [{ room: room.id, do: 'add', piece: 'sofa', size }]).log[0], what = `${n}, ${room.name}, ${size.join(' x ')}`;
    assert.equal(log.stands, s.answer, what); assert.equal(log.done, s.places.length > 0, `${what}: ${log.words}`); if (s.answer === 'yes') assert.ok(log.done, what); if (s.places[0]?.easy) assert.doesNotMatch(log.words, /little room/, `${what}: the comfort note differs`); if (s.answer === 'no') assert.ok(!log.done, what); if (s.answer === 'close' && log.done) assert.match(log.words, /too close to be sure/, what); seen[s.answer]++;
  }
  assert.ok(seen.yes > 5 && seen.no > 2, JSON.stringify(seen));
});
test('little room to walk or to use it is a note, not a no', () => {
  const { h, items } = homes['modern-flat'], size = [2.28, 0.95, 0.83], room = h.floors[0].rooms.find((r) => r.id === 'kitchen'), s = stands(h, items, room, size); assert.equal(s.answer, 'yes'); assert.equal(s.places[0].easy, false, 'the case is a tight one');
  const log = applyEdits(h, items.filter(stays), [{ room: 'kitchen', do: 'add', piece: 'sofa', size }]).log[0]; assert.ok(log.done, log.words); assert.match(log.words, /little room to use it/);
  const j = { stand: { ...s, loose: [], beside: [] }, route: { answer: 'no' }, spot: null }; assert.match(words(j, { item: { name: 'Sofa', width: 2.28, depth: 0.95, height: 0.83 } }).stand.lines.join(' '), /It stands there, but not comfortably/);
});
test('a room that joins the next one without a wall is not shut off by the item', () => {
  // 3 m wide, open to the next room over its full width: the sofa may stand there only if a way past it is left
  const h = tidy(resolve({ version: 1, units: 'm', floors: [{ id: 'g', points: {}, walls: [[[0, 0], [6, 0]], [[6, 0], [6, 3]], [[6, 3], [0, 3]], [[0, 3], [0, 0]]].map(([a, b], i) => ({ id: `w${i}`, a, b, thickness: 0.1, kind: 'outer' })), openings: [{ id: 'front', type: 'door', wall: 'w3', at: [0, 1.5], width: 0.9, hinge: [0, 1.05], opens_into: 'outside', entrance: true }],
    rooms: [{ id: 'a', name: 'A', type: 'living', polygon: [[0, 0], [3, 0], [3, 3], [0, 3]] }, { id: 'b', name: 'B', type: 'dining', polygon: [[3, 0], [6, 0], [6, 3], [3, 3]] }], fixed: [] }] })), room = h.floors[0].rooms[0], S = standing(h, room, []), across = (w) => { const y = 0.06 + w / 2; return [[2, y - w / 2], [2.9, y - w / 2], [2.9, y + w / 2], [2, y + w / 2]]; };
  assert.deepEqual(openSides(h.floors[0], room).map((s) => s.to.id), ['b']); assert.equal(S.passage(across(2.8)).open, false, 'no way past'); assert.equal(S.passage(across(1.9)).open, true, 'a metre is left');
  for (const n of ['blueprint-house', 'round-cabin']) for (const f of homes[n].h.floors) for (const r of f.rooms) for (const s of openSides(f, r)) assert.ok(s.L >= 0.5 && s.to.id !== r.id);
});
test('the tightest spot is something on the way, never the wall the item is set down against', () => {
  for (const [w, d] of [[2, 0.95], [3.2, 0.7]]) { const { j } = fit(flat({ width: 2.4 }), ask({ item: { name: 'Sofa', kind: 'sofa', width: w, depth: d, height: 0.8, source: 'test' } })); const e = j.report.each[j.report.tight]; assert.equal(j.spot.name, 'the door between Near room and Far room', `${w} x ${d}`); assert.ok(Math.hypot(e.pose.x - j.place.c[0], e.pose.y - j.place.c[1]) > 0.5, 'not where it is set down'); }
});

const drawn = (loose) => flat({ fixed: [{ type: 'sofa', box: [5.4, 0.1, 7.9, 1.05], faces: 'down', ...(loose ? { loose } : {}) }, { type: 'counter', box: [4.1, 3.3, 7.9, 3.95] }] });
test('a drawn sofa blocks when it is built in, makes way when it is loose, and "replaces" takes it out in both skills', () => {
  const size = [2.6, 0.95, 0.9], big = { name: 'Sofa', kind: 'sofa', width: 2.6, depth: 0.95, height: 0.9, source: 'test' }, edit = (h, over) => applyEdits(h, furnish(h).items, [{ room: 'far', do: 'add', piece: 'sofa', size, ...over }]);
  const built = drawn(false), loose = drawn(true), room = built.floors[0].rooms[1], sofas = (r) => r.items.filter((i) => i.type === 'sofa' && i.room === 'far');
  assert.equal(furnish(built).items.filter((i) => i.type === 'sofa' && i.fixed).length, 1); assert.equal(takeOut(furnish(built).items, room, 'sofa').gone.length, 1); assert.deepEqual(takeOut(furnish(built).items, room, 'piano').missing, ['piano']);
  const a = fit(built, ask({ item: big, replaces: 'sofa' })); assert.equal(a.j.stand.answer, 'yes'); assert.ok(a.film.words.stand.lines.some((l) => /takes the place of the sofa drawn on the plan/.test(l)), a.film.words.stand.lines.join(' '));
  const b = edit(built, { replaces: 'sofa' }); assert.ok(b.log[0].done, b.log[0].words); assert.match(b.log[0].words, /in place of the sofa/); assert.equal(sofas(b).length, 1);
  assert.match(edit(built, { replaces: 'piano' }).log[0].words, /there is no piano in Far room to replace/); assert.match(applyEdits(built, furnish(built).items, [{ room: 'far', do: 'remove', item: 'sofa' }]).log[0].words, /"loose": true/); assert.ok(applyEdits(loose, furnish(loose).items, [{ room: 'far', do: 'remove', item: 'sofa' }]).log[0].done);
  assert.ok(stands(loose, furnish(loose).items, room, size).spare > stands(built, furnish(built).items, room, size).spare, 'a loose sofa takes no room away');
});

test('the question in a clip is good English for every kind of name', () => {
  for (const [name, want] of [['Your sofa', 'Will your sofa fit?'], ['My old desk', 'Will my old desk fit?'], ['Sofa', 'Will the sofa fit?'], ['Deep sofa', 'Will the deep sofa fit?'], ['The big one', 'Will the big one fit?'], ['A piano', 'Will a piano fit?'], ["Anna's desk", "Will Anna's desk fit?"], ['TV bench', 'Will the TV bench fit?']]) assert.equal(question(name), want);
});
test('a printed size may belong to a part of an open room', () => {
  const plan = JSON.parse(fs.readFileSync(path.join(root, 'examples/blueprint-house/plan.json'), 'utf8')), k = resolve(plan).metresPerUnit, r = plan.floors[0].rooms.find((q) => q.id === 'living'), P = r.polygon.map((p) => (typeof p === 'string' ? plan.floors[0].points[p] : p)), x = Math.min(...P.map((p) => p[0])), y = Math.min(...P.map((p) => p[1])), box = [x, y, x + 2 / k, y + 3 / k];
  const run = (size) => { const p = structuredClone(plan), q = p.floors[0].rooms.find((z) => z.id === 'living'); q.printed = { ...q.printed, parts: [{ name: 'Dining', box, size }] }; return checkPlan(p).errors.join('\n'); };
  assert.doesNotMatch(run(['2 m', '3 m']), /Dining/); assert.match(run(['2 m', '4.2 m']), /Dining \(part of Living room\) side 2/);
});
