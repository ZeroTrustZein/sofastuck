// Works out the soft light: sky through the windows, light bouncing off walls and floors, lamps
// in the evening. Direct sun is left to the page, which draws it live with sharp shadows.
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { add, sub, dot, facePoint, inPolygon, wallPieces, OUTDOOR } from './geometry.mjs';
import { boxesOf, lightsOf } from './models.mjs';
import { lightLayout, hasFloor, hasCeiling, stairSteps } from './surfaces.mjs';

const ALBEDO = { wood: [0.5, 0.36, 0.23], wooddark: [0.25, 0.16, 0.1], linen: [0.8, 0.77, 0.7], duvet: [0.8, 0.78, 0.74], fabric: [0.45, 0.44, 0.4], accent: [0.5, 0.3, 0.2], white: [0.8, 0.8, 0.8], ceramic: [0.82, 0.82, 0.82], kitchen: [0.5, 0.52, 0.47], cabinet: [0.7, 0.68, 0.63], black: [0.05, 0.05, 0.05], screen: [0.04, 0.04, 0.05] };
export const PROBE = { step: 0.45, ys: [0.2, 0.8, 1.5, 2.3] };
export const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const DAY = { sky: [0.95, 1.05, 1.2], horizon: [1.25, 1.2, 1.1], ground: [0.5, 0.47, 0.4], sun: [5.2, 4.5, 3.6], lamp: [0.5, 0.45, 0.38] };
export const EVE = { sky: [0.022, 0.034, 0.075], horizon: [0.09, 0.07, 0.085], ground: [0.016, 0.018, 0.026], lamp: [1.5, 1.02, 0.58] };

/** A sun position that sends light deep into the main rooms: low, through the most glass. */
export function chooseSun(house) {
  const f = house.floors[0]; let best = null;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, from = [Math.cos(a), Math.sin(a)]; let s = 0;
    for (const g of house.floors) for (const w of g.walls) for (const side of [1, -1]) {
      const c = side * dot(w.n, from); if (c <= 0.15) continue;
      const parts = w.kind === 'glass' ? [{ width: w.L, y0: 0, y1: w.h, t0: 0, t1: w.L }] : w.openings.filter((o) => o.type === 'window' || o.glazed);
      for (const o of parts) {
        const mid = add(add(w.a, w.d, (o.t0 + o.t1) / 2), w.n, -side * (w.t / 2 + 0.15)), out = add(mid, w.n, side * (w.t + 0.3)), room = g.rooms.find((r) => inPolygon(mid, r.polygon));
        const there = g.rooms.find((r) => inPolygon(out, r.polygon)); if (!room || (there && !OUTDOOR.has(there.type))) continue;
        s += Math.sqrt(c) * o.width * (o.y1 - o.y0) * ({ living: 2, 'living-kitchen': 2, dining: 1.3, kitchen: 1.2, bedroom: 1 }[room.type] || 0.5);
      }
    }
    // a sun that is a little off the wall direction makes longer, livelier shapes on the floor
    if (!best || s > best.s) best = { s, a };
  }
  const el = 0.52, a = best.a + 0.32; return [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
}

