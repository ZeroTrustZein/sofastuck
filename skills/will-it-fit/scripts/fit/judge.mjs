// Two answers for one item: does it stand in the room, and can it be carried there. Each is yes, no or close.
import { add, sub, dot, inPolygon, polyDistance, facePoint, OUTDOOR } from '../lib/geometry.mjs';
import { stands, stays, takeOut, places } from '../lib/stand.mjs';
import { buildWorld, clearance, reach } from './moves.mjs';
import { sayItem } from '../lib/furnish.mjs';
import { search, refine, measure, between, travel, late } from './route.mjs';

const HANDS = 0.005; // on top of the plan's error, half a centimetre of air on every side
const Q = Math.PI / 2, cm = (m) => Math.round(m * 100);

/** The item as the search sees it: longest side first. `stand` turns a place in the room into a pose. */
export function shape({ width: w, depth: d, height: h, upright }) {
  if (upright) return w >= d ? { size: [w, d, h], axes: 'w', stand: (p) => ({ x: p.c[0], y: p.c[1], th: p.angle, ph: 0, roll: 0 }) } : { size: [d, w, h], axes: 'd', stand: (p) => ({ x: p.c[0], y: p.c[1], th: p.angle + Q, ph: 0, roll: 0 }) };
  if (h > w && h > d) return { size: [h, d, w], axes: 'h', stand: (p) => ({ x: p.c[0], y: p.c[1], th: p.angle, ph: Q, roll: 0 }) };
  return shape({ width: w, depth: d, height: h, upright: true });
}

export const openings = (house) => house.floors.flatMap((f) => f.walls.flatMap((w) => w.openings.filter((o) => o.type !== 'window').map((o) => ({ o, w, f }))));
const roomName = (house, f, id) => house.floors[f].rooms.find((r) => r.id === id)?.name;
/** Plain name of a door, for people. */
export function doorName(house, id, floor = 0) {
  const q = openings(house).find((x) => x.o.id === id && x.f.index === floor) || openings(house).find((x) => x.o.id === id); if (!q) return id; const [a, b] = q.o.sides.map((s) => s && roomName(house, q.f.index, s)), what = q.o.type === 'door' ? 'door' : 'opening';
  if (q.o.entrance) return 'the front door'; return a && b ? `the ${what} between ${a} and ${b}` : `the outside ${what} of ${a || b}`;
}

/** A clear spot outside an outer door, in line with it. */
function outside(world, size, { o, w, f }) {
  const inner = (s) => { const r = f.rooms.find((q) => q.id === o.sides[s > 0 ? 0 : 1]); return r && !OUTDOOR.has(r.type); }, out = inner(1) ? -1 : 1, n = [w.n[0] * out, w.n[1] * out]; let best = null;
  for (let d = size[0] / 2 + 0.35; d < size[0] / 2 + 3; d += 0.15) for (const [t, roll] of [[0, 0], [Q, 0], [0, 1]]) { const c = add(facePoint(w, out, o.tc), n, d), p = { f: f.index, x: c[0], y: c[1], th: Math.atan2(-n[1], -n[0]) + t, ph: 0, roll }, v = clearance(world, size, p, 0, 0.06); if (!best || v > best.v + 1e-4) best = { p, v }; if (v >= 0.06) return p; }
  return best.p;
}
/** The place itself, drawn back a little so that sliding it against the wall is not taken for a tight spot. */
function goalPose(world, sh, place, f) {
  let best = null; const base = { f, ...sh.stand(place) };
  for (const away of [0, 0.07, 0.14, 0.25]) for (const side of [0, 0.08, -0.08, 0.2, -0.2]) { const c = add(add(place.c, [-Math.sin(place.angle), Math.cos(place.angle)], away), [Math.cos(place.angle), Math.sin(place.angle)], side), p = { ...base, x: c[0], y: c[1] }, v = clearance(world, sh.size, p) - away * 0.01 - Math.abs(side) * 0.01; if (!best || v > best.v) best = { v, p }; }
  return best.p;
}

