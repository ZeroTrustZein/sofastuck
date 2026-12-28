// Does it stand here? The one rule for that question, used by every skill of the set, so that all of them
// give the same answer for the same item in the same room.
// It stands when it is inside the walls and below the ceiling, clear of doors, windows, stairs and of what stays
// in the room, and when every door of the room can still be reached. Room to use it and to walk past it in
// comfort is another matter: it is told as a note and never changes the answer.
import { add, sub, dot, dist, lerp, inPolygon, rectCorners, facePoint, polyDistance, segDistance } from './geometry.mjs';
import { BUILT_IN } from './types.mjs';

const WALK = 0.6; // the narrowest way we still call a way
const PASS = 0.4; // the narrowest a person can still squeeze through
const AHEAD = 0.5; // to sit down or open a door in front of it

/** How far the plan itself can be wrong, in metres. All of these are named in the answer. */
export function doubt(house) {
  const s = house.scale || {}, px = s.source === 'units' ? 0 : house.metresPerUnit;
  const rel = s.source === 'door-width' ? 0.05 : s.source === 'units' ? 0.003 : Math.max(0.005, s.spread || 0);
  const width = (w) => rel * w + 1.5 * (px || 0) + 0.01;
  return { rel, px, width, head: 0.05, ceiling: 0.1, stairs: 0.04, source: s.source };
}

const fan = (o, w, side) => { // the ground a door leaf sweeps
  const leaf = (startsHere, L) => { const h = facePoint(w, side, startsHere ? o.t0 : o.t1), e = startsHere ? w.d : [-w.d[0], -w.d[1]], n = [w.n[0] * side, w.n[1] * side], out = [h]; for (let a = 0; a <= 6; a++) { const t = (a / 6) * (Math.PI / 2); out.push(add(add(h, e, Math.cos(t) * L), n, Math.sin(t) * L)); } return out; };
  return o.style === 'double' ? [leaf(true, o.leaves[0]), leaf(false, o.leaves[1])] : [leaf(o.hingeAtStart !== false, o.width)];
};
/** How far two convex outlines are apart. Negative: they overlap by that much. */
const apart = (P, Q) => { let best = -Infinity; for (const [A, B] of [[P, Q], [Q, P]]) for (let i = 0; i < A.length; i++) { const e = sub(A[(i + 1) % A.length], A[i]), l = Math.hypot(...e); if (l < 1e-9) continue; for (const s of [1, -1]) { const n = [(e[1] / l) * s, (-e[0] / l) * s], a = Math.max(...A.map((p) => dot(p, n))), b = Math.min(...B.map((p) => dot(p, n))); if (b - a > best) best = b - a; } } return best; };

/** Where a room flows into the next one without a wall: the stretches of its outline that no wall stands on. */
export function openSides(f, room) {
  const P = room.polygon, out = [], n = 0.1;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], L = dist(a, b), m = Math.floor(L / n); if (L < 0.5) continue; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let v = [-u[1], u[0]]; if (!inPolygon(add(lerp(a, b, 0.5), v, 0.05), P)) v = [-v[0], -v[1]];
    let run = null; const close = () => { if (run && run.t1 - run.t0 >= 0.5) out.push({ a: add(a, u, run.t0), b: add(a, u, run.t1), u, v, L: run.t1 - run.t0, to: run.to }); run = null; };
    for (let k = 0; k <= m; k++) { const t = Math.min(L, (k + 0.5) * n), p = add(a, u, t), wall = f.walls.some((w) => segDistance(p, w.a, w.b).d <= w.t / 2 + 0.04), next = wall ? null : f.rooms.find((r) => r.id !== room.id && inPolygon(add(p, v, -0.12), r.polygon)); if (!next || (run && run.to !== next)) close(); if (next) { run = run || { t0: t - n / 2, to: next }; run.t1 = Math.min(L, t + n / 2); } }
    close();
  }
  return out;
}