class Scene {
  constructor(house, items, sun) {
    this.house = house; this.sun = sun; const B = [];
    for (const f of house.floors) {
      f.walls.forEach((w, i) => { if (w.kind === 'glass' || w.kind === 'railing') return; for (const p of wallPieces(w)) B.push({ c: [...three(add(w.a, w.d, (p.t0 + p.t1) / 2), f.y + (p.y0 + p.y1) / 2)], h: [(p.t1 - p.t0) / 2, (p.y1 - p.y0) / 2, w.t / 2], X: [w.d[0], 0, w.d[1]], Y: [0, 1, 0], Z: [w.n[0], 0, w.n[1]], wall: i, f: f.index }); });
      for (const st of f.fixed) if (st.type === 'stairs' && st.path) for (const q of stairSteps(st)) { const u = [Math.cos(q.angle), Math.sin(q.angle)]; B.push({ c: three(q.c, f.y + q.y - 0.09), h: [q.run / 2, 0.09, q.width / 2], X: [u[0], 0, u[1]], Y: [0, 1, 0], Z: [-u[1], 0, u[0]], wall: -1, f: f.index, albedo: ALBEDO.wood }); }
    }
    for (const it of items) {
      const f = house.floors[it.floor], ca = Math.cos(it.angle), sa = Math.sin(it.angle);
      for (const q of boxesOf(it)) {
        const R = turn(q.rx, q.ry, q.rz), rot = (v) => [v[0] * ca - v[2] * sa, v[1], v[0] * sa + v[2] * ca], p = rot(q.p);
        B.push({ c: [it.c[0] + p[0], f.y + (it.y0 || 0) + q.p[1], it.c[1] + p[2]], h: q.s.map((v) => v / 2), X: rot(R[0]), Y: rot(R[1]), Z: rot(R[2]), wall: -1, f: it.floor, albedo: ALBEDO[q.m] || [0.45, 0.42, 0.38] });
      }
    }
    this.boxes = B; this.tree = this.split(B.map((b) => { const e = [0, 1, 2].map((k) => Math.abs(b.X[k]) * b.h[0] + Math.abs(b.Y[k]) * b.h[1] + Math.abs(b.Z[k]) * b.h[2]); return { b, lo: b.c.map((v, k) => v - e[k]), hi: b.c.map((v, k) => v + e[k]) }; }));
    // where floors and ceilings are, as a fine grid
    const r = (this.res = 0.08), b = house.bounds; this.gx = b[0] - 1; this.gz = b[1] - 1; this.nx = Math.ceil((b[2] - b[0] + 2) / r); this.nz = Math.ceil((b[3] - b[1] + 2) / r);
    this.masks = house.floors.map((f) => { const F = new Uint8Array(this.nx * this.nz), C = new Uint8Array(this.nx * this.nz); for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const p = [this.gx + (i + 0.5) * r, this.gz + (j + 0.5) * r]; F[j * this.nx + i] = hasFloor(house, f, p) ? 1 : 0; C[j * this.nx + i] = hasCeiling(house, f, p) ? 1 : 0; } return { F, C }; });
    this.lamps = items.flatMap((it) => lightsOf(it).map((l) => { const ca = Math.cos(it.angle), sa = Math.sin(it.angle); return { p: [it.c[0] + l.p[0] * ca - l.p[2] * sa, house.floors[it.floor].y + (it.y0 || 0) + l.p[1], it.c[1] + l.p[0] * sa + l.p[2] * ca], power: l.power, size: l.size, f: it.floor, room: `${it.floor}/${it.room}` }; }));
    this.portals = [];
    for (const f of house.floors) for (const w of f.walls) {
      const add1 = (t0, t1, y0, y1) => { const m = (t0 + t1) / 2; for (const s of [1, -1]) { const q = add(add(w.a, w.d, m), w.n, s * (w.t / 2 + 0.15)), r1 = f.rooms.find((r) => inPolygon(q, r.polygon)), z = add(add(w.a, w.d, m), w.n, -s * (w.t / 2 + 0.15)), r2 = f.rooms.find((r) => inPolygon(z, r.polygon)); if (r1 && !OUTDOOR.has(r1.type) && (!r2 || OUTDOOR.has(r2.type))) this.portals.push({ room: `${f.index}/${r1.id}`, w, t0, t1, y0: f.y + y0, y1: f.y + y1, n: [w.n[0] * s, w.n[1] * s], f: f.index, area: (t1 - t0) * (y1 - y0) }); } };
      if (w.kind === 'glass') add1(0, w.L, 0, w.h); else for (const o of w.openings) if (o.type === 'window' || o.glazed || (o.type === 'passage')) add1(o.t0, o.t1, o.y0, o.y1);
    }
  }
  /** Rooms with no window of their own have the light on by day too. */
  dayLamps() { const lit = new Set(this.portals.map((p) => p.room)); for (const l of this.lamps) l.day = !lit.has(l.room); return this; }
  split(L) {
    const lo = [0, 1, 2].map((k) => Math.min(...L.map((q) => q.lo[k]))), hi = [0, 1, 2].map((k) => Math.max(...L.map((q) => q.hi[k])));
    if (L.length <= 3) return { lo, hi, leaf: L.map((q) => q.b) };
    const e = hi.map((v, k) => v - lo[k]), k = e.indexOf(Math.max(...e)); L.sort((a, b) => a.lo[k] + a.hi[k] - b.lo[k] - b.hi[k]); const m = L.length >> 1;
    return { lo, hi, a: this.split(L.slice(0, m)), b: this.split(L.slice(m)) };
  }
  boxHit(o, d, far) {
    let best = far, hit = null; const inv = [1 / d[0], 1 / d[1], 1 / d[2]], st = [this.tree];
    while (st.length) {
      const n = st.pop(); let t0 = 0, t1 = best;
      for (let k = 0; k < 3; k++) { let a = (n.lo[k] - o[k]) * inv[k], b = (n.hi[k] - o[k]) * inv[k]; if (a > b) { const c = a; a = b; b = c; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
      if (t0 > t1) continue;
      if (!n.leaf) { st.push(n.a, n.b); continue; }
      for (const b of n.leaf) {
        const rx = o[0] - b.c[0], ry = o[1] - b.c[1], rz = o[2] - b.c[2]; let a0 = -Infinity, a1 = best, ax = 0;
        for (let k = 0; k < 3; k++) { const A = k === 0 ? b.X : k === 1 ? b.Y : b.Z, p = rx * A[0] + ry * A[1] + rz * A[2], v = d[0] * A[0] + d[1] * A[1] + d[2] * A[2]; if (Math.abs(v) < 1e-9) { if (Math.abs(p) > b.h[k]) { a0 = Infinity; break; } continue; } let s = (-b.h[k] - p) / v, e = (b.h[k] - p) / v; if (s > e) { const c = s; s = e; e = c; } if (s > a0) { a0 = s; ax = k; } if (e < a1) a1 = e; }
        if (a0 < a1 && a0 > 1e-4 && a0 < best) { best = a0; hit = b; this.axis = ax; }
      }
    }
    this.t = best; return hit;
  }
  /** Nearest floor or ceiling along the ray: sets this.t, returns [storey, 'floor'|'ceiling'] or null. */
  flatHit(o, d, far) {
    if (Math.abs(d[1]) < 1e-6) return null; let best = far, hit = null;
    for (let i = 0; i < this.masks.length; i++) { const f = this.house.floors[i]; for (const [y, M, name] of [[f.y, this.masks[i].F, 'floor'], [f.y + f.ceiling, this.masks[i].C, 'ceiling']]) { const t = (y - o[1]) / d[1]; if (t < 1e-4 || t >= best) continue; const x = Math.floor((o[0] + d[0] * t - this.gx) / this.res), z = Math.floor((o[2] + d[2] * t - this.gz) / this.res); if (x < 0 || z < 0 || x >= this.nx || z >= this.nz || !M[z * this.nx + x]) continue; best = t; hit = [i, name]; } }
    this.t = best; return hit;
  }
  blocked(o, d, far) { return !!this.flatHit(o, d, far) || !!this.boxHit(o, d, far); }
}
const three = (p, y) => [p[0], y, p[1]];
function turn(rx, ry, rz) { // columns of three.js' XYZ turn, as the page uses it
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  return [[c * e, a * f + b * d * e, b * f - a * d * e], [-c * f, a * e - b * d * f, b * e + a * d * f], [d, -b * c, a * c]];
}

export function sampleList(house, lay) {
  const S = []; // every light map cell: chart, spot, direction it faces, is it in use
  for (const c of lay.charts) for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) {
    const a = (i - 0.5) / c.den, b = (j - 0.5) / c.den, k = (c.y + j) * lay.w + c.x + i, f = house.floors[c.f];
    if (c.kind === 'wall') {
      const w = c.wall, t = c.t0 + a, p = add(facePoint(w, c.side, t), w.n, c.side * 0.012), o = w.openings.find((q) => t > q.t0 && t < q.t1);
      const inside = b < 0 || b > c.lh || a < -0.05 || a > c.lw + 0.05 || (o && b > o.y0 && b < o.y1) || f.walls.some((q) => q !== w && Math.abs(dot(sub(p, q.a), q.n)) < q.t / 2 - 0.003 && dot(sub(p, q.a), q.d) > -q.t / 2 && dot(sub(p, q.a), q.d) < q.L + q.t / 2);
      S.push({ k, c, p: three(p, f.y + Math.min(c.lh - 0.035, Math.max(0.015, b))), n: [w.n[0] * c.side, 0, w.n[1] * c.side], ok: !inside, room: f.rooms.find((r) => inPolygon(add(p, w.n, c.side * 0.05), r.polygon)) });
    } else {
      const p = [c.x0 + a, c.z0 + b], up = c.kind !== 'ceiling', room = c.kind === 'ground' ? null : f.rooms.find((r) => inPolygon(p, r.polygon));
      const inWall = f.walls.some((q) => q.kind !== 'railing' && Math.abs(dot(sub(p, q.a), q.n)) < q.t / 2 && dot(sub(p, q.a), q.d) > -0.02 && dot(sub(p, q.a), q.d) < q.L + 0.02 && !q.openings.some((o) => o.y0 < 0.1 && dot(sub(p, q.a), q.d) > o.t0 && dot(sub(p, q.a), q.d) < o.t1));
      const ok = c.kind === 'ground' ? !house.floors[0].rooms.some((r) => inPolygon(p, r.polygon)) && !inWall : up ? !!room && !inWall : !!room && !OUTDOOR.has(room.type) && !inWall;
      S.push({ k, c, p: three(p, c.kind === 'ceiling' ? f.y + f.ceiling - 0.012 : f.y + 0.012 - (c.kind === 'ground' ? 0.01 : 0)), n: [0, up ? 1 : -1, 0], ok, room });
    }
  }
  return S;
}

