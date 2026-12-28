// Changes to single rooms: add, remove, swap or move a piece. Whether a piece stands in a room is decided by the
// shared rule in lib/stand.mjs, the same one will-it-fit uses. A change that breaks it is refused with the reason and
// the nearest thing that does fit. Room to use a piece, and the example furniture around it, only decide where it goes.
import { add, sub, dist, lerp, inPolygon, rectCorners, edgeWall, OUTDOOR } from '../lib/geometry.mjs';
import { hit } from '../lib/furnish.mjs';
import { checkWalk } from '../lib/check.mjs';
import { standing, stands, stays, takeOut } from '../lib/stand.mjs';
import { BUILT_IN } from '../lib/types.mjs';

const P = (say, type, w, d, h, least, more = {}) => ({ say, type, size: [w, d, h], least, front: 0.6, like: 'corner', ...more });
/** Real sizes in metres, and the smallest that is still sold and usable. `front` is the room needed to use it. */
export const PIECES = {
  sofa: P('sofa', 'sofa', 2.1, 0.92, 0.8, [1.5, 0.8], { front: 0.5, like: 'middle', instead: ['armchair'] }),
  armchair: P('armchair', 'armchair', 0.78, 0.8, 0.8, [0.65, 0.7], { front: 0.35 }),
  'coffee table': P('coffee table', 'coffee', 1.1, 0.6, 0.4, [0.6, 0.5], { front: 0, free: true }),
  'double bed': P('double bed', 'bed', 1.6, 2.1, 0.6, [1.4, 2], { front: 0.5, like: 'middle', head: true, side: 0.35, instead: ['single bed'] }),
  'single bed': P('single bed', 'bed', 0.95, 2.05, 0.6, [0.8, 1.9], { front: 0.3, head: true, more: { single: true } }),
  wardrobe: P('wardrobe', 'wardrobe', 1.5, 0.6, 2.2, [0.8, 0.5], { instead: ['chest of drawers'] }),
  'chest of drawers': P('chest of drawers', 'drawers', 0.9, 0.48, 0.85, [0.6, 0.4]),
  desk: P('desk', 'desk', 1.3, 0.62, 0.75, [0.9, 0.5], { front: 0.75, like: 'window' }),
  bookcase: P('bookcase', 'shelf', 1.2, 0.3, 2, [0.4, 0.24], { front: 0.45 }),
  sideboard: P('sideboard', 'sideboard', 1.6, 0.42, 0.8, [0.9, 0.35], { front: 0.5, like: 'middle' }),
  'TV unit': P('TV unit', 'tv', 1.5, 0.42, 1.2, [1.1, 0.35], { like: 'middle' }),
  'dining table for 6': P('dining table for 6', 'table', 1.9, 0.92, 0.75, [1.6, 0.85], { free: true, pad: 0.9, more: { seats: 6, round: false }, instead: ['dining table for 4', 'round table for 2'] }),
  'dining table for 4': P('dining table for 4', 'table', 1.4, 0.85, 0.75, [1.15, 0.75], { free: true, pad: 0.9, more: { seats: 4, round: false }, instead: ['round table for 2'] }),
  'round table for 2': P('round table for 2', 'table', 0.8, 0.8, 0.75, [0.6, 0.6], { free: true, pad: 0.9, more: { seats: 2, round: true } }),
  'bedside table': P('bedside table', 'nightstand', 0.44, 0.4, 0.55, [0.35, 0.3], { front: 0.2 }),
  'floor lamp': P('floor lamp', 'lamp', 0.4, 0.4, 1.65, [0.3, 0.3], { front: 0, glassOk: true }),
  plant: P('plant', 'plant', 0.45, 0.45, 1.2, [0.3, 0.3], { front: 0, like: 'window', glassOk: true }),
  rug: P('rug', 'rug', 2.4, 1.7, 0.01, [1, 0.7], { front: 0, free: true, soft: true }),
  bench: P('bench', 'bench', 1.1, 0.4, 0.5, [0.8, 0.3], { front: 0.4 }),
  cot: P('cot', 'cot', 1.24, 0.66, 0.9, [1.1, 0.6], { front: 0.6 }),
  'upright piano': P('upright piano', 'piano', 1.48, 0.62, 1.22, [1.4, 0.55], { front: 0.75, like: 'middle' }),
  'grand piano': P('grand piano', 'grandpiano', 1.5, 1.6, 1, [1.45, 1.5], { front: 0.8, free: true, instead: ['upright piano'] }),
  'exercise bike': P('exercise bike', 'bike', 1.1, 0.55, 1.3, [1, 0.5], { front: 0.4 }),
  'wood stove': P('wood stove', 'stove', 0.55, 0.45, 0.88, [0.45, 0.4], { front: 0.7, side: 0.25, glassOk: false }),
  'folding screen': P('folding screen', 'screen', 1.7, 0.38, 1.65, [1.2, 0.35], { front: 0.1 }),
  'record player': P('record player', 'records', 1.5, 0.42, 0.75, [1.1, 0.38], { front: 0.5, like: 'middle' }),
  'drinks trolley': P('drinks trolley', 'drinks', 0.75, 0.42, 0.95, [0.6, 0.35], { front: 0.3 }),
  globe: P('globe', 'globe', 0.5, 0.5, 1, [0.4, 0.4], { front: 0.1 }), pouf: P('pouf', 'pouf', 0.55, 0.55, 0.4, [0.4, 0.4], { front: 0, free: true }),
  'rocking chair': P('rocking chair', 'rocker', 0.68, 0.82, 1, [0.6, 0.75], { front: 0.35, like: 'window' }), baskets: P('baskets', 'baskets', 0.75, 0.42, 0.5, [0.6, 0.35], { front: 0 }),
  'blanket ladder': P('blanket ladder', 'blanketladder', 0.5, 0.25, 1.75, [0.4, 0.2], { front: 0.1 }), 'vase of grasses': P('vase of grasses', 'grasses', 0.4, 0.4, 1.35, [0.35, 0.35], { front: 0, glassOk: true }),
  'display ledge': P('display ledge', 'tokonoma', 1.1, 0.42, 0.85, [0.9, 0.38], { front: 0.3, like: 'middle' }),
};
const BY_TYPE = {}; for (const [k, p] of Object.entries(PIECES)) BY_TYPE[p.type] = BY_TYPE[p.type] || k;
export const pieceOf = (name) => (PIECES[name] ? name : BY_TYPE[name] || Object.keys(PIECES).find((k) => k.replace(/ /g, '') === String(name).toLowerCase().replace(/[ -]/g, '')) || null);
const HUNG = ['art', 'ledge', 'mirror', 'clock', 'sconce', 'coats'], STAY = ['toilet', 'basin', 'bath', 'shower', 'washer', 'counter', 'sink', 'hob', 'range', 'fridge', 'hood', 'fireplace', 'column'];
export const cm = (m) => `${Math.round(m * 100)} cm`, sizeText = (s) => `${Math.round(s[0] * 100)} x ${Math.round(s[1] * 100)} cm`;
const rect = (c, w, d, a) => ({ c, hw: w / 2, hd: d / 2, u: [Math.cos(a), Math.sin(a)], v: [-Math.sin(a), Math.cos(a)] }), corners = (r) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(r.c, r.u, i * r.hw), r.v, j * r.hd));
const say = (i) => (i.piece ? PIECES[i.piece].say : { block: 'cabinet', coffee: 'coffee table', nightstand: 'bedside table', tv: 'TV unit', shelf: 'bookcase', table: 'table', console: 'hall table', drawers: 'chest of drawers' }[i.type] || i.type);

