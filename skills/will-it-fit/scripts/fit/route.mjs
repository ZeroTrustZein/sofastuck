// Finds how to carry an item from outside to its place: the way whose tightest point is widest.
//
// First a search over a grid of positions, headings, tilts and sides, with extra exact lines through every
// door and up every straight stair. The grid is coarse, so the best way is then bent in small steps until its
// tightest point cannot be widened any more. Every point of the final way is checked again, a centimetre apart.
import { add, dist, inPolygon } from '../lib/geometry.mjs';
import { clearance, reach, onStair, restOnStair } from './moves.mjs';

const CAP = 0.06, LEVEL = 0.005, Q = Math.PI / 2;
const wrap = (a) => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; }, turn = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

/** Poses between two poses that differ by less than a step. */
export function between(world, a, b, t) {
  if (a.st !== undefined && a.st === b.st) return onStair(world.stairs[a.st], { ...a, s: a.s + (b.s - a.s) * t, ph: a.ph + (b.ph - a.ph) * t });
  const p = a.st === undefined ? a : b; // stepping onto or off a stair happens flat on the floor
  return { f: p.f, roll: a.roll, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, th: a.th + turn(a.th, b.th) * t, ph: a.ph + (b.ph - a.ph) * t };
}
/** Longest distance any point of the item moves between two poses. */
export function travel(size, a, b) { const l = Math.hypot(...size) / 2; return Math.hypot(b.x - a.x, b.y - a.y) + (Math.abs(turn(a.th, b.th)) + Math.abs(b.ph - a.ph)) * l; }
/** Turning the item onto its side on the spot: it needs the room of its diagonal. */
const rolling = (world, size, p, k, cap) => { const d = Math.hypot(size[1], size[2]); return clearance(world, [size[0], d, d], { ...p, roll: 0 }, k, cap); };
/** Has the time for this item run out? Once it has, no search goes on and no route is called checked. */
export const late = (world) => (world.late = world.late || (world.until !== undefined && Date.now() > world.until));
export const sameSpot = (a, b) => a.roll !== b.roll;