/** What must stay free in a room, apart from walls: door swings, the step in front of every opening, windows, stairs. */
export function keepFree(house, room) {
  const f = house.floors[room.floor], out = [], doors = [], to = (o) => f.rooms.find((r) => r.id === o.sides.find((s) => s !== room.id))?.name || 'outside';
  for (const w of f.walls) for (const o of w.openings) {
    const side = o.sides[0] === room.id ? 1 : o.sides[1] === room.id ? -1 : 0; if (!side) continue; const front = (depth, more = 0) => [facePoint(w, side, o.t0 - more), facePoint(w, side, o.t1 + more), add(facePoint(w, side, o.t1 + more), w.n, side * depth), add(facePoint(w, side, o.t0 - more), w.n, side * depth)];
    if (o.type === 'window' && o.y0 >= 0.3) { out.push({ kind: 'window', poly: front(0.12), above: o.y0, why: `the window ${o.id}`, words: 'it would cover a window' }); continue; }
    if (o.type === 'window') { out.push({ kind: 'window', poly: front(0.35), above: 0, why: `the window ${o.id}`, words: 'it would cover a window' }); continue; }
    doors.push({ id: o.id, p: add(facePoint(w, side, o.tc), w.n, side * 0.35) }); out.push({ kind: 'door', poly: front(WALK), above: 0, why: `the way through ${o.id}`, words: `it would stand in the way to ${to(o)}` });
    if (o.type === 'door' && ['hinged', 'double'].includes(o.style) && (o.swing === side || !o.swing)) for (const poly of fan(o, w, side)) out.push({ kind: 'door', poly, above: 0, why: `the swing of ${o.id}`, words: `the door to ${to(o)} opens there` });
  }
  for (const w of f.walls) if (w.kind === 'glass') for (const side of [1, -1]) { const q = [facePoint(w, side, 0), facePoint(w, side, w.L)], m = add(lerp(q[0], q[1], 0.5), w.n, side * 0.1); if (inPolygon(m, room.polygon)) out.push({ kind: 'window', poly: [q[0], q[1], add(q[1], w.n, side * 0.12), add(q[0], w.n, side * 0.12)], above: 0, why: `the glass wall ${w.id}`, words: 'it would cover a window' }); }
  // no wall to the next room: a narrow gap is a way through like any other; of a wide one some part has to stay open
  for (const s of openSides(f, room)) {
    const mid = add(lerp(s.a, s.b, 0.5), s.v, 0.35), any = []; for (let t = 0.3; t <= s.L - 0.29; t += 0.2) any.push(add(add(s.a, s.u, t), s.v, 0.35)); doors.push({ id: null, p: mid, any: any.length ? any : [mid] });
    if (s.L < 1.2) out.push({ kind: 'door', poly: [s.a, s.b, add(s.b, s.v, WALK), add(s.a, s.v, WALK)], above: 0, why: `the way to ${s.to.name}`, words: `it would stand in the way to ${s.to.name}` });
  }
  // the stairs themselves, and the step before the first and after the last one
  for (const g of house.floors) for (const x of g.fixed) if (x.type === 'stairs' && x.path && (g === f || x.toIndex === f.index)) for (let i = 1; i < x.path.length; i++) {
    const a = x.path[i - 1], b = x.path[i], L = dist(a, b), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], first = i === 1 ? WALK : x.width / 2, last = i === x.path.length - 1 ? WALK : x.width / 2;
    out.push({ kind: 'stairs', poly: rectCorners(add(lerp(a, b, 0.5), d, (last - first) / 2), L + first + last, x.width + 0.06, Math.atan2(d[1], d[0])), above: 0, why: `the stairs ${x.id}`, words: 'it would stand in the way to the stairs' });
  }
  return { zones: out, doors };
}

/** Is this drawn thing the person's to move? Loose furniture is; what is built in is not. */
export const stays = (i) => !!i.fixed && !i.loose;
/** Takes the drawn furniture out that the person is replacing. `what` is a kind ("sofa"), an id, or "all furniture". */
export function takeOut(items, room, what) {
  const gone = [], missing = [], mine = items.filter((i) => i.room === room.id && i.floor === room.floor && i.solid && !i.high && !BUILT_IN.includes(i.type)), plain = (s) => ({ 'coffee table': 'coffee', 'coffee-table': 'coffee', closet: 'wardrobe', shelves: 'shelf', bookcase: 'shelf', 'dining table': 'table', 'tv unit': 'tv' }[String(s).toLowerCase()] || String(s).toLowerCase());
  for (const w of what ? [what].flat() : []) { const hit = w === 'all furniture' ? mine : mine.some((i) => i.id === w) ? mine.filter((i) => i.id === w) : mine.filter((i) => i.type === plain(w)); if (!hit.length) missing.push(w); gone.push(...hit.filter((i) => !gone.includes(i))); }
  return { items: items.filter((i) => !gone.includes(i)), gone, missing, there: [...new Set(mine.map((i) => i.type))] };
}

