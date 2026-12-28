// Draws plan.json back over the original picture so mistakes can be seen.
import { wallOutline, facePoint, add, lerp, dist } from './geometry.mjs';
import { mapper, traceFloor, missingWalls } from './trace.mjs';

const C = { outer: [214, 30, 30], inner: [240, 120, 0], glass: [0, 150, 200], railing: [130, 130, 130], door: [0, 140, 40], window: [20, 60, 230], passage: [150, 0, 190], fixed: [0, 120, 130], miss: [255, 0, 200] };
const TINT = [[255, 190, 80], [90, 190, 255], [140, 220, 110], [255, 140, 160], [190, 160, 255], [100, 220, 200], [230, 220, 90]];

export function overlay(pic, house, plan, index, { crop, size = 1500, labels = true } = {}) {
  const floor = house.floors[index], m = mapper(house, plan, floor), P = floor.walls.flatMap((w) => [m.toPx(w.a), m.toPx(w.b)]);
  const pad = 0.7 / m.s;
  const box = crop || [Math.min(...P.map((p) => p[0])) - pad, Math.min(...P.map((p) => p[1])) - pad, Math.max(...P.map((p) => p[0])) + pad, Math.max(...P.map((p) => p[1])) + pad];
  const x0 = Math.max(0, Math.floor(box[0])), y0 = Math.max(0, Math.floor(box[1])), cut = pic.crop(...box), k = Math.min(4, size / Math.max(cut.w, cut.h));
  const o = cut.resize(cut.w * k, cut.h * k).fade(0.35);
  const to = (p) => { const q = m.toPx(p); return [(q[0] - x0) * k, (q[1] - y0) * k]; }, S = k / m.s, lw = 2;
  floor.rooms.forEach((r, i) => o.fill(r.clear.map(to), TINT[i % TINT.length], 0.28));
  for (const x of floor.fixed) {
    if (x.path) { const n = 14; for (let i = 0; i < x.path.length - 1; i++) { const a = x.path[i], b = x.path[i + 1], L = dist(a, b), nn = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; o.line(to(a), to(b), C.fixed, 2); for (let j = 0; j <= n; j++) { const c = lerp(a, b, j / n); o.line(to(add(c, nn, x.width / 2)), to(add(c, nn, -x.width / 2)), C.fixed, 1); } } const e = to(x.path[x.path.length - 1]); o.text(e[0], e[1], 'TOP', C.fixed, 2); }
    else { const u = [Math.cos(x.angle), Math.sin(x.angle)], v = [-u[1], u[0]], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => to(add(add(x.c, u, (i * x.w) / 2), v, (j * x.d) / 2))); o.poly(q, C.fixed, 2); if (labels) { const c = to(x.c); o.text(c[0], c[1], x.type, C.fixed, 1, [255, 255, 255], true); } }
  }
  for (const w of floor.walls) { const q = wallOutline(w).map(to); o.fill(q, C[w.kind], 0.22); o.poly(q, C[w.kind], lw); }
  for (const w of floor.walls) for (const p of w.openings) {
    const q = [facePoint(w, 1, p.t0), facePoint(w, 1, p.t1), facePoint(w, -1, p.t1), facePoint(w, -1, p.t0)].map(to), c = C[p.type];
    o.fill(q, [255, 255, 255], 0.75); o.poly(q, c, lw);
    if (p.type === 'door' && p.style === 'hinged' && p.swing) {
      const h = facePoint(w, p.swing, p.hingeAtStart ? p.t0 : p.t1), H = to(h), r = p.width * S, base = Math.atan2(w.d[1], w.d[0]) + (p.hingeAtStart ? 0 : Math.PI), n = Math.atan2(w.n[1] * p.swing, w.n[0] * p.swing);
      let d = n - base; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      o.arc(H, r, base, base + d, c, 2); o.line(H, [H[0] + Math.cos(n) * r, H[1] + Math.sin(n) * r], c, 3);
    }
    if (p.type === 'door' && p.style === 'double' && p.swing) for (const s of [1, -1]) {
      const H = to(facePoint(w, p.swing, s > 0 ? p.t0 : p.t1)), r = p.leaves[s > 0 ? 0 : 1] * S, base = Math.atan2(w.d[1] * s, w.d[0] * s), n = Math.atan2(w.n[1] * p.swing, w.n[0] * p.swing); let d = n - base; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      o.arc(H, r, base, base + d, c, 2); o.line(H, [H[0] + Math.cos(n) * r, H[1] + Math.sin(n) * r], c, 3);
    }
    if (p.entrance) { const e = to(p.at); o.arc(e, 9, 0, 6.3, [255, 0, 0], 3); }
  }
  const tr = traceFloor(pic, house, plan, floor), miss = missingWalls(pic, floor, tr);
  for (const q of miss) o.poly([[q.box[0] - 4, q.box[1] - 4], [q.box[2] + 4, q.box[1] - 4], [q.box[2] + 4, q.box[3] + 4], [q.box[0] - 4, q.box[3] + 4]].map((p) => [(p[0] - x0) * k, (p[1] - y0) * k]), C.miss, 3);
  if (labels) {
    for (const w of floor.walls) { const free = w.L * S > 34; if (free) { const c = to(add(w.a, w.d, w.L * 0.5 + (w.openings.some((p) => p.t0 < w.L / 2 && p.t1 > w.L / 2) ? w.L * 0.27 : 0))); o.text(c[0], c[1], w.id, C[w.kind], 1, [255, 255, 255], true); } }
    for (const w of floor.walls) for (const p of w.openings) { const c = to(add(p.at, w.n, w.t / 2 + 0.16)); o.text(c[0], c[1], p.id, C[p.type], 1, [255, 255, 255], true); }
    for (const r of floor.rooms) { const c = to(r.spot); o.text(c[0], c[1] - 8, r.name, [40, 40, 40], 2, [255, 255, 255], true); o.text(c[0], c[1] + 10, `${r.area.toFixed(1)} M2`, [40, 40, 40], 1, [255, 255, 255], true); }
  }
  return { pic: o, missing: miss };
}

/** A piece of the picture, enlarged, with pixel numbers along the edges. */
export function look(pic, crop, size = 1400) {
  const c = crop || [0, 0, pic.w, pic.h], x0 = Math.max(0, Math.floor(c[0])), y0 = Math.max(0, Math.floor(c[1])), cut = pic.crop(...c), k = Math.min(8, size / Math.max(cut.w, cut.h));
  const o = cut.resize(cut.w * k, cut.h * k), raw = 60 / k, step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((s) => s >= raw) || 2000;
  for (let x = Math.ceil(x0 / step) * step; x < x0 + cut.w; x += step) { const q = (x - x0) * k; o.line([q, 0], [q, o.h], [255, 0, 120], 1, 0.3); o.text(q + 2, 2, x, [200, 0, 90], 1); o.text(q + 2, o.h - 10, x, [200, 0, 90], 1); }
  for (let y = Math.ceil(y0 / step) * step; y < y0 + cut.h; y += step) { const q = (y - y0) * k; o.line([0, q], [o.w, q], [255, 0, 120], 1, 0.3); o.text(2, q + 2, y, [200, 0, 90], 1); o.text(o.w - 28, q + 2, y, [200, 0, 90], 1); }
  return o;
}