/** Best way to carry it in, and what it is worth with the plan's error for and against. */
export function carry(world, sh, start, goal, { upright = false } = {}) {
  const { size } = sh, tilts = upright ? [false] : [false, true], tried = []; let flat = null;
  const worth = (path, k) => measure(world, size, path, k, 0.06, 0.005).c, keep = (path, tilt) => { const q = { path, c: worth(path, 0), bad: worth(path, 1), tilt }; tried.push(q); return q; };
  // a safe way is made as roomy as it gets, so that the centimetres in the answer are honest
  const roomier = (q) => { const path = refine(world, size, q.path, 1, { cap: 0.14, enough: 0.14 }).path, n = { ...q, path, c: worth(path, 0), bad: worth(path, 1) }; return n.bad >= Math.min(q.bad, 0.05) ? n : q; };
  // the search already counts the plan's error against us, so a way it finds with room to spare is a safe yes
  // flat first, because that is how people like to carry; tilted only when flat is not safe
  for (const tilt of tilts) { if (!tilt && goal.ph) continue; const s = search(world, size, start, goal, { tilt, side: !upright, k: 1, stop: tilt || upright ? -9 : -0.08 }); const q = s.path && keep(refine(world, size, s.path, 1).path, tilt); if (!tilt) flat = q ? Math.max(q.c, worth(refine(world, size, q.path, -1).path, -1)) : -1; if (q && q.bad >= HANDS) break; if (late(world)) break; }
  // out of time: only a way that is already known to be safe may still count
  if (late(world) && !tried.some((q) => q.bad >= HANDS)) return { answer: 'close', path: null, late: true };
  if (!tried.length) for (const tilt of tilts) { if (!tilt && goal.ph) continue; const s = search(world, size, start, goal, { tilt, side: !upright, k: -1, stop: tilt || upright ? -9 : -0.03 }); if (s.path) { keep(refine(world, size, s.path, 0).path, tilt); break; } }
  const unsure = { answer: 'close', path: null, late: true };
  if (!tried.length) return late(world) ? unsure : { answer: 'no', path: null };
  const safest = () => tried.reduce((a, b) => (b.bad > a.bad + (b.tilt && !a.tilt ? 0.004 : 0) ? b : a)); let best = safest(); if (best.bad >= HANDS) return { answer: 'yes', ...roomier(best), flat };
  if (best.bad > -0.09) for (const q of [...tried]) keep(refine(world, size, q.path, 0).path, q.tilt);
  best = safest(); if (best.bad >= HANDS) return { answer: 'yes', ...roomier(best), flat };
  const wide = tried.reduce((a, b) => (b.c > a.c ? b : a)); let good = Math.max(wide.c, worth(refine(world, size, wide.path, -1).path, -1));
  if (good < 0 && good > -0.05) for (const tilt of tilts) { if (!tilt && goal.ph) continue; const s = search(world, size, start, goal, { tilt, side: !upright, k: -1, stop: tilt || upright ? -9 : -0.03 }); if (s.path) good = Math.max(good, worth(refine(world, size, s.path, -1).path, -1)); if (good >= 0) break; }
  if (late(world)) return unsure;
  return { answer: good >= -0.002 ? 'close' : 'no', ...(wide.c > best.c + 0.004 ? wide : best), good };
}

/** For a no: come freely as far as the spot that stops it, so that the page shows it stuck there and nowhere before. */
function upTo(world, size, start, path, upright) {
  const all = measure(world, size, path, 0, 0.06, 0.03, true).each; let i = 0; all.forEach((e, n) => { if (e.c < all[i].c) i = n; }); let j = i; while (j > 0 && all[j].c < 0.004) j--; if (!j) return path;
  for (const tilt of upright ? [false] : [false, true]) { if (!tilt && all[j].pose.ph > 1e-3) continue; const s = search(world, size, start, all[j].pose, { tilt, side: !upright }); if (!s.path) continue; const q = refine(world, size, s.path, 0).path; if (measure(world, size, q, 0).c >= -0.004) return [...q, ...all.slice(j + 1).map((e) => e.pose)]; }
  return path;
}

