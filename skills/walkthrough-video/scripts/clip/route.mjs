// Finds the way the camera walks: which rooms, along which line, looking where, and how fast.
import { Walker, Nav, BODY, OUTDOOR, facePoint, solids, inPolygon, dist, add, sub, dot } from '../lib/geometry.mjs';
import { clamp, blur, sample, turnTo } from './motion.mjs';

const GAP = 0.05, WORTH = { living: 5, 'living-kitchen': 5.5, dining: 4, kitchen: 4, bedroom: 3, child: 2.5, office: 2.8, room: 2 };
export const EYE = BODY.eye, AIR = 0.2;

const known = new WeakMap();
/** Everything the camera must not touch: walls, furniture, window glass and doors that stand open. */
export function surroundings(home) {
  if (known.has(home)) return known.get(home); const { house, items } = home, walker = new Walker(house, items), leaves = [];
  for (const f of house.floors) for (const w of f.walls) for (const o of w.openings) if (o.type === 'door' && o.swing && ['hinged', 'double'].includes(o.style) && !o.entrance) for (const start of o.style === 'double' ? [true, false] : [o.hingeAtStart]) {
    const L = o.style === 'double' ? (o.leaves ? o.leaves[start ? 0 : 1] : o.width / 2) : o.width, h = facePoint(w, o.swing, start ? o.t0 : o.t1), e = add(add(h, w.n, o.swing * L), w.d, (start ? 1 : -1) * L * 0.09), u = sub(e, h), l = Math.hypot(...u), d = [u[0] / l, u[1] / l]; leaves.push({ floor: f.index, c: add(h, u, 0.5), hw: l / 2, hd: 0.025, u: d, v: [-d[1], d[0]], y0: f.y, y1: f.y + (o.y1 || 2.1), id: o.id });
  }
  const put = (s) => { const rx = Math.abs(s.u[0]) * s.hw + Math.abs(s.v[0]) * s.hd + 0.4, rz = Math.abs(s.u[1]) * s.hw + Math.abs(s.v[1]) * s.hd + 0.4; for (let i = Math.floor(s.c[0] - rx); i <= Math.floor(s.c[0] + rx); i++) for (let j = Math.floor(s.c[1] - rz); j <= Math.floor(s.c[1] + rz); j++) { const k = i + ',' + j; if (!walker.map.has(k)) walker.map.set(k, []); walker.map.get(k).push(s); } };
  leaves.forEach(put); const all = [...solids(house, items), ...leaves], nav = new Nav(house, walker), flood = nav.flood.bind(nav), seen = new Map();
  nav.flood = (f, k) => { const id = f + ',' + k; if (!seen.has(id)) seen.set(id, flood(f, k)); return seen.get(id); }; // the same start is asked for many times
  const place = { house, items, walker, all, nav, ends: new Map() }; known.set(home, place); return place;
}
/** Air around a point at height y: how far the nearest solid is, sideways. Solids that end below or start above do not count. */
export function air(place, p, y) { let best = 9; for (const s of place.all) { if (y < s.y0 - 0.12 || y > s.y1 + 0.12) continue; const r = sub(p, s.c), a = Math.max(0, Math.abs(dot(r, s.u)) - s.hw), b = Math.max(0, Math.abs(dot(r, s.v)) - s.hd); best = Math.min(best, Math.hypot(a, b)); } return best; }
/** How far one can see from p at eye height. */
export function depth(place, floor, p, yaw, max = 9) {
  const f = place.house.floors[floor], y = f.y + 1.35, d = [-Math.sin(yaw), -Math.cos(yaw)]; let far = max;
  for (const s of place.all) { if (s.floor !== floor || y < s.y0 || y > s.y1) continue; const r = sub(p, s.c); let t0 = 0, t1 = far; for (const [ax, h] of [[s.u, s.hw], [s.v, s.hd]]) { const o = dot(r, ax), k = dot(d, ax); if (Math.abs(k) < 1e-9) { if (Math.abs(o) > h) t1 = -1; continue; } const a = (-h - o) / k, b = (h - o) / k; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } if (t1 >= t0 && t0 < far) far = t0; } return far;
}
/** The same, but it ends where the home ends: a view out of an open door is not a view of a room. */
export function indoors(place, floor, p, yaw, max = 6) { const far = depth(place, floor, p, yaw, max), d = [-Math.sin(yaw), -Math.cos(yaw)], rooms = place.house.floors[floor].rooms; for (let t = 0.6; t < far; t += 0.4) { const q = add(p, d, t); if (rooms.some((r) => OUTDOOR.has(r.type) && inPolygon(q, r.polygon))) return Math.min(far, t) * 0.7; } return far; }
/** How much there is to see from p: open space, and furniture in the picture that no wall hides. */
export function interest(place, floor, p, yaw) {
  const v = [-0.5, -0.25, 0, 0.25, 0.5].map((z) => indoors(place, floor, p, yaw + z)), d = [-Math.sin(yaw), -Math.cos(yaw)]; let seen = 0, close = 0;
  for (const i of place.items) { if (i.floor !== floor || !i.solid || i.w * i.d < 0.12) continue; const e = sub(i.c, p), l = Math.hypot(...e); if (i.h > 0.6 && l < (i.h > 0.95 ? 2.4 : 1.9) && dot(e, d) / l > 0.72) close += i.h > 0.95 ? 1 : 0.5; if (l < 1.1 || l > 6.5 || dot(e, d) / l < 0.86) continue; if (depth(place, floor, p, Math.atan2(-e[0], -e[1]), 9) > l - Math.max(i.w, i.d) / 2 - 0.15) seen += Math.min(1, 0.45 + i.w * i.d * 0.4); }
  return v.reduce((q, x) => q + x, 0) / 5 * 0.7 + v[2] * 0.4 + Math.min(4, seen) * 0.8 - Math.max(0, 1.6 - Math.min(...v)) * 1.1 - Math.min(2, close) * 2.5;
}
const cells = (place, floor, room, every = 1) => { const { nav } = place, out = [], g = nav.ok[floor]; for (let k = 0; k < g.length; k += every) if (g[k]) { const p = nav.cellPoint(k); if (inPolygon(p, room.clear)) out.push(p); } return out; };
export const findRoom = (house, id) => { for (const f of house.floors) for (const r of f.rooms) if (r.id === id) return { floor: f.index, room: r }; return null; };
/** The open middle of a room: far from its edges, near its centre. */
export function middle(place, floor, room) {
  let best = null; const y = place.house.floors[floor].y + 1; for (const p of cells(place, floor, room, 2)) { const s = Math.min(1.1, air(place, p, y - 0.6)) * 1.6 - dist(p, room.spot) * 0.6; if (!best || s > best.s) best = { s, p }; } return best?.p || null;
}
const heading = (a, b) => Math.atan2(a[0] - b[0], a[1] - b[1]);
/** The best place to end in a room, coming from `from`: a wide view with furniture in it, without turning far. */
function finish(place, floor, room, from, home) {
  const all = cells(place, floor, room, 1), pick = all.filter((_, i) => i % Math.max(1, Math.floor(all.length / 60)) === 0); let best = null;
  for (const p of pick) { const way = place.nav.path(from, floor, p, floor); if (!way) continue; const a = way[Math.max(0, way.length - 2)].p, came = dist(a, p) > 0.05 ? heading(a, p) : 0, L = way.slice(1).reduce((s, q, i) => s + dist(q.p, way[i].p), 0); if (air(place, p, place.house.floors[floor].y + 0.6) < 0.3) continue;
    for (let k = -4; k <= 4; k++) { const yaw = came + k * 0.26, s = interest(place, floor, p, yaw) - Math.abs(k) * 0.16 - L * 0.12; if (!best || s > best.s) best = { s, p, yaw }; } }
  return best;
}
const track = (place, a, b, floor) => { const w = place.nav.path(a, floor, b, floor); return w && w.every((q) => !q.stair) ? w.map((q) => q.p) : null; };
const length = (L) => L.slice(1).reduce((s, p, i) => s + dist(p, L[i]), 0);