export function search(world, size, start, goal, { tilt = true, side = true, k = 0, stop = -9, xy: XY = tilt ? 0.13 : 0.07, turns: NT = tilt ? 36 : 72 } = {}) {
  const TURN = (2 * Math.PI) / NT, worst = -Math.min(0.2, 0.27 * (Math.min(...size) + 0.1)); // tighter than this it is not worth a closer look
  if (Math.abs(size[1] - size[2]) < 0.01) side = false; // both sides look the same
  const { house } = world, b = house.bounds, m = Math.max(1.6, size[0] / 2 + 0.9), x0 = b[0] - m, y0 = b[1] - m, NX = Math.ceil((b[2] + m - x0) / XY), NY = Math.ceil((b[3] + m - y0) / XY);
  const PH = tilt ? [0, 30, 60, 90].map((d) => (d * Math.PI) / 180) : [0], fine = tilt ? [0, 15, 30, 45, 60, 75, 90].map((d) => (d * Math.PI) / 180) : [0], NP = PH.length, NR = side ? 2 : 1, NF = world.floors.length, G = NF * NR * NP * NT * NY * NX;
  const extra = [], lanes = [], link = new Map();
  const id = (f, r, p, t, y, x) => ((((f * NR + r) * NP + p) * NT + t) * NY + y) * NX + x;
  const fold = (p, t) => (p === 0 || p === NP - 1 && NP > 1 ? t % (NT / 2) : t); // flat or on end, a box looks the same after half a turn
  const pose = (n) => { if (n >= G) return extra[n - G]; const x = n % NX; n = (n - x) / NX; const y = n % NY; n = (n - y) / NY; const t = n % NT; n = (n - t) / NT; const p = n % NP; n = (n - p) / NP; const r = n % NR; return { f: (n - r) / NR, roll: r, ph: PH[p], th: t * TURN, x: x0 + x * XY, y: y0 + y * XY }; };
  const join = (a, c) => { for (const [p, q] of [[a, c], [c, a]]) { let l = link.get(p); if (!l) link.set(p, (l = [])); l.push(q); } };
  const extraNode = (p) => { extra.push(p); return G + extra.length - 1; };
  const toGrid = (n) => { const p = pose(n), ip = PH.findIndex((v) => Math.abs(v - p.ph) < 1e-6); if (ip < 0) return; const f = p.f, t = Math.round(wrap(p.th) / TURN) % NT, fx = (p.x - x0) / XY, fy = (p.y - y0) / XY; for (const x of new Set([Math.floor(fx), Math.ceil(fx)])) for (const y of new Set([Math.floor(fy), Math.ceil(fy)])) if (x >= 0 && y >= 0 && x < NX && y < NY) join(n, id(f, p.roll, ip, fold(ip, t), y, x)); };
  // exact lines through the middle of every opening
  const L = Math.hypot(size[0], Math.max(size[1], size[2])) / 2 + 0.45;
  for (const f of house.floors) for (const w of f.walls) for (const o of w.openings) if (o.type !== 'window') {
    const nth = Math.atan2(w.n[1], w.n[0]);
    for (let r = 0; r < NR; r++) for (let q = 0; q < (tilt ? 4 : 2); q++) { let before = null; for (let s = -L; s <= L; s += 0.06) { const c = add(o.at, w.n, s), col = fine.map((ph) => extraNode({ f: f.index, roll: r, ph, th: wrap(nth + q * Q), x: c[0], y: c[1] })); col.forEach((n, i) => { if (i) join(col[i - 1], n); if (before) join(before[i], n); toGrid(n); }); before = col; } }
  }
  // straight stairs: along the flight, at every tilt
  world.stairs.forEach((st, i) => {
    if (!st.straight) return; const lower = world.floors[st.from].y, upper = world.floors[st.to].y;
    for (let r = 0; r < NR; r++) { let before = null; for (let s = -L; s <= st.length + L; s += 0.06) { const col = []; for (let d = 0; d <= 90; d += 5) { const p = onStair(st, { st: i, s, ph: (d * Math.PI) / 180, roll: r }), n = extraNode(p), z = restOnStair(st, size, p); p.f = z > (lower + upper) / 2 ? st.to : st.from; col.push(n); if (d) join(col[col.length - 2], n); if (before) join(before[col.length - 1], n); if (Math.abs(z - lower) < 1e-6 || Math.abs(z - upper) < 1e-6) { const g = extraNode({ f: p.f, roll: r, ph: p.ph, th: wrap(p.th), x: p.x, y: p.y }); join(n, g); toGrid(g); } } before = col; } }
  });
  const S = extraNode({ ...start, th: wrap(start.th) }), E = extraNode({ ...goal, th: wrap(goal.th) }); toGrid(S); toGrid(E);
  const N = G + extra.length, room = new Float32Array(N).fill(NaN), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  // open ground: only near the start is worth a search, the rest of the garden is not
  const hasRooms = world.floors.some((F) => F.rooms.length), garden = (p) => hasRooms && p.f === start.f && Math.hypot(p.x - start.x, p.y - start.y) > 1.2 && !world.inside(p);
  const free = (n) => { let c = room[n]; if (c !== c) { const p = pose(n); room[n] = c = n < G && garden(p) ? -9 : clearance(world, size, p, k, CAP); } return c; };
  const far = (p) => { if (p.f === goal.f && p.st === undefined) return Math.hypot(p.x - goal.x, p.y - goal.y); const st = world.stairs.find((q) => q.straight && q.from <= p.f && q.to > p.f) || world.stairs[p.st]; if (!st) return 0; const end = add(st.a, st.u, st.length); return (p.st !== undefined ? Math.max(0, st.length - p.s) : dist([p.x, p.y], st.a) + st.length) + dist(end, [goal.x, goal.y]); };
  // one heap for each level of tightness: roomier ways are always finished first
  const top = Math.round((CAP - worst) / LEVEL), heaps = Array.from({ length: top + 1 }, () => []); let cur = top, seen = 0, tick = 0;
  const push = (lv, f, g, n, p) => { const h = heaps[lv]; let i = h.length; h.push([f, g, n, p]); while (i) { const j = (i - 1) >> 1; if (h[j][0] <= h[i][0]) break; [h[i], h[j]] = [h[j], h[i]]; i = j; } };
  const pop = (h) => { const t = h[0], l = h.pop(); if (h.length) { h[0] = l; let i = 0; for (;;) { let j = 2 * i + 1; if (j >= h.length) break; if (j + 1 < h.length && h[j + 1][0] < h[j][0]) j++; if (h[i][0] <= h[j][0]) break; [h[i], h[j]] = [h[j], h[i]]; i = j; } } return t; };
  const level = (c) => Math.min(top, Math.floor((c - worst) / LEVEL)), first = level(free(S)); if (first < 0) return { tight: null, seen };
  push(first, 0, 0, S, S);
  while (cur >= 0 && cur * LEVEL + worst >= stop) {
    if (!heaps[cur].length) { cur--; continue; }
    if (!(++tick & 255) && late(world)) return { tight: null, seen, late: true };
    const [, g, n, p] = pop(heaps[cur]); if (done[n]) continue; done[n] = 1; from[n] = p; seen++; if (n === E) break;
    const P = pose(n), go = (q) => {
      if (q < 0 || done[q]) return; const c = free(q); if (c <= worst) return; const T = { ...pose(q) }; let c2 = Math.min(c, free(n)), cost;
      const flatT = T.ph < 1e-6 || T.ph > Q - 1e-6, flatP = P.ph < 1e-6 || P.ph > Q - 1e-6; let A = P; if (Math.abs(turn(P.th, T.th)) > Q + 1e-6) { if (flatT) T.th += Math.PI; else if (flatP) A = { ...P, th: P.th + Math.PI }; }
      if (T.roll !== P.roll) { c2 = Math.min(c2, Math.abs(P.ph - Q) < 1e-6 ? c2 : rolling(world, size, P, k, CAP)); cost = 0.8; } else { const d = travel(size, A, T); if (d > 0.03 && c2 < CAP) c2 = Math.min(c2, clearance(world, size, between(world, A, T, 0.5), k, CAP)); cost = Math.hypot(T.x - P.x, T.y - P.y) + Math.abs(turn(A.th, T.th)) * 0.25 + Math.abs(T.ph - P.ph) * 0.6 + 0.04 * Math.sin(T.ph) + (T.roll ? 0.02 : 0); }
      if (c2 <= worst) return; const lv = Math.min(cur, level(c2)); push(lv, g + cost + far(T), g + cost, q, n);
    };
    if (n < G) {
      // where it is tight, sliding and turning go together
      const x = n % NX, a = (n - x) / NX, y = a % NY, e = (a - y) / NY, t = e % NT, h = (e - t) / NT, ip = h % NP, i = (h - ip) / NP, r = i % NR, f = (i - r) / NR, flat = ip === 0 || (NP > 1 && ip === NP - 1);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && x + dx >= 0 && y + dy >= 0 && x + dx < NX && y + dy < NY) { go(id(f, r, ip, t, y + dy, x + dx)); if (room[n] < CAP) for (const d of [1, NT - 1]) go(id(f, r, ip, fold(ip, (t + d) % NT), y + dy, x + dx)); }
      for (const d of [1, NT - 1]) go(id(f, r, ip, fold(ip, (t + d) % NT), y, x));
      for (const d of [-1, 1]) if (ip + d >= 0 && ip + d < NP) { go(id(f, r, ip + d, fold(ip + d, t), y, x)); if (flat) go(id(f, r, ip + d, fold(ip + d, (t + NT / 2) % NT), y, x)); }
      if (NR > 1 && ip === 0) go(id(f, 1 - r, 0, t, y, x)); if (NR > 1 && NP > 1 && ip === NP - 1) go(id(f, 1 - r, ip, fold(ip, (t + NT / 4) % NT), y, x));
    }
    for (const q of link.get(n) || []) go(q);
  }
  if (from[E] < 0) return { tight: null, seen };
  const path = []; for (let n = E; ; n = from[n]) { path.push({ ...pose(n) }); if (n === S) break; } path.reverse();
  // a heading is only known up to half a turn when flat or on end: follow the item so that it never jumps
  for (let i = 1; i < path.length; i++) { const p = path[i], q = path[i - 1]; if (p.roll !== q.roll && Math.abs(p.ph - Q) < 1e-6) { /* on end, the side it lies on is only a name */ } let d = turn(q.th, p.th); if (p.roll === q.roll && Math.abs(d) > Q + 0.01) { p.half = true; } }
  return { path: unfold(path), tight: cur * LEVEL + worst, seen };
}