/** Is this the wall or the thing the item is being set down against? The last bit of the way ends there by intention, so it says nothing about the way. */
export function settingDown(e, place, size, f) {
  if (!place?.foot?.length || e.pose.f !== f || e.pose.st !== undefined || !['wall', 'item', 'railing', 'step', 'ceiling'].includes(e.by?.kind) || Math.hypot(e.pose.x - place.c[0], e.pose.y - place.c[1]) > size[0] / 2 + 0.35) return false;
  if (e.by.kind === 'ceiling') return false; const P = e.by.P, F = place.foot; return P.some((p) => inPolygon(p, F) || polyDistance(p, F) < 0.3) || F.some((p) => inPolygon(p, P) || polyDistance(p, P) < 0.3);
}
/** Does the item turn here, or squeeze past? */
const turning = (each, i) => { const p = each[i].pose; let a = 0; for (let k = i; k >= 0 && Math.hypot(each[k].pose.x - p.x, each[k].pose.y - p.y) < 0.5; k--) a = Math.max(a, Math.abs(Math.sin((each[k].pose.th - p.th) / 2))); for (let k = i; k < each.length && Math.hypot(each[k].pose.x - p.x, each[k].pose.y - p.y) < 0.5; k++) a = Math.max(a, Math.abs(Math.sin((each[k].pose.th - p.th) / 2))); return a > 0.12; };

/** Everything the item passes, with the air left at each: doors, stairs, and the tightest spot of all. */
export function report(world, size, path, place = null, sure = true) {
  const { house } = world, m = measure(world, size, path, 0, 0.3, 0.02, true), bad = measure(world, size, path, 1, 0.06, 0.02, true).each, passes = new Map();
  m.each.forEach((e, i) => { e.bad = bad[i] ? bad[i].c : e.c; });
  const all = [...openings(house).map((q) => ({ id: q.o.id, style: q.o.style, wall: q.w, floor: q.f.index, at: q.o.at, r: q.o.width / 2 + q.w.t, name: doorName(house, q.o.id, q.f.index), is: (o) => (o.kind === 'door' || o.kind === 'head') && o.id === q.o.id && o.floor === q.f.index })), ...world.stairs.filter((s) => s.straight).map((s, k) => ({ id: s.id, stair: k, name: `the stairs to ${house.floors[s.to].name}`, is: (o) => o.kind === 'stairs' || o.kind === 'edge' }))];
  m.each.forEach((e, i) => { for (const q of all) { if (q.stair !== undefined ? e.pose.st !== q.stair : e.pose.f !== q.floor || Math.hypot(e.pose.x - q.at[0], e.pose.y - q.at[1]) > q.r + Math.max(...size) / 2) continue; const tell = {}, c = clearance(world, size, e.pose, 0, 0.3, tell, q.is), b = clearance(world, size, e.pose, 1, 0.3, null, q.is), g = clearance(world, size, e.pose, -1, 0.3, null, q.is), p = passes.get(q) || { ...q, c: Infinity, bad: Infinity, good: Infinity, first: i, crossed: q.stair !== undefined }; if (q.at) { const d = sub([e.pose.x, e.pose.y], q.at), s = Math.sign(dot(d, q.wall.n)); if (Math.abs(dot(d, q.wall.d)) < q.r) { if (p.side && s && s !== p.side) p.crossed = true; if (s) p.side = s; } } if (c < p.c) { p.c = c; p.up = tell.up; p.by = tell.by; p.index = i; } p.bad = Math.min(p.bad, b); p.good = Math.min(p.good, g); passes.set(q, p); } });
  // the tightest spot has to be one a person can do something about: on the way, not where it is put down
  const least = (L) => L.reduce((t, i) => (t === null || m.each[i].c < m.each[t].c - 1e-6 ? i : t), null), any = m.each.map((_, i) => i), way = any.filter((i) => !settingDown(m.each[i], place, size, place?.f)); let tight = least(way) ?? 0;
  if (!sure && m.each[tight].bad >= HANDS) tight = least(any); // it is the place itself that decides
  m.each[tight].turns = turning(m.each, tight);
  return { each: m.each, tight, passes: [...passes.values()].filter((p) => p.crossed).sort((a, b) => a.index - b.index).map(({ is, r, wall, side, ...p }) => ({ ...p, pair: p.by?.pair === 2, style: p.style, state: p.bad >= HANDS ? 'yes' : p.good < -0.002 ? 'no' : 'close' })), tilted: Math.max(...path.map((p) => (p.st === undefined ? p.ph : 0))), rolled: path.some((p) => p.roll), stairs: path.some((p) => p.st !== undefined) };
}