/** Picks 2 to 4 rooms on the entrance floor: the ones people want to see, close together, without walking back through the same door. */
export function chooseRooms(home, place, most = 4) {
  const floor = home.start.floor, f = home.house.floors[floor], open = f.rooms.filter((r) => !OUTDOOR.has(r.type) && WORTH[r.type] && r.area > 6).map((r) => ({ r, p: middle(place, floor, r) })).filter((q) => q.p).sort((a, b) => WORTH[b.r.type] + b.r.area / 12 - WORTH[a.r.type] - a.r.area / 12).slice(0, 6), way = new Map();
  if (!open.length) { const r = f.rooms.filter((q) => !OUTDOOR.has(q.type)).sort((a, b) => b.area - a.area)[0]; return r ? [r.id] : []; }
  const between = (i, j) => { const k = i + ',' + j; if (!way.has(k)) way.set(k, track(place, open[i].p, open[j].p, floor)); return way.get(k); }; let best = { s: -Infinity, L: [0] };
  const go = (list, worth, long) => { if (list.length > 1 || open.length === 1) { const end = open[list[list.length - 1]].r, s = worth - long * 0.42 + WORTH[end.type] * 0.8 + Math.min(3, end.area / 11); /* the best room comes last */ if (s > best.s) best = { s, L: list }; } if (list.length >= most) return; const last = list[list.length - 1], before = list.length > 1 ? between(list[list.length - 2], last) : null;
    for (let i = 0; i < open.length; i++) { if (list.includes(i)) continue; const w = between(last, i); if (!w) continue; const L = length(w); if (long + L > 16) continue; let back = 0; if (before) { const n = before.length, u = sub(before[n - 1], before[n - 2]), v = sub(w[1], w[0]); if (dot(u, v) / (Math.hypot(...u) * Math.hypot(...v) || 1) < -0.55) back = 5; } go([...list, i], worth + WORTH[open[i].r.type] - back, long + L); } };
  open.forEach((q, i) => go([i], WORTH[q.r.type], 0)); return best.L.map((i) => open[i].r.id);
}