const SETS = [['furnished', true], ['empty', false]];
function work() {
  const { house, items, sun, share, texels } = workerData;
  const lay = lightLayout(house), list = sampleList(house, lay), scenes = SETS.map(([, on]) => new Scene(house, on ? items : items.filter((i) => i.base || i.fixed && !i.rides), sun).dayLamps());
  const probes = probeSpots(house, items), all = [...list.filter((s) => s.ok), ...probes];
  const D = share.map((b) => new Float32Array(b)); // per set: [soft day, soft evening, all day (for bounces), all evening] x (cells + probes)
  const N = lay.w * lay.h, floorCols = house.floors.map(() => [0.42, 0.33, 0.24]), wallCol = [0.8, 0.77, 0.71], out = [0, 0, 0, 0, 0, 0];
  let seed = 1; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const skyLight = (d, P) => { if (d[1] <= 0) return P.ground; const k = Math.pow(1 - Math.min(1, d[1]), 3); return [0, 1, 2].map((i) => P.sky[i] * (1 - k) + P.horizon[i] * k); };
  parentPort.on('message', ({ from, to, pass, rays }) => {
    for (let q = from; q < to; q++) {
      const s = all[q], at = s.probe === undefined ? s.k : N + s.probe; seed = Math.imul(q + 1, 2654435761) ^ Math.imul(pass + 11, 1597334677); seed = Math.imul(seed ^ (seed >>> 15), 2246822519); seed = (seed ^ (seed >>> 13)) >>> 0;
      for (let z = 0; z < 2; z++) light(scenes[z], z, s, at, pass, rays);
    }
    parentPort.postMessage('done');
  });
  function light(S, z, s, at, pass, rays) {
    const { p, n } = s, inside = s.c?.kind === 'ground' ? false : s.room ? !OUTDOOR.has(s.room.type) : false, B = D[z * 4], C = D[z * 4 + 1], TB = D[z * 4 + 2], TC = D[z * 4 + 3], base = D[8 + z];
    if (pass === 0) { // straight from sun, lamps and windows
      let sunny = 0; const c = n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2];
      if (c > 0) { for (let i = 0; i < 3; i++) { const d = [sun[0] + (rand() - 0.5) * 0.03, sun[1] + (rand() - 0.5) * 0.03, sun[2] + (rand() - 0.5) * 0.03]; if (!S.blocked(p, d, 60)) sunny += c / 3; } }
      const eve = [0, 0, 0], day = [0, 0, 0];
      for (const l of S.lamps) {
        if (l.f !== (s.c?.f ?? s.f)) continue; const v = [l.p[0] - p[0], l.p[1] - p[1], l.p[2] - p[2]], r2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2; if (r2 > 60) continue; let sum = 0; const m = r2 < 9 ? 6 : 3;
        for (let i = 0; i < m; i++) { const w = [v[0] + (rand() - 0.5) * l.size * 2, v[1] + (rand() - 0.5) * l.size, v[2] + (rand() - 0.5) * l.size * 2], L = Math.hypot(...w), d = [w[0] / L, w[1] / L, w[2] / L], cs = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (cs <= 0 || S.blocked(p, d, L - 0.12)) continue; sum += cs / (L * L + 0.12); }
        for (let k = 0; k < 3; k++) { eve[k] += (sum / m) * l.power * EVE.lamp[k]; if (l.day) day[k] += (sum / m) * l.power * DAY.lamp[k]; }
      }
      if (inside) for (const o of S.portals) {
        if (o.f !== (s.c?.f ?? s.f)) continue; const w = o.w, mid = add(w.a, w.d, (o.t0 + o.t1) / 2), v = [mid[0] - p[0], (o.y0 + o.y1) / 2 - p[1], mid[1] - p[2]], r = Math.hypot(...v); if (r > 14) continue;
        const m = r < 3 ? 14 : 7;
        for (let i = 0; i < m; i++) {
          const t = o.t0 + (o.t1 - o.t0) * ((i + rand()) / m), y = o.y0 + (o.y1 - o.y0) * (((i * 0.618) % 1) * 0.9 + rand() * 0.1), g = add(w.a, w.d, t), e = [g[0] - p[0], y - p[1], g[1] - p[2]], L = Math.hypot(...e), d = [e[0] / L, e[1] / L, e[2] / L];
          const cs = d[0] * n[0] + d[1] * n[1] + d[2] * n[2], cp = -(d[0] * o.n[0] + d[2] * o.n[1]); if (cs <= 0 || cp <= 0.02 || S.blocked(p, d, L + 0.05)) continue;
          const f = (0.85 * cs * cp * o.area) / (m * Math.max(L * L, 0.09)), a = skyLight(d, DAY), b = skyLight(d, EVE); for (let k = 0; k < 3; k++) { day[k] += a[k] * f; eve[k] += b[k] * f; }
        }
      }
      for (let k = 0; k < 3; k++) { base[at * 6 + k] = day[k]; base[at * 6 + 3 + k] = eve[k]; B[at * 3 + k] = day[k]; C[at * 3 + k] = eve[k]; TB[at * 3 + k] = day[k] + sunny * DAY.sun[k]; TC[at * 3 + k] = eve[k]; }
      base[N6 + at] = sunny; return;
    }
    out.fill(0); const t1 = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], bx = cross3(n, t1), lb = Math.hypot(...bx); for (let k = 0; k < 3; k++) bx[k] /= lb; const by = cross3(n, bx), off = rand();
    const T0 = share.prev0[z], T1 = share.prev1[z];
    for (let i = 0; i < rays; i++) {
      const u = (i + rand()) / rays, a = 6.283185 * ((i * 0.618034 + off) % 1), r = Math.sqrt(u), zc = Math.sqrt(1 - u), d = [0, 1, 2].map((k) => bx[k] * r * Math.cos(a) + by[k] * r * Math.sin(a) + n[k] * zc);
      const fl = S.flatHit(p, d, 1e9), tf = S.t, b = S.boxHit(p, d, tf), tb = S.t; let col, idx = -1;
      if (b) {
        if (b.wall >= 0 && S.axis === 2) { const f = house.floors[b.f], w = f.walls[b.wall], h = [p[0] + d[0] * tb, p[2] + d[2] * tb], rel = sub(h, w.a), side = dot(rel, w.n) > 0 ? 0 : 1, c = lay.floors[b.f].walls[b.wall][side], x = Math.floor((dot(rel, w.d) - c.t0) * c.den) + 1, y = Math.floor((p[1] + d[1] * tb - f.y) * c.den) + 1; if (x >= 0 && y >= 0 && x < c.w && y < c.h) idx = (c.y + y) * lay.w + c.x + x; col = wallCol; }
        else { col = b.albedo || wallCol; idx = -2; }
      } else if (fl) { const c = lay.floors[fl[0]][fl[1]], x = Math.floor((p[0] + d[0] * tf - c.x0) * c.den) + 1, y = Math.floor((p[2] + d[2] * tf - c.z0) * c.den) + 1; if (x >= 0 && y >= 0 && x < c.w && y < c.h) idx = (c.y + y) * lay.w + c.x + x; col = fl[1] === 'floor' ? floorCols[0] : [0.85, 0.84, 0.81]; }
      else { if (!inside) { const A = skyLight(d, DAY), Z = skyLight(d, EVE); for (let k = 0; k < 3; k++) { out[k] += A[k] * 3.14159; out[k + 3] += Z[k] * 3.14159; } } continue; }
      if (idx >= 0) for (let k = 0; k < 3; k++) { out[k] += T0[idx * 3 + k] * col[k]; out[k + 3] += T1[idx * 3 + k] * col[k]; }
      else if (idx === -2) { const m = share.mean[z]; const i0 = (s.roomIndex ?? 0) * 6; for (let k = 0; k < 3; k++) { out[k] += m[i0 + k] * col[k]; out[k + 3] += m[i0 + 3 + k] * col[k]; } }
    }
    const sunny = base[N6 + at];
    for (let k = 0; k < 3; k++) { const d = base[at * 6 + k] + out[k] / rays, e = base[at * 6 + 3 + k] + out[k + 3] / rays; B[at * 3 + k] = d; C[at * 3 + k] = e; TB[at * 3 + k] = d + sunny * DAY.sun[k]; TC[at * 3 + k] = e; }
  }
  const total = N + probes.length, N6 = total * 6;
  share.prev0 = [0, 1].map((z) => new Float32Array(share[10 + z])); share.prev1 = [0, 1].map((z) => new Float32Array(share[12 + z])); share.mean = [0, 1].map((z) => new Float32Array(share[14 + z]));
  const R = roomIndex(house); for (const s of all) s.roomIndex = s.room ? R.get(s.room.id + '/' + (s.c?.f ?? s.f)) : 0;
}
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const roomIndex = (house) => { const m = new Map(); for (const f of house.floors) for (const r of f.rooms) m.set(r.id + '/' + f.index, m.size); return m; };