/** The rules of one room. test(item) gives null when it may stand there, or [rule, words]. The first part is the shared
 *  rule; after it comes the other furniture, and with `front` or `easy` also the room needed to use the piece. */
export function rules(house, room, items) {
  const f = house.floors[room.floor], S = standing(house, room, items.filter(stays), { ceiling: f.ceiling - 0.02 }), near = (o) => o.sides.includes(room.id);
  const doors = S.doors.map((d) => ({ c: d.p })), wins = f.walls.flatMap((w) => w.openings.filter((o) => near(o) && o.type === 'window').map((o) => ({ o, r: { c: o.at } }))).concat(f.walls.filter((w) => w.kind === 'glass').map((w) => ({ r: { c: lerp(w.a, w.b, 0.5) } })));
  const others = (skip) => items.filter((i) => i.floor === f.index && i.id !== skip && (i.solid || i.fixed) && !i.rides && i.type !== 'rug' && !i.high);
  const wide = (i) => (i.type === 'table' ? 0.9 : 0), foot = (i, easy, front = 0) => { const pad = easy ? wide(i) : 0, side = easy ? i.sideRoom || 0 : 0; return { ...rect(i.c, i.w + pad + side * 2, i.d + pad, i.angle), ...(front ? { c: add(i.c, [-Math.sin(i.angle), Math.cos(i.angle)], front / 2), hd: (i.d + pad + front) / 2 } : {}) }; };
  const test = (i, front = 0, easy = true) => {
    const P = rectCorners(i.c, i.w, i.d, i.angle);
    if (i.type === 'rug') { const q = P.map((p) => lerp(p, i.c, 0.02)); return q.every((p) => inPolygon(p, room.clear)) ? null : ['room', 'it does not fit between the walls']; }
    const bad = S.at(P, i.h, { glassOk: i.glassOk }); if (bad) return bad[0] === 'taken' ? ['taken', `the ${say(bad[2])} stands there`] : bad;
    // a table needs its chairs, a bed its side
    const r = foot(i, easy), big = foot(i, easy, front), pad = easy && wide(i) ? corners(r) : null; if (pad && pad.some((p) => !inPolygon(lerp(p, i.c, 0.03), room.clear))) return ['room', 'there is no room for the chairs'];
    for (const o of others(i.id)) { if (hit(rect(o.c, o.w, o.d, o.angle), foot(i, false))) return ['taken', `the ${say(o)} stands there`]; if (easy && hit(foot(o, true), r)) return ['taken', `the ${say(o)} is too close to use it`]; if (front && hit(rect(o.c, o.w, o.d, o.angle), big)) return ['taken', `the ${say(o)} is too close to use it`]; }
    return null;
  };
  return { f, test, doors, wins, foot, standing: S };
}
const edgesOf = (f, room) => room.clear.map((a, i, L) => { const b = L[(i + 1) % L.length], l = dist(a, b), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { a, b, L: l, d, n: [-d[1], d[0]], angle: Math.atan2(d[1], d[0]), wall: l > 0.2 ? edgeWall(f, a, b, 0.12) : null }; }).filter((e) => e.L > 0.3 && e.wall && e.wall.kind !== 'railing');