/** Makes headings continuous. Flat or on end, a box turned by half a turn is the same box; tilted it is not. */
function unfold(path) {
  // walk back from each tilted stretch, whose heading is certain, and give flat stretches the heading that needs no jump
  const sure = path.map((p) => p.ph > 1e-3 && p.ph < Q - 1e-3); const fix = (i, j) => { const d = turn(path[j].th, path[i].th); if (!sure[i] && path[i].roll === path[j].roll && Math.abs(d) > Q + 1e-3) path[i].th = wrap(path[i].th + Math.PI); };
  for (let i = path.length - 2; i >= 0; i--) if (!sure[i]) fix(i, i + 1); let s = sure.indexOf(true); if (s < 0) s = 0; for (let i = s + 1; i < path.length; i++) if (!sure[i]) fix(i, i - 1);
  // where a flat stretch joins two tilted ones the other way round, the item is simply lifted at its other end
  for (const p of path) delete p.half; return path;
}

/** Tightest point of a way, checked every centimetre of movement. */
export function measure(world, size, path, k = 0, cap = CAP, step = 0.01, blame = false) {
  let c = Infinity, at = 0; const each = blame ? [] : null;
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[i + 1]; let n = 1; if (b) n = sameMove(a, b) ? Math.max(1, Math.ceil(travel(size, a, b) / step)) : 1;
    for (let j = 0; j < n; j++) { const p = j ? between(world, a, b, j / n) : a, tell = blame ? {} : null, v = clearance(world, size, p, k, cap, tell); if (each) each.push({ pose: p, c: v, ...tell, i: i + j / n }); if (v < c) { c = v; at = i + j / n; } }
    if (b && a.roll !== b.roll && Math.abs(a.ph - Q) > 1e-3) { const v = rolling(world, size, a, k, cap); if (v < c) { c = v; at = i; } }
  }
  return { c: c - step / 4, at, each };
}
const sameMove = (a, b) => a.roll === b.roll;