const OUTSIDE = (world, e) => !world.inside(e.pose);
/** Free width across a spot, wall to wall, the way the item is squeezed there. */
function across(world, e) { const o = e.by; if (!o || !o.nx) return null; const F = world.floors[e.pose.f], p = [e.pose.x, e.pose.y]; let n = null, far = -Infinity; o.nx.forEach((x, i) => { const d = x * p[0] + o.ny[i] * p[1] - o.hi[i]; if (d > far) { far = d; n = [x, o.ny[i]]; } }); const ray = (s) => { for (let t = 0; t < 6; t += 0.01) { const q = add(p, n, s * t); if (F.prisms.some((r) => r.kind !== 'head' && r.kind !== 'step' && q[0] > r.box[0] && q[0] < r.box[2] && q[1] > r.box[1] && q[1] < r.box[3] && inPolygon(q, r.P))) return t; } return 6; }; return ray(1) + ray(-1); }

/** The tightest spot in words, with the one thing to measure. */
export function spot(world, size, e) {
  const { house } = world, by = e.by || {}, U = world.doubt, room = house.floors[e.pose.f]?.rooms.find((r) => inPolygon([e.pose.x, e.pose.y], r.polygon))?.name, up = !!e.up || by.kind === 'head' || by.kind === 'ceiling', spare = up ? e.c : 2 * e.c, err = e.c < 0.059 && e.bad !== undefined ? Math.max(0, e.c - e.bad) * (up ? 1 : 2) : up ? (by.mz || (by.kind === 'ceiling' ? world.floors[by.floor].mc : U.head)) : 2 * (by.mh ?? by.mw ?? U.stairs), more = up ? 0.01 : 0.02; let name, tape;
  if (by.kind === 'door' || by.kind === 'head') { name = doorName(house, by.id, by.floor); const width = !up; tape = { what: `${name}: the clear ${width ? (openings(house).some((q) => q.o.id === by.id && q.o.type === 'door') ? 'width between the frames, with the door wide open or lifted off' : 'width from wall to wall') : 'height from the floor to the top of the opening'}`, plan: width ? by.clear : by.head, need: (width ? by.clear : by.head) - spare + more, key: width ? { doors: { [by.id]: 'width' } } : { doors: { [by.id]: 'height' } } }; if (by.kind === 'head' && width) tape.need = by.head + 0.01; }
  else if (by.kind === 'ceiling') { const F = world.floors[by.floor], n = roomName(house, by.floor, house.floors[by.floor].rooms.find((r) => inPolygon([e.pose.x, e.pose.y], r.polygon))?.id) || house.floors[by.floor].name; name = `the ceiling of ${n}`; tape = { what: `the ceiling height of ${n}`, plan: F.ceiling, need: F.ceiling - spare + more, key: { ceilings: { [house.floors[by.floor].id]: true } } }; }
  else if (by.kind === 'stairs') { name = 'the stairs'; tape = { what: 'the clear width of the stairs, between wall and handrail', plan: by.clear, need: by.clear - spare + more, key: { stairs: { [by.id]: 'width' } } }; }
  else if (by.kind === 'edge') { name = 'the edge of the floor above the stairs'; tape = { what: 'the headroom from the steps straight up to the edge of the floor above', plan: null, need: null }; }
  else { const n = across(world, e), where = room || (OUTSIDE(world, e) ? 'front of the house' : 'the way in'); name = `${by.kind === 'item' ? `the ${sayItem(by.type)}` : by.kind === 'step' ? 'the lowest steps of the stairs' : by.kind === 'railing' ? 'the railing' : e.turns ? 'the corner' : 'the narrow part'} in ${where}`; tape = { what: `the free width in ${where} at the marked spot`, plan: n, need: n === null ? null : n - spare + more }; }
  return { name, spare, err, up, tape, kind: by.kind, id: by.id };
}