/** Widest way that still joins all given points of the room, in metres. A point may be a list: then any one of them will do. */
function walkway(room, blocks, targets) {
  const sets = targets.map((q) => (Array.isArray(q[0]) ? q : [q])), points = sets.flat();
  if (sets.length < 2) return 2 * WALK;
  const xs = room.clear.map((p) => p[0]), ys = room.clear.map((p) => p[1]), n = 0.06, x0 = Math.min(...xs) - n, y0 = Math.min(...ys) - n, W = Math.ceil((Math.max(...xs) - x0) / n) + 2, H = Math.ceil((Math.max(...ys) - y0) / n) + 2, D = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = [x0 + i * n, y0 + j * n]; if (!inPolygon(p, room.clear) || blocks.some((b) => inPolygon(p, b))) continue; let d = polyDistance(p, room.clear); if (points.some((q) => dist(p, q) < 0.6)) d = Math.max(d, 0.6); for (const b of blocks) d = Math.min(d, polyDistance(p, b)); D[j * W + i] = d; }
  const cell = (p, bd) => { let best = -1; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (D[j * W + i] > 0) { const d = dist(p, [x0 + i * n, y0 + j * n]) - Math.min(0.3, D[j * W + i]) * 0.5; if (d < bd) { bd = d; best = j * W + i; } } return best; }, ids = sets.map((s) => s.map((p) => cell(p, s.length > 1 ? 0.12 : 0.5)).filter((i) => i >= 0)); if (ids.some((s) => !s.length)) return 0;
  for (let r = 0.6; r >= 0.15; r -= 0.05) for (const from of ids[0]) { if (D[from] < r - 0.03) continue; const seen = new Uint8Array(W * H), q = [from]; seen[from] = 1; while (q.length) { const c = q.pop(); for (const e of [c + 1, c - 1, c + W, c - W]) if (!seen[e] && D[e] >= r - 0.03) { seen[e] = 1; q.push(e); } } if (ids.every((s) => s.some((i) => seen[i]))) return 2 * r; }
  return 0;
}

/** The rule itself, for one room. `things` are what stays in it. at(foot, height) gives null when it stands there, or [rule, words]. */
export function standing(house, room, things, { ceiling = house.floors[room.floor].ceiling } = {}) {
  const f = house.floors[room.floor], C = room.clear, { zones, doors } = keepFree(house, room), solid = things.filter((i) => i.floor === f.index && i.w && i.d && i.type !== 'stairs' && i.type !== 'rug' && !i.rides && !i.high && i.solid !== false && (i.y0 || 0) < 0.05 && i.h > 0.03).map((i) => ({ i, P: rectCorners(i.c, i.w, i.d, i.angle) }));
  const walls = f.walls.map((w) => [facePoint(w, 1, 0), facePoint(w, 1, w.L), facePoint(w, -1, w.L), facePoint(w, -1, 0)]), here = solid.filter(({ i, P }) => inPolygon(i.c, C) || P.some((p) => inPolygon(p, C))).map((q) => q.P);
  // a room that was already narrow is not held against the item
  const pts = doors.map((q) => q.any || q.p), before = walkway(room, here, pts);
  const at = (foot, h, { glassOk = false } = {}) => {
    if (h > ceiling) return ['ceiling', `it is ${Math.round(h * 100)} cm high and the ceiling is at ${Math.round(ceiling * 100)} cm`];
    if (foot.some((p) => !inPolygon(p, C) && polyDistance(p, C) > 0.012) || C.some((p) => inPolygon(p, foot) && polyDistance(p, foot) > 0.006) || walls.some((P) => apart(foot, P) < -0.006)) return ['room', 'it does not fit between the walls'];
    for (const z of zones) if (!(z.kind === 'window' && glassOk) && h > z.above + 0.02 && apart(foot, z.poly) < -0.001) return [z.kind, z.words, z];
    for (const { i, P } of solid) if (apart(foot, P) < -0.006) return ['taken', null, i];
    return null;
  };
  /** The way left between the doors with the item there, and whether that is enough to get through. */
  const passage = (foot) => { const w = walkway(room, [...here, foot], pts); return { way: w, open: w >= Math.min(PASS, before) - 0.01 }; };
  /** The comfort note: nothing here can turn a yes into a no. */
  const comfort = (foot, front) => walkway(room, [...here, foot], front ? [...pts, front] : pts);
  return { f, at, passage, comfort, before, here, doors, zones, solid };
}