/** Pulls a line of straight pieces into one soft curve that keeps its distance from everything. */
export function soften(place, floor, corner, turns = 260) {
  const y = place.house.floors[floor].y; let P = []; for (let i = 1; i < corner.length; i++) { const n = Math.max(1, Math.round(dist(corner[i - 1], corner[i]) / GAP)); for (let k = 0; k < n; k++) P.push([corner[i - 1][0] + ((corner[i][0] - corner[i - 1][0]) * k) / n, corner[i - 1][1] + ((corner[i][1] - corner[i - 1][1]) * k) / n]); } P.push(corner[corner.length - 1]); if (P.length < 4) return P;
  const push = (p) => { for (const r of [0.34, 0.28, 0.22]) { const q = place.walker.free(p, y, r); if (q && dist(q, p) < 0.25) return q; } return null; };
  for (let k = 0; k < turns; k++) { const wide = k < turns * 0.7 ? 6 : 2; P = P.map((p, i) => { const r = Math.min(wide, i, P.length - 1 - i); if (r < 1) return p; const a = P[i - r], b = P[i + r], q = push([p[0] * 0.4 + (a[0] + b[0]) * 0.3, p[1] * 0.4 + (a[1] + b[1]) * 0.3]); return q || p; }); }
  // steady steps again
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + dist(P[i], P[i - 1])); const L = S[S.length - 1], n = Math.max(2, Math.round(L / GAP)), out = []; let j = 1; for (let i = 0; i <= n; i++) { const s = (L * i) / n; while (j < P.length - 1 && S[j] < s) j++; const k = clamp((s - S[j - 1]) / (S[j] - S[j - 1] || 1)); out.push([P[j - 1][0] + (P[j][0] - P[j - 1][0]) * k, P[j - 1][1] + (P[j][1] - P[j - 1][1]) * k]); }
  // the last small corners go too, as far as there is air
  const free = (p) => { const q = place.walker.free(p, y, AIR); return q && dist(q, p) < 1e-3; }; for (const s of [7, 5, 3.5, 2.5, 1.5]) { const Q = blur(out, s); if (Q.every((p, i) => free(p) || !free(out[i]))) return Q; } return out;
}
/** Where to look at each step: ahead, and into the open side of the room. */
export function gaze(place, floor, P, endYaw = null) {
  const n = P.length, ahead = Math.round(1.5 / GAP), out = []; let was = null;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[Math.min(n - 1, i + ahead)], c = dist(a, b) > 0.25 ? heading(a, b) : was ?? heading(P[Math.max(0, i - ahead)], a), to = was === null ? c : turnTo(c, was); let s = 0, w = 0;
    for (let k = -7; k <= 7; k++) { const z = k * 0.19, q = Math.exp(Math.min(5, indoors(place, floor, a, to + z, 5)) * 0.75) * Math.exp(-(z * z) / 0.8); s += z * q; w += q; } out.push(to + s / w); was = to;
  }
  if (endYaw !== null) { const m = Math.min(n - 1, Math.round(2.2 / GAP)), e = turnTo(endYaw, out[n - 1]); for (let i = 0; i <= m; i++) { const k = i / m, q = k * k * (3 - 2 * k), j = n - 1 - m + i; out[j] = out[j] * (1 - q) + e * q; } }
  return blur(out, 0.75 / GAP, true);
}
/** Begins with a look at the room the camera is in, up to a quarter turn aside, before it turns to the way on. */
function greet(place, floor, P, yaw) {
  const m = Math.min(P.length - 1, Math.round(2.4 / GAP)); if (m < 12) return yaw; let best = null; for (let k = -6; k <= 6; k++) { const s = interest(place, floor, P[0], yaw[0] + k * 0.22) + interest(place, floor, P[m >> 2], yaw[0] + k * 0.22) - Math.abs(k) * 0.3; if (!best || s > best.s) best = { s, k }; }
  return blur(yaw.map((v, i) => { const q = 1 - Math.min(1, i / m); return v + (yaw[0] + best.k * 0.22 - v) * q * q * (3 - 2 * q); }), 0.3 / GAP, true);
}
/** One walk on one floor, through the rooms in this order. Null when there is no way. `start` and `end` may be given. */
export function walkLeg(home, place, floor, ids, { from = null, speed = 2.5, turn = 1.9 } = {}) {
  const rooms = ids.map((id) => findRoom(home.house, id).room), stops = [from || middle(place, floor, rooms[0])]; if (!stops[0]) return null;
  for (const r of rooms.slice(1, -1)) { const p = middle(place, floor, r); if (!p) return null; stops.push(p); }
  const last = rooms[rooms.length - 1], key = `${last.id} ${stops[stops.length - 1]}`; if (!place.ends.has(key)) place.ends.set(key, finish(place, floor, last, stops[stops.length - 1], home)); const end = place.ends.get(key); if (!end) return null; stops.push(end.p);
  let line = [stops[0]]; for (let i = 1; i < stops.length; i++) { const w = track(place, stops[i - 1], stops[i], floor); if (!w) return null; line.push(...w.slice(1)); } line = line.filter((p, i) => !i || dist(p, line[i - 1]) > 0.02); if (line.length < 2) line = [line[0], add(line[0], [0.02, 0])];
  const P = soften(place, floor, line), yaw = greet(place, floor, P, gaze(place, floor, P, end.yaw)), n = P.length;
  // slower in turns, and a soft stop that never quite stands still
  let v = P.map((_, i) => { const d = Math.abs(yaw[Math.min(n - 1, i + 2)] - yaw[Math.max(0, i - 2)]) / (GAP * (Math.min(n - 1, i + 2) - Math.max(0, i - 2)) || 1); return Math.min(speed, turn / (d || 1e-6)); }); const low = v.map((_, i) => Math.min(...v.slice(Math.max(0, i - 6), i + 7))); v = blur(low, 5).map((q, i) => Math.max(0.35, Math.min(q, Math.sqrt(0.12 + 2 * 2.6 * (n - 1 - i) * GAP))));
  const T = [0]; for (let i = 1; i < n; i++) T.push(T[i - 1] + (2 * dist(P[i], P[i - 1])) / (v[i] + v[i - 1]));
  const index = (t) => { if (t >= T[n - 1]) return n - 1; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= t) a = m; else b = m; } return a + (t - T[a]) / (T[b] - T[a] || 1); };
  return { floor, P, yaw, T, v, ids, seconds: T[n - 1], at: (t) => { const i = index(clamp(t, 0, T[n - 1])); return { p: sample(P, i), yaw: sample(yaw, i) }; }, speed: v[0], first: yaw[0], along: n > 4 ? heading(P[0], P[4]) : yaw[0] };
}
export const roomAt = (house, floor, p) => house.floors[floor].rooms.find((r) => inPolygon(p, r.polygon)) || null;