export const LIMIT = 60; // seconds for one item
const UNFINISHED = 'I could not finish checking this route in the time I allow. That is not a yes and not a no.';
export function judge(house, all, ask, { limit = LIMIT } = {}) {
  const room = house.floors.flatMap((f) => f.rooms).find((r) => r.id === ask.room), it = ask.item, out0 = takeOut(all, room, ask.replaces), items = out0.items, world = buildWorld(house, items, ask.measured), free = it.free ?? /table$/.test(it.kind || '');
  // 1. standing in the room
  const F0 = world.floors[room.floor], stand = stands(house, items, room, [it.width, it.depth, it.height], { ceiling: F0.ceiling, mc: F0.mc }), S = [it.width, it.depth, it.height];
  if (free && stand.places.length) { const L = places(house, room, items.filter(stays), S, { free, ceiling: F0.ceiling }); if (L.length) stand.places = L; }
  const P = stand.places, loose = items.filter((i) => i.loose && i.room === room.id && i.floor === room.floor); stand.loose = loose;
  stand.beside = loose.length ? places(house, room, items.filter((i) => i.fixed), S, { free, ceiling: F0.ceiling, many: 1 }) : []; if (stand.beside.length) P.splice(0, P.length, ...stand.beside, ...P.filter((p) => Math.hypot(p.c[0] - stand.beside[0].c[0], p.c[1] - stand.beside[0].c[1]) > 0.7).slice(0, 2));
  // a tall thing that was carried lying down has to be stood up under the ceiling
  // 2. carried in, as it is and then with parts taken off, and never longer than the limit
  world.until = Date.now() + limit * 1000;
  const doors = openings(house).filter((q) => q.f.index === 0 && q.o.sides.some((s) => !s || OUTDOOR.has(q.f.rooms.find((r) => r.id === s)?.type)) && q.o.sides.some((s) => s && !OUTDOOR.has(q.f.rooms.find((r) => r.id === s)?.type)));
  const main = doors.find((q) => (ask.from ? q.o.id === ask.from : q.o.entrance)) || doors[0], spots = P.length ? P : [{ c: room.spot, angle: 0, foot: [] }], forms = [{ name: null }, ...(it.variants || [])]; let best = null; const rank = { yes: 2, close: 1, no: 0 };
  const stairs = room.floor > 0 && !world.stairs.some((s) => s.to === room.floor && s.straight);
  if (stairs) best = { route: { answer: 'close', path: null }, form: forms[0], unknown: 'The stairs turn, and turning on a stair is not worked out here.' };
  else search: for (const form of forms) { const sh = shape({ ...it, ...form }); for (const door of ask.from ? [main] : [main, ...doors.filter((d) => d !== main)]) { if (door !== main && (rank[best.route.answer] || form !== forms[0])) continue; // another outside door is only worth a look when the front door is hopeless
      const start = outside(world, sh.size, door), route = carry(world, sh, start, goalPose(world, sh, spots[0], room.floor), { upright: it.upright }), q = { route, start, form, sh, door, place: spots[0] }; if (!best || rank[route.answer] > rank[best.route.answer] || (route.answer === best.route.answer && door === main && form === best.form && (route.c ?? -9) > (best.route.c ?? -9))) best = q; if (route.answer === 'yes' || route.late) break search; } }
  if (best.route.late) best.unknown = UNFINISHED;
  if (best.route.answer === 'no' && best.route.path) best.route.path = upTo(world, best.sh.size, best.start, best.route.path, it.upright);
  const out = { world, room, stand, free, ...best, first: main, items, gone: out0.gone };
  if (best.route.path) { out.report = report(world, best.sh.size, best.route.path, best.place && { ...best.place, f: room.floor }, best.route.answer === 'yes'); out.spot = spot(world, best.sh.size, out.report.each[out.report.tight]); }
  out.pairs = pairs(house, items, ask, out, limit);
  return out;
}

/** Double doors on the way: people usually open one leaf. Is that enough, or do both have to be open? */
function pairs(house, items, ask, j, limit) {
  const doors = (j.report?.passes || []).filter((p) => p.pair); if (!doors.length) return null; if (j.route.answer === 'no') return { doors, one: 'no' };
  const world = buildWorld(house, items, ask.measured, { one: true }), slim = Math.min(...doors.map((p) => { const q = openings(house).find((x) => x.o.id === p.id && x.f.index === p.floor), W = world.floors[p.floor].prisms.find((o) => o.kind === 'door' && o.id === q.o.id); p.leaf = W.clear; p.even = Math.abs(q.o.leaves[0] - q.o.leaves[1]) < 0.02; return W.clear + 2 * W.mh; }));
  if (slim < Math.min(...j.sh.size)) return { doors, one: 'no' };
  world.until = Date.now() + Math.min(limit, 40) * 1000; const r = carry(world, j.sh, outside(world, j.sh.size, j.door), goalPose(world, j.sh, j.place, j.room.floor), { upright: ask.item.upright }); return { doors, one: r.late ? 'unknown' : r.answer };
}