/** A small seeded random source, so that the same question always gets the same answer. */
const dice = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Straightens the way and bends it away from whatever it nearly touches, until the tightest point stops getting wider. */
export function refine(world, size, path, k = 0, { rounds = 1400, enough = CAP, cap = CAP, seed = 7 } = {}) {
  const rnd = dice(seed), worth = (list) => measure(world, size, list, k, cap, 0.03).c; let P = path.map((p) => ({ ...p }));
  const cut = (tries, floorC) => { for (let n = 0; n < tries && P.length > 3; n++) { const i = Math.floor(rnd() * (P.length - 2)), j = Math.min(P.length - 1, i + 2 + Math.floor(rnd() * 24)); if (P.slice(i, j + 1).some((p) => p.roll !== P[i].roll || p.st !== P[i].st || p.f !== P[i].f)) continue; if (worth([P[i], P[j]]) >= Math.min(floorC, cap - 0.012)) P.splice(i + 1, j - i - 1); } };
  const split = (max) => { const out = []; P.forEach((p, i) => { out.push(p); const q = P[i + 1]; if (q && sameMove(p, q) && p.st === q.st) { const n = Math.ceil(travel(size, p, q) / max); for (let j = 1; j < n; j++) out.push(between(world, p, q, j / n)); } }); P = out; };
  let best = measure(world, size, P, k, cap).c; cut(500, best); split(0.12);
  let now = measure(world, size, P, k, cap), stuck = 0;
  for (let n = 0; n < rounds && now.c < enough - 0.004 && stuck < 260; n++) {
    if (!(n & 15) && late(world)) break;
    const w = 1 + Math.floor(rnd() * 9), mid = Math.round(now.at + (rnd() - 0.5) * 2 * Math.min(w, 4)), i0 = Math.max(1, mid - w), i1 = Math.min(P.length - 2, mid + w); if (i1 < i0) { stuck++; continue; }
    const big = rnd() < 0.3 ? 1 : 0.25, d = { x: (rnd() - 0.5) * 0.12 * big, y: (rnd() - 0.5) * 0.12 * big, th: (rnd() - 0.5) * 0.24 * big, ph: rnd() < 0.5 ? 0 : (rnd() - 0.5) * 0.24 * big, s: (rnd() - 0.5) * 0.12 * big };
    const old = P.slice(i0 - 1, i1 + 2), next = old.map((p, i) => {
      if (i === 0 || i === old.length - 1) return p; const j = i0 - 1 + i; if (P[j - 1].roll !== p.roll || P[j + 1].roll !== p.roll || P[j - 1].st !== p.st || P[j + 1].st !== p.st) return p; const f = Math.exp(-(((j - mid) / Math.max(1, w / 1.6)) ** 2)), ph = Math.max(0, Math.min(Q, p.ph + d.ph * f * (p.ph > 0 || w > 2 ? 1 : 0)));
      return p.st !== undefined ? onStair(world.stairs[p.st], { ...p, s: p.s + d.s * f, ph }) : { ...p, x: p.x + d.x * f, y: p.y + d.y * f, th: p.th + d.th * f, ph };
    });
    const a = measure(world, size, old, k, cap).c, c = measure(world, size, next, k, cap).c; if (c > a + 1e-5) { P.splice(i0 - 1, old.length, ...next); const m2 = measure(world, size, P, k, cap); stuck = m2.c > now.c + 1e-4 ? 0 : stuck + 1; now = m2; } else stuck++;
  }
  cut(700, now.c - 1e-4); split(0.12); const last = measure(world, size, P, k, cap); return { path: P, c: last.c };
}
