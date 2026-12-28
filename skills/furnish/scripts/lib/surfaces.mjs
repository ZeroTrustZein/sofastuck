// Which surfaces a home has and where each one sits in the light map.
// The builder fills the map and the page reads it, both through this file.
import { add, facePoint, inPolygon, OUTDOOR, stairOpen, dot, sub, dist } from './geometry.mjs';

export const DENSITY = { floor: 16, ceiling: 9, wall: 13, ground: 5 };
export const GROUND_MARGIN = 3.5;

/** Packs one rectangle per wall side, floor, ceiling and the ground into a single picture. */
export function lightLayout(house) {
  const charts = [], put = (c) => { c.w = Math.max(3, Math.ceil(c.lw * c.den) + 2); c.h = Math.max(3, Math.ceil(c.lh * c.den) + 2); charts.push(c); return c; };
  const b = house.bounds, floors = house.floors.map((f) => {
    const m = 0.4, area = { x0: b[0] - m, z0: b[1] - m, lw: b[2] - b[0] + 2 * m, lh: b[3] - b[1] + 2 * m };
    return {
      floor: put({ kind: 'floor', f: f.index, den: DENSITY.floor, ...area }),
      ceiling: put({ kind: 'ceiling', f: f.index, den: DENSITY.ceiling, ...area }),
      walls: f.walls.map((w) => [1, -1].map((side) => {
        const t0 = Math.min(0, side > 0 ? w.s.L0 : w.s.R0), t1 = Math.max(w.L, side > 0 ? w.s.L1 : w.s.R1);
        return put({ kind: 'wall', f: f.index, wall: w, side, den: DENSITY.wall, t0, lw: t1 - t0, lh: w.h });
      })),
    };
  });
  const g = GROUND_MARGIN, ground = put({ kind: 'ground', f: 0, den: DENSITY.ground, x0: b[0] - g, z0: b[1] - g, lw: b[2] - b[0] + 2 * g, lh: b[3] - b[1] + 2 * g });
  const order = [...charts].sort((p, q) => q.h - p.h || q.w - p.w), W = Math.max(512, ...charts.map((c) => c.w), Math.ceil(Math.sqrt(charts.reduce((s, c) => s + c.w * c.h, 0)) * 1.15));
  let x = 0, y = 0, row = 0;
  for (const c of order) { if (x + c.w > W) { x = 0; y += row; row = 0; } c.x = x; c.y = y; x += c.w; row = Math.max(row, c.h); }
  return { w: W, h: y + row, charts, floors, ground };
}
/** Light map position (0..1) of a spot on a chart, given its two lengths in metres. */
export const chartUV = (lay, c, a, b) => [(c.x + 1 + a * c.den) / lay.w, (c.y + 1 + b * c.den) / lay.h];
export const flatUV = (lay, c, p) => chartUV(lay, c, p[0] - c.x0, p[1] - c.z0);
export const wallUV = (lay, c, t, y) => chartUV(lay, c, t - c.t0, y);

/** The visible rectangles of one side of a wall, cut where the room behind it changes. */
export function sideQuads(floor, w, side) {
  const s0 = side > 0 ? w.s.L0 : w.s.R0, s1 = side > 0 ? w.s.L1 : w.s.R1, cuts = [s0, s1], raw = [];
  const roomAt = (t) => { const p = add(facePoint(w, side, t), w.n, side * 0.06); return floor.rooms.find((r) => inPolygon(p, r.polygon)) || null; };
  // find room changes to the centimetre
  const n = Math.max(2, Math.ceil((s1 - s0) / 0.08)); let prev = roomAt(s0 + 0.01);
  for (let i = 1; i <= n; i++) {
    const t = s0 + 0.01 + ((s1 - s0 - 0.02) * i) / n, r = roomAt(t);
    if (r !== prev) { let lo = t - (s1 - s0) / n, hi = t; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (roomAt(m) === prev) lo = m; else hi = m; } cuts.push((lo + hi) / 2); prev = r; }
  }
  for (const o of w.openings) cuts.push(Math.max(s0, o.t0), Math.min(s1, o.t1));
  cuts.sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1]; if (b - a < 1e-4) continue;
    const m = (a + b) / 2, room = roomAt(m), o = w.openings.find((q) => m > q.t0 && m < q.t1);
    if (!o) raw.push({ t0: a, t1: b, y0: 0, y1: w.h, room });
    else { if (o.y0 > 1e-3) raw.push({ t0: a, t1: b, y0: 0, y1: o.y0, room, of: o }); if (w.h - o.y1 > 1e-3) raw.push({ t0: a, t1: b, y0: o.y1, y1: w.h, room, of: o }); }
  }
  return raw;
}
/** Flat faces that close a wall at both ends, from one corner over the middle to the other. Most are
 *  hidden inside a joint; they show where a thick wall runs on as a thinner one. n points out of the wall. */
export function wallCaps(w) {
  const out = [];
  for (const [mid, l, r, k] of [[w.a, w.s.L0, w.s.R0, -1], [w.b, w.s.L1, w.s.R1, 1]]) {
    const A = facePoint(w, 1, l), B = facePoint(w, -1, r), both = add(w.a, w.d, (l + r) / 2), c = Math.abs(l - r) < 1e-6 ? null : dist(both, mid) < w.t ? both : mid;
    for (const [p, q] of c ? [[A, c], [c, B]] : [[A, B]]) { const e = sub(q, p), L = Math.hypot(...e); if (L < 1e-5) continue; let n = [-e[1] / L, e[0] / L]; if (dot(n, w.d) * k < 0) n = [-n[0], -n[1]]; out.push({ p, q, n, end: k }); }
  }
  return out;
}
/** Upright outline of a stair, as rectangles: [centre, half length, half width, direction]. */
export function stairRects(st) {
  const out = [];
  for (let i = 1; i < st.path.length; i++) {
    const q = st.path[i - 1], b = st.path[i], a = i > 1 ? q : add(q, sub(b, q), ((st.clear || 0) * st.length) / dist(q, b)), L = dist(a, b), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], e0 = i > 1 ? st.width / 2 : 0, e1 = i < st.path.length - 1 ? st.width / 2 : 0;
    out.push({ c: add(a, d, (L + e1 - e0) / 2), hw: (L + e0 + e1) / 2, hd: st.width / 2, u: d, v: [-d[1], d[0]] });
  }
  return out;
}
/** The steps of a stair as boxes: centre, size, height above the lower floor. */
export function stairSteps(st) {
  return st.treads;
}
/** Is there floor (or ceiling) at p on this storey? Stair openings are left out. */
export function hasFloor(house, f, p) {
  for (const g of house.floors) for (const st of g.fixed) if (st.type === 'stairs' && st.toIndex === f.index && stairOpen(st, p)) return false;
  return f.rooms.some((r) => inPolygon(p, r.polygon));
}
export function hasCeiling(house, f, p) {
  for (const st of f.fixed) if (st.type === 'stairs' && st.path && stairOpen(st, p)) return false;
  return f.rooms.some((r) => !OUTDOOR.has(r.type) && inPolygon(p, r.polygon));
}