/** Can every room still be reached, and is there still floor to stand on? */
function walkable(house, items, before) {
  const w = checkWalk(house, items); if (!w.reach) return 'nobody could get in at the front door'; for (const f of house.floors) for (const r of f.rooms) { const k = `${f.index}/${r.id}`; if (before[k] && !w.reach[k]) return `${r.name} could not be reached any more`; } return null;
}
const reachOf = (house, items) => checkWalk(house, items).reach || {};

/** Best place for a piece in a room, or why there is none: { item } or { why, words }. */
export function find(house, items, room, name, { size = null, where = null, id = null, at = null, turn = null, tag = {}, easy = true } = {}) {
  const p = PIECES[name], [w, d, h0] = size || p.size, R = rules(house, room, items), f = R.f, h = p.type === 'stove' ? f.ceiling - 0.03 : h0, tally = new Map(), good = [], like = where || p.like, before = reachOf(house, items);
  const make = (c, angle) => ({ id: id || `${room.id}-${name.replace(/ /g, '-')}`, type: p.type, piece: name, floor: f.index, room: room.id, c, w, d, h, angle, solid: !p.soft, tone: room.id.length % 4, sideRoom: p.side || 0, glassOk: p.glassOk, ...(p.type === 'stove' ? {} : {}), ...p.more, ...tag });
  const consider = (c, angle, s) => { const it = make(c, angle), bad = R.test(it, easy ? p.front : 0, easy); if (bad) { const k = bad[0] + '|' + bad[1]; tally.set(k, (tally.get(k) || 0) + 1); } else good.push({ it, s }); };
  const winPts = R.wins.map((q) => q.r.c), doorPts = R.doors.filter((q) => inPolygon(q.c, room.polygon)).map((q) => q.c), nearest = (L, c) => Math.min(6, ...L.map((q) => dist(q, c)));
  if (at) consider(at, turn ?? 0, 0);
  else if (p.free || where === 'free') { const xs = room.clear.map((q) => q[0]), zs = room.clear.map((q) => q[1]), main = edgesOf(f, room).reduce((a, b) => (b.L > a.L ? b : a), { L: 0, angle: 0 }).angle; for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.14) for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.14) if (inPolygon([x, z], room.clear)) for (const a of [0, 1, 2, 3].map((k) => main + (k * Math.PI) / 2)) consider([x, z], a, (like === 'window' ? -nearest(winPts, [x, z]) : like === 'corner' ? dist([x, z], room.spot) : -dist([x, z], room.spot)) * 0.4 + Math.min(1.2, nearest(doorPts, [x, z])) * 0.3); }
  else for (const e of edgesOf(f, room)) { if (e.L < w + 0.02) { tally.set('wall|', (tally.get('wall|') || 0) + 1); continue; } const n = Math.max(1, Math.round((e.L - w) / 0.08)); for (let i = 0; i <= n; i++) { const t = ((e.L - w) * i) / n + w / 2, c = add(add(e.a, e.d, t), e.n, d / 2 + 0.012), side = Math.min(t, e.L - t) - w / 2; consider(c, e.angle, (like === 'window' ? -nearest(winPts, c) : like === 'middle' ? -Math.abs(t - e.L / 2) * 0.6 + Math.min(4, e.L) * 0.1 : -side * 0.6) + Math.min(1.5, nearest(doorPts, c)) * 0.25); } }
  good.sort((a, b) => b.s - a.s); let shut = null;
  for (const g of good.slice(0, 200).filter((_, i) => i < 6 || i % 12 === 0)) { if (p.soft) return { item: g.it }; const why = walkable(house, [...items.filter((i) => i.id !== g.it.id), g.it], before); if (!why) return { item: g.it }; shut = shut || why; }
  if (shut) return { why: 'walk', words: shut };
  // the reason people understand best: what stood in the way most often, walls last
  const L = [...tally].map(([k, n]) => [...k.split('|'), n]).sort((a, b) => b[2] - a[2]), top = L.find((q) => !['room', 'wall'].includes(q[0])), longest = Math.max(0, ...edgesOf(f, room).map((e) => e.L));
  if (!p.free && longest < w) return { why: 'wall', words: `the longest wall is ${cm(longest)} and it is ${cm(w)} wide` };
  const all = [...new Set(L.filter((q) => !['room', 'wall'].includes(q[0])).slice(0, 3).map((q) => q[1]))]; return top ? { why: top[0], words: all.length > 1 ? `every place breaks a rule: ${all.join('; ')}` : all[0] } : { why: 'room', words: `there is no free spot of ${sizeText([w, d])} between the walls` };
}
const anyway = (house, items, room, name, o) => { const q = find(house, items, room, name, o); return q.item ? q : find(house, items, room, name, { ...o, easy: false }); };
/** The nearest thing that does fit: smaller, then another piece, then another room. */
export function nearest(house, items, room, name, size) {
  const p = PIECES[name], [W, D, H] = size || p.size, out = [];
  for (let k = 1; k <= 8; k++) { const w = Math.max(p.least[0], W - k * 0.1), d = Math.max(p.least[1], D - k * 0.05); const q = anyway(house, items, room, name, { size: [w, d, H] }); if (q.item) { out.push(`a ${p.say} of ${sizeText([w, d])} does fit in ${room.name}`); break; } if (w === p.least[0] && d === p.least[1]) break; }
  if (!out.length) for (const o of p.instead || []) if (anyway(house, items, room, o).item) { out.push(`${/^[aeiou]/.test(PIECES[o].say) ? 'an' : 'a'} ${PIECES[o].say} of ${sizeText(PIECES[o].size)} does fit in ${room.name}`); break; }
  for (const r of house.floors.flatMap((f) => f.rooms).filter((r) => r.id !== room.id && !OUTDOOR.has(r.type) && !['bath', 'wc', 'closet', 'storage', 'kitchen', 'hall'].includes(r.type)).sort((a, b) => (b.type === room.type) - (a.type === room.type) || b.area - a.area)) if (anyway(house, items, r, name, { size: [W, D, H] }).item) { out.push(`${out.length ? 'this one' : `a ${p.say} of ${sizeText([W, D])}`} does fit in ${r.name}`); break; }
  return out;
}
/** Things on the wall behind a new tall piece come down, and what belongs to a removed piece goes with it. */
const clearBehind = (items, it) => items.filter((i) => !(HUNG.includes(i.type) && i.floor === it.floor && (i.y0 ?? 1.2) < it.h && hit(rect(i.c, i.w, 0.2, i.angle), rect(it.c, it.w + 0.06, it.d + 0.06, it.angle), 0)));
function without(items, it) {
  return items.filter((i) => i.id !== it.id && !(it.type === 'bed' && i.room === it.room && i.floor === it.floor && (i.type === 'nightstand' || i.type === 'rug')) && !(it.type === 'table' && i.type === 'rug' && i.room === it.room && dist(i.c, it.c) < 0.3)).map((i) => (it.type === 'table' && i.type === 'pendant' && i.over && i.room === it.room && dist(i.c, it.c) < 0.1 ? { ...i, over: false } : i));
}
const settle = (items, q) => [...clearBehind(items, q), q];