/** Best places for an item of size [width, depth, height]. `grow` makes it that much bigger, to try the plan's error. */
export function places(house, room, things, size, { free = false, grow = 0, many = 3, ceiling, rule = standing(house, room, things, { ceiling }) } = {}) {
  const [w, d, h] = [size[0] + grow, size[1] + grow, size[2]], out = [], C = room.clear, step = Math.min(w, d) < 0.05 ? 0.2 : 0.1, drawn = rule.here;
  if (w <= 0 || d <= 0) return []; if (h > (ceiling ?? rule.f.ceiling)) return [];
  const tryAt = (c, ang, wall) => {
    const foot = rectCorners(c, w, d, ang); if (rule.at(foot, h)) return;
    const front = [-Math.sin(ang), Math.cos(ang)], side = [Math.cos(ang), Math.sin(ang)], ray = (p, u) => { let t = 0; while (t < 5) { const q = add(p, u, t + 0.05); if (!inPolygon(q, C) || drawn.some((b) => inPolygon(q, b))) break; t += 0.05; } return t; };
    const ahead = Math.min(...[-0.4, 0, 0.4].map((k) => ray(add(add(c, side, k * w), front, d / 2 + 0.01), front))), left = ray(add(c, side, -w / 2 - 0.01), [-side[0], -side[1]]), right = ray(add(c, side, w / 2 + 0.01), side);
    out.push({ c, angle: ang, foot, ahead, left, right, wall, front: add(c, front, d / 2 + 0.32), s: (ahead < AHEAD ? -5 : 0) + Math.min(ahead, 2.2) + (wall ? Math.min(wall.L, 5) * 0.12 : 0) - Math.abs(left - right) * 0.08 + Math.min(0.5, Math.min(left, right)) * 0.4 });
  };
  for (let i = 0; i < C.length; i++) { const a = C[i], b = C[(i + 1) % C.length], L = dist(a, b); if (L < 0.4 || L < w - 0.02) continue; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let n = [-u[1], u[0]]; if (!inPolygon(add(add(a, u, L / 2), n, 0.05), C)) n = [-n[0], -n[1]]; const ang = Math.atan2(-n[0], n[1]), stops = Math.max(1, Math.ceil((L - w) / step)); for (let k = 0; k <= stops; k++) tryAt(add(add(a, u, w / 2 + ((L - w) * k) / stops), n, d / 2 + 0.004), ang, { L }); }
  const loose = () => { const xs = C.map((p) => p[0]), ys = C.map((p) => p[1]), seen = new Set(), turns = C.map((p, i) => { const e = sub(C[(i + 1) % C.length], p); return Math.hypot(...e) > 1 ? ((Math.atan2(e[1], e[0]) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2) : null; }).filter((v) => v !== null && !seen.has(Math.round(v * 20)) && seen.add(Math.round(v * 20))); for (const t of turns) for (const q of [t, t + Math.PI / 2]) for (let y = Math.min(...ys); y < Math.max(...ys); y += 0.15) for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.15) if (inPolygon([x, y], C)) tryAt([x, y], q, null); };
  const pick = () => {
    out.sort((p, q) => q.s - p.s); const best = [], tight = []; let tries = 0;
    for (const p of out) {
      if ([...best, ...tight].some((q) => dist(p.c, q.c) < 0.7 && Math.abs(Math.sin(p.angle - q.angle)) < 0.5)) continue; if (++tries > 60) break;
      const way = rule.passage(p.foot); if (!way.open) continue; p.way = way.way; p.walk = rule.comfort(p.foot, p.front); p.easy = p.ahead >= AHEAD && p.walk >= Math.min(WALK, rule.before) - 0.01; (p.easy ? best : tight).push(p); if (best.length >= many || (many === 1 && tight.length)) break;
    }
    return [...best, ...tight].slice(0, many);
  };
  if (free) { loose(); for (const p of out) p.s = Math.min(p.ahead, p.left, p.right, 1.2) + (p.wall ? -1 : 0); }
  let got = pick(); if (!got.length && !free) { out.length = 0; loose(); got = pick(); } return got;
}
/** How much bigger the item could be, in metres (negative: how much too big it is). */
export function roomToSpare(house, room, things, size, opt) {
  const rule = standing(house, room, things, opt); let lo = Math.max(-0.6, 0.08 - Math.min(size[0], size[1])), hi = 0.8; const ok = (g) => places(house, room, things, size, { ...opt, rule, grow: g, many: 1 }).length > 0; if (ok(hi)) return hi; if (!ok(lo)) return lo;
  while (hi - lo > 0.01) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } return lo;
}

/** The answer to "does it stand in this room": yes, no or close, with the centimetres to spare and the best places.
 *  `items` is everything in the home. Only what stays counts: loose and made-up furniture can make way. */
export function stands(house, items, room, size, { ceiling = house.floors[room.floor].ceiling, mc = 0.1 } = {}) {
  const things = items.filter(stays), xs = room.clear.map((p) => p[0]), ys = room.clear.map((p) => p[1]), err = doubt(house).width(Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
  const P = places(house, room, things, size, { ceiling }), low = Math.min(size[2], ceiling - 0.001), spare = roomToSpare(house, room, things, [size[0], size[1], low], { ceiling }), tall = ceiling - size[2];
  return { places: P, spare, tall, err, answer: spare >= err && tall >= mc ? 'yes' : spare < -err || tall < -mc ? 'no' : 'close' };
}