/** Spots in the air where light is stored for furniture, six directions each. */
export function probeGrid(house) {
  const b = house.bounds, s = PROBE.step, nx = Math.ceil((b[2] - b[0]) / s) + 1, nz = Math.ceil((b[3] - b[1]) / s) + 1;
  return { nx, nz, ny: PROBE.ys.length, x0: b[0], z0: b[1], s, per: nx * nz * PROBE.ys.length, count: nx * nz * PROBE.ys.length * house.floors.length };
}
function probeSpots(house, items = []) {
  const g = probeGrid(house), out = [];
  for (const f of house.floors) PROBE.ys.forEach((y, l) => { for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
    const p = [g.x0 + i * g.s, g.z0 + j * g.s], room = f.rooms.find((r) => inPolygon(p, r.polygon)); if (!room) continue;
    if (f.walls.some((q) => Math.abs(dot(sub(p, q.a), q.n)) < q.t / 2 + 0.03 && dot(sub(p, q.a), q.d) > -0.05 && dot(sub(p, q.a), q.d) < q.L + 0.05)) continue;
    if (items.some((it) => it.solid && it.floor === f.index && (it.y0 || 0) + it.h > y && (it.y0 || 0) < y && it.h > 0.9 && Math.abs(dot(sub(p, it.c), [Math.cos(it.angle), Math.sin(it.angle)])) < it.w / 2 && Math.abs(dot(sub(p, it.c), [-Math.sin(it.angle), Math.cos(it.angle)])) < it.d / 2)) continue;
    const k = (f.index * g.per + (l * g.nz + j) * g.nx + i) * 6; AXES.forEach((n, a) => out.push({ probe: k + a, p: [p[0], f.y + Math.min(y, f.ceiling - 0.15), p[1]], n, room, f: f.index }));
  } });
  return out;
}