/** Finds room for a wished piece. The shared rule says whether it stands in the room; when it does, only the main
 *  furniture of the room (bed, wardrobe, dining table) may still refuse it. Other example or loose furniture makes way, and that is told. */
function makeRoom(house, rest, room, name, { size, where, id, old, asked }) {
  const p = PIECES[name], v = p.soft || p.glassOk ? null : stands(house, rest, room, size), only = { size, where, id }, fixed = rest.filter((i) => stays(i) || i.floor !== room.floor || i.room !== room.id);
  if (v && !v.places.length) { const q = find(house, fixed, room, name, { ...only, easy: false }); return { v, words: v.answer === 'close' ? `it is too close to call: ${cm(Math.max(0.01, -v.spare))} too big, and the plan can be off by ${cm(v.err)}` : q.words || 'it does not fit between the walls' }; }
  const back = old && !p.free ? [true, false].map((easy) => find(house, rest, room, name, { ...only, at: add(old.c, [-Math.sin(old.angle), Math.cos(old.angle)], (size[1] - old.d) / 2), turn: old.angle, easy })).find((q) => q.item) : null; if (back) return { v, ...back };
  const first = find(house, rest, room, name, only); if (first.item) return { v, ...first };
  const main = (i) => i.type === 'bed' || (i.type === 'wardrobe' && ['bedroom', 'child'].includes(room.type)) || (i.type === 'table' && room.type === 'dining'), here = rest.filter((i) => !fixed.includes(i) && i.solid && !i.high && !STAY.includes(i.type) && !asked.has(i.id) && !main(i)), bare = rest.filter((i) => !here.includes(i));
  // the comfortable places of the shared rule come before a tight one
  const shared = () => { if (where) return {}; for (const P of v?.places.filter((q) => q.easy) || []) { const q = find(house, bare, room, name, { ...only, at: P.c, turn: P.angle, easy: false }); if (q.item && !rules(house, room, bare).test(q.item, Math.min(p.front || 0, 0.5), true)) return q; } return {}; };
  for (const [set, easy, look] of [[bare, true], [bare, true, shared], [rest, false], [bare, false]]) {
    const q = look ? look() : find(house, set, room, name, { ...only, easy }); if (!q.item) continue; let items = set; const gone = [];
    if (set === bare) for (const i of here) { const t = rules(house, room, [...items, q.item]).test(i.rides ? { ...i, id: i.id } : i, 0, false); if (!t && !rules(house, room, [...items, i]).test(q.item, easy && !look ? p.front : 0, easy && !look) && !walkable(house, [...items, i, q.item], reachOf(house, items))) items = [...items, i]; else if (!i.rides) gone.push(i); }
    return { v, item: q.item, rest: items, gone, tight: !easy };
  }
  if (v) { const P = v.places[0], it = { ...find(house, [], room, name, { ...only, at: P.c, turn: P.angle, easy: false }).item }; if (it.c && !rules(house, room, bare).test(it, 0, false)) return { v, item: it, rest: bare, gone: here, tight: true }; }
  const block = rest.filter((i) => !fixed.includes(i) && i.solid && !here.includes(i) && !i.high).map(say); return { v, words: v && block.length ? `it stands in the room by itself, but leaves no good place beside the ${[...new Set(block)].join(' and the ')}` : first.words };
}
/** Applies the wishes in order. Refused ones change nothing. */
export function applyEdits(house, start, edits) {
  let items = start; const log = [], asked = new Set();
  for (const [n, e] of edits.entries()) {
    const room = house.floors.flatMap((f) => f.rooms.map((r) => ({ ...r, floor: f.index }))).find((r) => r.id === e.room), no = (words, near = []) => log.push({ edit: e, done: false, words, near }), ok = (words) => log.push({ edit: e, done: true, words });
    const mine = items.filter((i) => i.floor === room.floor && i.room === room.id), one = (key) => mine.find((i) => i.id === key) || mine.find((i) => i.type === key || i.piece === key || say(i) === key) || (pieceOf(key) && mine.find((i) => i.type === PIECES[pieceOf(key)].type));
    let old = null; if (e.do !== 'add') { old = one(e.item); if (!old) { no(`there is no ${e.item} in ${room.name}. There is: ${[...new Set(mine.filter((i) => i.solid).map(say))].join(', ') || 'nothing to move'}`); continue; } if (stays(old) || STAY.includes(old.type)) { no(`the ${say(old)} ${old.fixed ? `is drawn on the plan, so it stays${BUILT_IN.includes(old.type) ? '' : `. If it is not built in, mark it "loose": true in plan.json, or name it in "replaces"`}` : 'is part of the bathroom or kitchen fittings, so it stays'}`); continue; } }
    if (e.do === 'remove') { items = without(items, old); ok(`${say(old)} taken out of ${room.name}`); continue; }
    if (e.do === 'move') {
      const name = old.piece || pieceOf(old.type); let q; const rest = items.filter((i) => i.id !== old.id), size = [old.w, old.d, old.h], tag = { ...old, c: undefined, angle: undefined }; delete tag.c; delete tag.angle;
      if (e.by) { const c = add(old.c, [(e.by.right || 0) - (e.by.left || 0), (e.by.down || 0) - (e.by.up || 0)]), it = { ...old, c }, R = rules(house, room, rest), bad = R.test(it, 0) || ((w) => w && ['walk', w])(walkable(house, [...rest, it], reachOf(house, items))); q = bad ? { words: bad[1] } : { item: it }; }
      else if (!name) { no(`I have no rule for placing a ${say(old)}`); continue; } else q = find(house, rest, room, name, { size, where: e.to, id: old.id, tag });
      if (q.item) { items = settle(rest, q.item); ok(`${say(old)} moved in ${room.name}${e.to ? `, ${{ window: 'by the window', corner: 'into a corner', middle: 'to the middle of a wall', free: 'away from the walls' }[e.to]}` : ''}`); } else { let near = []; if (e.by) { for (let k = 0.9; k > 0.05 && !near.length; k -= 0.1) { const c = add(old.c, [((e.by.right || 0) - (e.by.left || 0)) * k, ((e.by.down || 0) - (e.by.up || 0)) * k]), it = { ...old, c }; if (!rules(house, room, rest).test(it, 0) && !walkable(house, [...rest, it], reachOf(house, items))) near = [`it can go ${cm(dist(c, old.c))} that way`]; } } else near = ['it can stay where it is']; no(q.words, near); }
      continue;
    }
    const name = pieceOf(e.piece), size = PIECES[name].size.map((v, i) => e.size?.[i] ?? v), out = takeOut(items, room, e.replaces); if (out.missing.length) { no(`there is no ${out.missing.join(', ')} in ${room.name} to replace. There is: ${[...new Set(mine.filter((i) => i.solid && !BUILT_IN.includes(i.type)).map(say))].join(', ') || 'nothing that can go'}`); continue; }
    const swapped = old || out.gone[0] || null, rest = [old, ...out.gone].filter(Boolean).reduce((L, i) => without(L, i), items), id = `${room.id}-new${n}`, q = makeRoom(house, rest, room, name, { size, where: e.where, id, old: swapped, asked }), it = `${PIECES[name].say} of ${sizeText(size)}`;
    if (!q.item) { no(`a ${it} does not fit in ${room.name}: ${q.words}`, nearest(house, rest, room, name, size)); log.at(-1).stands = q.v?.answer; continue; }
    items = settle(q.rest || rest, q.item); asked.add(id); const more = [q.gone?.length ? `${[...new Set(q.gone.map(say))].join(', ')} taken out to make room` : '', q.tight || q.v?.places.every((p) => !p.easy) ? 'it stands there, but with little room to use it' : '', q.v?.answer === 'close' ? `too close to be sure: ${cm(Math.max(0, Math.min(q.v.spare, q.v.tall)))} to spare, and the plan can be off by ${cm(q.v.err)}` : ''].filter(Boolean);
    const from = [...new Set(out.gone.map(say))].join(', '); ok(`${old ? `${say(old)} in ${room.name} swapped for a ${it}` : `${it} added to ${room.name}${from ? ` in place of the ${from}` : ''}`}${more.length ? `; ${more.join('; ')}` : ''}`); log.at(-1).stands = q.v?.answer;
  }
  return { items, log };
}
/** The signature pieces of a style, each only where the rules allow it. */
export function addExtras(house, items, extras = []) {
  let out = items; const used = new Set();
  extras.forEach((x, n) => { const name = pieceOf(x.piece); let k = 0; for (const t of x.rooms) for (const f of house.floors) for (const r of f.rooms) { if (r.type !== t || r.add === 'nothing' || k >= (x.most || 1) || used.has(r.id + name)) continue; const q = find(house, out, { ...r, floor: f.index }, name, { id: `${r.id}-extra${n}`, where: x.where, tag: { extra: true, tone: n } }); if (q.item) { out = settle(out, q.item); used.add(r.id + name); k++; } } });
  return out;
}