export async function bake(house, items, { quick = false } = {}) {
  const sun = chooseSun(house), lay = lightLayout(house), list = sampleList(house, lay), cells = lay.w * lay.h, g = probeGrid(house), total = cells + g.count * 6, probes = probeSpots(house, items), jobs = list.filter((s) => s.ok).length + probes.length;
  const R = roomIndex(house), sab = (n) => new SharedArrayBuffer(n * 4);
  const share = [...Array.from({ length: 8 }, () => sab(total * 3)), sab(total * 7), sab(total * 7), sab(total * 3), sab(total * 3), sab(total * 3), sab(total * 3), sab(R.size * 6 + 6), sab(R.size * 6 + 6)];
  const plain = JSON.parse(JSON.stringify(house)), n = Math.max(1, Math.min(16, (os.availableParallelism?.() || os.cpus().length) - 1));
  const workers = Array.from({ length: n }, () => new Worker(fileURLToPath(import.meta.url), { workerData: { bake: true, house: plain, items: JSON.parse(JSON.stringify(items)), sun, share } }));
  const V = share.map((b) => new Float32Array(b)), okList = list.filter((s) => s.ok);
  const run = (pass, rays) => new Promise((done, fail) => { let next = 0, busy = 0; const chunk = Math.ceil(jobs / (n * 12)); const feed = (w) => { if (next >= jobs) { if (!busy) done(); return; } busy++; w.postMessage({ from: next, to: Math.min(jobs, next + chunk), pass, rays }); next += chunk; }; for (const w of workers) { w.removeAllListeners('message'); w.removeAllListeners('error'); w.on('error', fail); w.on('message', () => { busy--; feed(w); }); feed(w); } });
  const settle = () => { for (let z = 0; z < 2; z++) { V[10 + z].set(V[z * 4 + 2]); V[12 + z].set(V[z * 4 + 3]); const M = V[14 + z], c = new Float32Array(R.size + 1); M.fill(0); for (const s of okList) { if (!s.room) continue; const r = R.get(s.room.id + '/' + s.c.f); c[r]++; for (let k = 0; k < 3; k++) { M[r * 6 + k] += V[z * 4 + 2][s.k * 3 + k]; M[r * 6 + 3 + k] += V[z * 4 + 3][s.k * 3 + k]; } } for (let r = 0; r < R.size; r++) for (let k = 0; k < 6; k++) M[r * 6 + k] /= c[r] || 1; } };
  try { await run(0, 0); settle(); await run(1, quick ? 16 : 40); settle(); await run(2, quick ? 16 : 40); settle(); await run(3, quick ? 32 : 260); } finally { await Promise.all(workers.map((w) => w.terminate())); }

  // smooth away the grain inside each chart, and spread colour into cells that were not used
  const maps = {}, used = new Uint8Array(cells); for (const s of okList) used[s.k] = 1;
  const mean = {};
  SETS.forEach(([name], z) => ['day', 'evening'].forEach((when, e) => {
    const src = V[z * 4 + e].slice(0, cells * 3), have = used.slice(); let cur = src;
    for (let round = 0; round < 18; round++) { const nx = cur.slice(); for (const c of lay.charts) if (round < (c.kind === 'ground' ? 18 : quick ? 6 : 3)) for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) { const k = y * lay.w + x; if (!have[k]) continue; let s = 0; const a = [0, 0, 0]; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < c.x || Y < c.y || X >= c.x + c.w || Y >= c.y + c.h) continue; const q = Y * lay.w + X; if (!have[q]) continue; const w = (i ? 1 : 2) * (j ? 1 : 2); s += w; for (let m = 0; m < 3; m++) a[m] += cur[q * 3 + m] * w; } for (let m = 0; m < 3; m++) nx[k * 3 + m] = a[m] / s; } cur = nx; }
    for (let round = 0; round < 6; round++) { const add2 = []; for (const c of lay.charts) for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) { const k = y * lay.w + x; if (have[k]) continue; let s = 0; const a = [0, 0, 0]; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < c.x || Y < c.y || X >= c.x + c.w || Y >= c.y + c.h) continue; const q = Y * lay.w + X; if (!have[q]) continue; s++; for (let m = 0; m < 3; m++) a[m] += cur[q * 3 + m]; } if (s) add2.push([k, a.map((v) => v / s)]); } for (const [k, a] of add2) { have[k] = 1; cur.set(a, k * 3); } }
    // ground far under the house is never lit; give it the chart's average so no black shows at an edge
    for (const c of lay.charts) { let n = 0; const a = [0, 0, 0], none = []; for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) { const k = y * lay.w + x; if (have[k]) { n++; for (let m = 0; m < 3; m++) a[m] += cur[k * 3 + m]; } else none.push(k); } if (n) for (const k of none) for (let m = 0; m < 3; m++) cur[k * 3 + m] = a[m] / n; }
    maps[`${name}-${when}`] = cur;
    if (!z) { let s = 0, c = 0; for (const q of okList) if (q.room && !OUTDOOR.has(q.room.type) && q.c.kind !== 'ceiling' && !['closet', 'storage'].includes(q.room.type)) { s += Math.sqrt((cur[q.k * 3] + cur[q.k * 3 + 1] * 2 + cur[q.k * 3 + 2]) / 4); c++; } mean[when] = (s / c) ** 2; }
  }));
  // probes that sit in a wall borrow from their neighbours in the same storey
  const P = ['day', 'evening'].map((_, e) => { const a = V[e].slice(cells * 3), ok = new Uint8Array(g.count); for (const s of probes) ok[Math.floor(s.probe / 6)] = 1; return { a, ok }; });
  return { sun, lay, maps, mean, grid: g, probes: P, texels: okList.length };
}

if (!isMainThread && workerData?.bake) work();
