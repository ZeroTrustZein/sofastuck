// Turns the plan and the furniture list into meshes: one mesh per material and storey.
import * as THREE from 'three';
import { add, sub, dot, dist, facePoint, wallOutline, inPolygon, OUTDOOR, segDistance, lerp } from './geometry.mjs';
import { flatUV, wallUV, sideQuads, stairRects, stairSteps, wallCaps } from './surfaces.mjs';
import { shapesOf } from './models.mjs';
import { paint, PLAIN } from './materials.js';

const TMP = new THREE.Color();
const lin = (hex) => { TMP.setHex(hex, THREE.SRGBColorSpace); return [TMP.r, TMP.g, TMP.b]; };

class Batch {
  constructor(mapped) { this.mapped = mapped; this.p = []; this.n = []; this.uv = []; this.c = []; this.b = []; this.pop = []; this.i = []; }
  get count() { return this.p.length / 3; }
  // two walls that share a corner must land on the very same number, or background shows between them
  vert(p, n, uv, c, b, pop) { for (const v of p) this.p.push(Math.round(v * 1e5) / 1e5); this.n.push(...n); this.uv.push(...uv); this.c.push(...c); this.b.push(...b); this.pop.push(...pop); return this.count - 1; }
  /** Corners in order around the quad, seen from the side the normal points to. */
  quad(P, n, uv, c, b, pop) { const k = P.map((p, i) => this.vert(p, n, uv[i], c, b[i], pop)); const e1 = P[1].map((v, i) => v - P[0][i]), e2 = P[2].map((v, i) => v - P[0][i]), x = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; if (x[0] * n[0] + x[1] * n[1] + x[2] * n[2] > 0) this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); else this.i.push(k[0], k[2], k[1], k[0], k[3], k[2]); }
  mesh(mat) {
    const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('pop', F(this.pop, 4));
    if (this.mapped) g.setAttribute('bakeUv', F(this.b, 2)); else { const d = new Float32Array(this.count * 3), e = new Float32Array(this.count * 3); for (let i = 0; i < this.count; i++) for (let k = 0; k < 3; k++) { d[i * 3 + k] = this.b[i * 6 + k]; e[i * 3 + k] = this.b[i * 6 + 3 + k]; } g.setAttribute('bakeDay', new THREE.BufferAttribute(d, 3)); g.setAttribute('bakeEve', new THREE.BufferAttribute(e, 3)); }
    g.setIndex(this.i); return new THREE.Mesh(g, mat);
  }
}

/** Light at a point in the air, from the stored grid. Values come back as square roots, ready for the shader. */
export function lightProbe(house, grid, data, ys) {
  const at = (f, i, l, j) => (f * grid.per + (l * grid.nz + j) * grid.nx + i) * 6, cache = new Map();
  const roomOf = (f, i, j) => { const k = f * 1e6 + j * 1000 + i; if (!cache.has(k)) { const p = [grid.x0 + i * grid.s, grid.z0 + j * grid.s]; cache.set(k, house.floors[f].rooms.find((r) => inPolygon(p, r.polygon))?.id || null); } return cache.get(k); };
  const out = new Float32Array(6);
  return (p, n, f, room) => {
    out.fill(0); const F = house.floors[f], x = (p[0] - grid.x0) / grid.s, z = (p[2] - grid.z0) / grid.s, y = p[1] - F.y; let l = 0; while (l < ys.length - 2 && y > ys[l + 1]) l++; const ty = Math.max(0, Math.min(1, (y - ys[l]) / (ys[l + 1] - ys[l]))), ix = Math.floor(x), iz = Math.floor(z); let sum = 0;
    const ax = [n[0] > 0 ? 0 : 1, n[1] > 0 ? 2 : 3, n[2] > 0 ? 4 : 5], w3 = [n[0] * n[0], n[1] * n[1], n[2] * n[2]];
    const take = (i, L, j, w) => { if (i < 0 || j < 0 || i >= grid.nx || j >= grid.nz) return; const k = at(f, i, L, j); if (!data.ok[k / 6]) return; if (room && roomOf(f, i, j) !== room) return; sum += w; for (let a = 0; a < 3; a++) { const q = (k + ax[a]) * 3; for (let c = 0; c < 3; c++) { out[c] += data.day[q + c] * w * w3[a]; out[c + 3] += data.eve[q + c] * w * w3[a]; } } };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) take(ix + a, l + c, iz + b, (a ? x - ix : 1 - x + ix) * (b ? z - iz : 1 - z + iz) * (c ? ty : 1 - ty) + 1e-4);
    if (sum < 0.05) { out.fill(0); sum = 0; for (let r = 1; r < 5 && !sum; r++) for (let a = -r; a <= r + 1; a++) for (let b = -r; b <= r + 1; b++) take(ix + a, l, iz + b, 1 / (0.3 + Math.hypot(ix + a - x, iz + b - z))); }
    if (!sum) return data.outside; for (let k = 0; k < 6; k++) out[k] = Math.max(k < 3 ? 0.16 : 0.08, out[k] / sum); return out;
  };
}

function roundedBox(s, r) {
  const h = s.map((v) => v / 2), P = [], N = [], I = [], seg = r < 0.009 ? 0 : r < 0.03 ? 1 : 3;
  const line = (H) => { if (!seg) return [-H, H]; const a = []; for (let i = 0; i <= seg; i++) a.push(-H + r * (1 - Math.cos((i / seg) * Math.PI / 2 * 0.999)) ); return [...a, ...a.map((v) => -v).reverse()]; };
  for (const [a, b, c, sg] of [[2, 1, 0, 1], [2, 1, 0, -1], [0, 2, 1, 1], [0, 2, 1, -1], [0, 1, 2, 1], [0, 1, 2, -1]]) {
    const A = line(h[a]), B = line(h[b]), base = P.length / 3;
    for (const v of B) for (const u of A) {
      const q = [0, 0, 0]; q[a] = u; q[b] = v; q[c] = sg * h[c]; let n = [0, 0, 0]; n[c] = sg;
      if (seg) { const inn = q.map((x, k) => Math.max(-h[k] + r, Math.min(h[k] - r, x))), d = q.map((x, k) => x - inn[k]), L = Math.hypot(...d) || 1; n = d.map((x) => x / L); P.push(...inn.map((x, k) => x + n[k] * r)); } else P.push(...q);
      N.push(...n);
    }
    const w = A.length; for (let j = 0; j + 1 < B.length; j++) for (let i = 0; i + 1 < w; i++) { const k = base + j * w + i, flip = (a === 0 && b === 1) === (sg > 0); if (flip) I.push(k, k + 1, k + w + 1, k, k + w + 1, k + w); else I.push(k, k + w + 1, k + 1, k, k + w, k + w + 1); }
  }
  return { P, N, I };
}
const fromThree = (g) => { const q = { P: [...g.attributes.position.array], N: [...g.attributes.normal.array], I: [...g.index.array], UV: [...g.attributes.uv.array] }; g.dispose(); return q; };
function geometryOf(q) {
  if (q.k === 'box') return roundedBox(q.s, q.r || 0);
  if (q.k === 'cyl') { const seg = q.seg || (Math.max(q.s[0], q.s[1]) < 0.03 ? 10 : 22), g = fromThree(new THREE.CylinderGeometry(q.s[0], q.s[1], q.s[2], seg, 1, !!q.open)); if (q.sz) for (let i = 2; i < g.P.length; i += 3) g.P[i] *= q.sz; if (q.open) { const n = g.P.length / 3; g.P.push(...g.P); g.N.push(...g.N.map((v) => -v)); g.UV.push(...g.UV); for (let i = 0, m = g.I.length; i < m; i += 3) g.I.push(g.I[i] + n, g.I[i + 2] + n, g.I[i + 1] + n); } return g; }
  if (q.k === 'ball') { const g = fromThree(new THREE.SphereGeometry(1, 18, 12)); for (let i = 0; i < g.P.length; i += 3) { const n = [g.N[i] / q.s[0], g.N[i + 1] / q.s[1], g.N[i + 2] / q.s[2]], L = Math.hypot(...n); for (let k = 0; k < 3; k++) { g.P[i + k] *= q.s[k]; g.N[i + k] = n[k] / L; } } return g; }
  if (q.k === 'shell') { const g = fromThree(new THREE.SphereGeometry(1, 40, 20, 0, 6.2832, q.s[1], Math.PI - q.s[1])), n = g.P.length / 3; for (let i = 0; i < g.P.length; i += 3) for (const k of ['P', 'N']) [g[k][i], g[k][i + 1], g[k][i + 2]] = [g[k][i], -g[k][i + 2], g[k][i + 1]]; g.P = g.P.map((v) => v * q.s[0]); g.P.push(...g.P.map((v) => v * 0.93)); g.N.push(...g.N.map((v) => -v)); g.UV.push(...g.UV); for (let i = 0, m = g.I.length; i < m; i += 3) g.I.push(g.I[i] + n, g.I[i + 2] + n, g.I[i + 1] + n); for (let i = 0; i < 40; i++) g.I.push(i, i + n, i + 1, i + 1, i + n, i + 1 + n); return g; } // a hollow ball, open towards the front
  if (q.k === 'disc') { const g = fromThree(new THREE.CylinderGeometry(q.s[0], q.s[0], q.s[1], 40)); for (let i = 0; i < g.P.length; i += 3) { [g.P[i + 1], g.P[i + 2]] = [-g.P[i + 2], g.P[i + 1]]; [g.N[i + 1], g.N[i + 2]] = [-g.N[i + 2], g.N[i + 1]]; } return g; }
  if (q.k === 'canvas') return { P: [-q.s[0] / 2, -q.s[1] / 2, 0, q.s[0] / 2, -q.s[1] / 2, 0, q.s[0] / 2, q.s[1] / 2, 0, -q.s[0] / 2, q.s[1] / 2, 0], N: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], UV: [0, 0, 1, 0, 1, 1, 0, 1], I: [0, 1, 2, 0, 2, 3] };
  if (q.k === 'curtain') { const [w, h] = q.s, n = 36, P = [], N = [], I = [], a = 0.028; for (let j = 0; j < 2; j++) for (let i = 0; i <= n; i++) { const u = i / n, f = u * Math.max(3, Math.round(w / 0.085)) * Math.PI * 2, k = j ? 0.75 : 1, dz = (Math.cos(f) * a * k * f) / (u * w || 1); P.push((u - 0.5) * w * (j ? 0.93 : 1), (j - 0.5) * h, Math.sin(f) * a * k); const L = Math.hypot(dz, 1); N.push(-dz / L, 0, 1 / L); } for (let i = 0; i < n; i++) { const k = i, m = i + n + 1; I.push(k, k + 1, m + 1, k, m + 1, m); } return { P, N, I }; }
  if (q.k === 'leaf') { const [L, w, bend] = q.s, P = [], N = [], I = [], n = 7; for (let i = 0; i <= n; i++) { const t = i / n, a = q.lift - bend * t * 1.5, x = i ? P[(i - 1) * 9 + 3] + (Math.cos(a) * L) / n : 0, y = i ? P[(i - 1) * 9 + 4] + (Math.sin(a) * L) / n : 0, k = Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.92 + 0.04), 0.75)) * w; for (const s of [-1, 0, 1]) { P.push(x - (s ? Math.sin(a) * -0.22 * k : 0), y + (s ? 0.22 * k * Math.cos(a) : 0), s * k); const m = [-Math.sin(a), Math.cos(a), -s * 0.35], z = Math.hypot(...m); N.push(...m.map((v) => v / z)); } } for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) { const k = i * 3 + s; I.push(k, k + 1, k + 4, k, k + 4, k + 3); } return { P, N, I }; }
  return roundedBox([0.1, 0.1, 0.1], 0);
}
function turnXYZ(rx = 0, ry = 0, rz = 0) { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).elements; return (v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]]; }

/** One item as a single mesh of its own, for things that move. `colour` says what each named material becomes. */
export function itemMesh(item, colour) {
  const P = [], N = [], C = [], I = [];
  for (const q of shapesOf(item)) {
    const g = geometryOf(q), R = turnXYZ(q.rx, q.ry, q.rz), base = P.length / 3, c = lin(colour(q.m, paint(q.m, item.tone || 0)[1]));
    for (let i = 0; i < g.P.length; i += 3) { const p = R([g.P[i], g.P[i + 1], g.P[i + 2]]), n = R([g.N[i], g.N[i + 1], g.N[i + 2]]); P.push(p[0] + q.p[0], p[1] + q.p[1], p[2] + q.p[2]); N.push(...n); C.push(...c); }
    for (const i of g.I) I.push(base + i);
  }
  const g = new THREE.BufferGeometry(), F = (a) => new THREE.Float32BufferAttribute(a, 3); g.setAttribute('position', F(P)); g.setAttribute('normal', F(N)); g.setAttribute('color', F(C)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })); m.castShadow = true; m.frustumCulled = false; return m;
}

export function buildHome(house, items, lay, probe, mats) {
  const look = { ...PLAIN, shapes: shapesOf, ...mats.look };
  const floors = house.floors.map((f) => ({ f, solid: new THREE.Group(), decor: new THREE.Group(), roof: new THREE.Group(), lamps: new THREE.Group(), doors: [] })), lifts = [];
  for (const F of floors) {
    const { f } = F, B = {}, D = {}, G = {}, batch = (S, name, mapped) => (S[name] = S[name] || new Batch(mapped)), stay = [0, f.y, 0, 0], plan = lay.floors[f.index];
    const v3 = (p, y) => [p[0], f.y + y, p[1]], roomAt = (p) => f.rooms.find((r) => inPolygon(p, r.polygon)) || null;
    // floors and ceilings, with stair openings cut out
    const holesUp = house.floors.flatMap((g) => g.fixed.filter((x) => x.type === 'stairs' && x.toIndex === f.index).flatMap(stairRects)), holesDown = f.fixed.filter((x) => x.type === 'stairs' && x.path).flatMap(stairRects);
    for (const r of f.rooms) {
      const tri = THREE.ShapeUtils.triangulateShape(r.polygon.map((p) => new THREE.Vector2(...p)), []).map((t) => t.map((i) => r.polygon[i]));
      const lay1 = (S, name, chart, y, up, holes, col) => { const b = batch(S, name, true); for (const poly of tri.flatMap((t) => cut(t, holes))) { const k = poly.map((p) => b.vert(v3(p, y), [0, up, 0], [p[0], -p[1]], col, flatUV(lay, chart, p), stay)); const c = (poly[1][0] - poly[0][0]) * (poly[2][1] - poly[0][1]) - (poly[1][1] - poly[0][1]) * (poly[2][0] - poly[0][0]); for (let i = 1; i + 1 < k.length; i++) (c > 0) === (up > 0) ? b.i.push(k[0], k[i + 1], k[i]) : b.i.push(k[0], k[i], k[i + 1]); } };
      lay1(B, look.floor(r.type), plan.floor, 0, 1, holesUp, [1, 1, 1]);
      if (!OUTDOOR.has(r.type)) lay1(G, 'ceiling', plan.ceiling, f.ceiling, -1, holesDown, lin(look.ceiling));
    }
    // the floor carries on through doorways, each half in the room's own floor
    for (const w of f.walls) for (const o of w.kind === 'glass' || w.kind === 'railing' ? [{ t0: 0, t1: w.L, sides: [1, -1].map((s) => roomAt(add(facePoint(w, s, w.L / 2), w.n, s * 0.05))?.id) }] : w.openings.filter((q) => q.y0 < 0.05)) {
      const rs = o.sides.map((id) => f.rooms.find((r) => r.id === id)); [1, -1].forEach((side, i) => {
        const r = rs[i] || rs[1 - i], s = rs[i] ? side : -side; if (!r) return; const P = [[o.t0, 0], [o.t1, 0], [o.t1, 1], [o.t0, 1]].map(([t, e]) => (e ? facePoint(w, side, t) : add(w.a, w.d, t)));
        batch(B, look.floor(r.type), true).quad(P.map((p) => v3(p, 0)), [0, 1, 0], P.map((p) => [p[0], -p[1]]), [1, 1, 1], [o.t0, o.t1, o.t1, o.t0].map((t) => flatUV(lay, plan.floor, add(facePoint(w, s, t), w.n, s * 0.08))), stay);
      });
      if (rs[0] && rs[1] && look.floor(rs[0].type) !== look.floor(rs[1].type)) { const P = [[o.t0, -1], [o.t1, -1], [o.t1, 1], [o.t0, 1]].map(([t, u]) => v3(add(add(w.a, w.d, t), w.n, u * 0.018), 0.004)); batch(D, 'wood').quad(P, [0, 1, 0], [[0, 0], [1, 0], [1, 0.03], [0, 0.03]], lin(look.threshold ?? 0xb58a60), P.map((p) => [...probe([p[0], p[1] + 0.2, p[2]], [0, 1, 0], f.index, null)]), stay); }
    }
    for (const h of holesUp) for (const [p, q, n] of rectEdges(h)) { const m = lerp(p, q, 0.5); if (!roomAt(m)) continue; const b = batch(D, 'matte'), col = lin(look.reveal ?? 0xf3efe6), P = [v3(p, 0), v3(q, 0), v3(q, -house.heights.slab), v3(p, -house.heights.slab)]; b.quad(P, [-n[0], 0, -n[1]], [[0, 0], [1, 0], [1, 1], [0, 1]], col, P.map((x) => [...probe(x, [0, 1, 0], f.index, null)]), stay); }

    for (const [wi, w] of f.walls.entries()) {
      const full = w.kind === 'outer' || w.kind === 'inner', cap = lin(full ? look.top : 0x55504a);
      const box = (S, name, col, t0, t1, u0, u1, y0, y1, opt = {}) => { // a bar in wall space: along, across, up
        const b = batch(S, name), P = (t, u, y) => { const q = add(add(w.a, w.d, t), w.n, u); return v3(q, y); }, side = (n3, q, uv) => { const n = add([w.d[0] * n3[0], w.d[1] * n3[0]], w.n, n3[1]); const N = [n[0], n3[2], n[1]]; b.quad(q, N, uv, col, q.map((x) => { const probeAt = [x[0] + n[0] * 0.12, x[1], x[2] + n[1] * 0.12], g = add([x[0], x[2]], w.n, (n3[1] || opt.face || 0) * (w.t * 0.5 + 0.1)), r = roomAt(g); return [...(r && !OUTDOOR.has(r.type) ? probe([g[0], x[1], g[1]], N, f.index, r.id) : r || !opt.face ? probe(probeAt, N, f.index, null) : probe.outside)]; }), stay); };
        const uv = (a, c) => [[0, 0], [a, 0], [a, c], [0, c]];
        side([0, 1, 0], [P(t0, u1, y0), P(t1, u1, y0), P(t1, u1, y1), P(t0, u1, y1)], uv(t1 - t0, y1 - y0)); side([0, -1, 0], [P(t0, u0, y0), P(t1, u0, y0), P(t1, u0, y1), P(t0, u0, y1)], uv(t1 - t0, y1 - y0));
        side([0, 0, 1], [P(t0, u0, y1), P(t1, u0, y1), P(t1, u1, y1), P(t0, u1, y1)], uv(t1 - t0, u1 - u0)); side([0, 0, -1], [P(t0, u0, y0), P(t1, u0, y0), P(t1, u1, y0), P(t0, u1, y0)], uv(t1 - t0, u1 - u0));
        side([-1, 0, 0], [P(t0, u0, y0), P(t0, u1, y0), P(t0, u1, y1), P(t0, u0, y1)], uv(u1 - u0, y1 - y0)); side([1, 0, 0], [P(t1, u0, y0), P(t1, u1, y0), P(t1, u1, y1), P(t1, u0, y1)], uv(u1 - u0, y1 - y0));
      };
      const pane = (t0, t1, y0, y1, u = 0) => { const b = batch(F.glassBatch = F.glassBatch || {}, 'glass', true), q = [[t0, y0], [t1, y0], [t1, y1], [t0, y1]].map(([t, y]) => v3(add(add(w.a, w.d, t), w.n, u), y)); b.quad(q, [w.n[0], 0, w.n[1]], [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], q.map(() => [0, 0]), stay); };
      const frame = look.rail, glazing = (t0, t1, y0, y1, split, col, rail) => { const k = 0.05, d = 0.035; box(D, 'satin', col, t0, t1, -d, d, y0, y0 + k); box(D, 'satin', col, t0, t1, -d, d, y1 - k, y1); box(D, 'satin', col, t0, t0 + k, -d, d, y0 + k, y1 - k); box(D, 'satin', col, t1 - k, t1, -d, d, y0 + k, y1 - k); for (let i = 1; i < split; i++) { const t = t0 + ((t1 - t0) * i) / split; box(D, 'satin', col, t - 0.03, t + 0.03, -d, d, y0 + k, y1 - k); } if (rail) box(D, 'satin', col, t0 + k, t1 - k, -d, d, rail - 0.025, rail + 0.025); pane(t0 + k / 2, t1 - k / 2, y0 + k / 2, y1 - k / 2); };
      if (w.kind === 'glass') { let t = 0; const bits = []; for (const o of w.openings) { bits.push([t, o.t0, 0, w.h]); bits.push([o.t0, o.t1, o.y1, w.h]); t = o.t1; } bits.push([t, w.L, 0, w.h]); for (const [a, b, c, d] of bits) if (b - a > 0.1 && d - c > 0.1) glazing(a, b, c, d, Math.max(1, Math.round((b - a) / 1.1)), lin(0x4a3a2c)); }
      else if (w.kind === 'railing') { box(D, 'satin', lin(frame), -0.02, w.L + 0.02, -0.025, 0.025, w.h - 0.04, w.h); box(D, 'satin', lin(frame), 0, w.L, -0.012, 0.012, 0.08, 0.11); const n = Math.max(1, Math.round(w.L / 0.11)); for (let i = 0; i <= n; i++) { const t = (w.L * i) / n, k = i % 10 ? 0.007 : 0.018; box(D, 'satin', lin(frame), t - k, t + k, -k, k, 0, w.h - 0.03); } }
      else {
        [1, -1].forEach((side, si) => {
          const chart = plan.walls[wi][si], n = [w.n[0] * side, 0, w.n[1] * side], u = 0.013;
          for (const q0 of sideQuads(f, w, side)) {
            const indoor = q0.room && !OUTDOOR.has(q0.room.type), wear = indoor ? look.wall(q0.room.type, q0.room) : { mat: 'wall', hex: look.outside }, low = wear.low, bits = low && q0.y0 < low.h ? (q0.y1 > low.h + 0.01 ? [[q0.y0, low.h, low], [low.h, q0.y1, wear]] : [[q0.y0, q0.y1, low]]) : [[q0.y0, q0.y1, wear]];
            for (const [y0, y1, m] of bits) { const C = [[q0.t0, y0], [q0.t1, y0], [q0.t1, y1], [q0.t0, y1]]; batch(B, m.mat, true).quad(C.map(([t, y]) => v3(facePoint(w, side, t), y)), n, C.map(([t, y]) => [t, y]), lin(m.hex), C.map(([t, y]) => wallUV(lay, chart, t, y)), stay); }
            const q = q0, tiled = indoor && (low || wear).mat === 'wallTile';
            if (bits.length > 1) { // a narrow ledge where the two meet
              const b = batch(B, 'ceiling', true), col = lin(low.ledge ?? (tiled ? 0xe9ebe4 : look.skirting)), S = (t, y, k) => v3(add(facePoint(w, side, t), w.n, side * k), y), buv = [[q.t0, low.h - 0.02], [q.t1, low.h - 0.02], [q.t1, low.h + 0.03], [q.t0, low.h + 0.03]].map(([t, y]) => wallUV(lay, chart, t, y)), z = [[0, 0], [0, 0], [0, 0], [0, 0]], k = 0.018;
              b.quad([S(q.t0, low.h - 0.02, k), S(q.t1, low.h - 0.02, k), S(q.t1, low.h + 0.02, k), S(q.t0, low.h + 0.02, k)], n, z, col, buv, stay); b.quad([S(q.t0, low.h + 0.02, k), S(q.t1, low.h + 0.02, k), S(q.t1, low.h + 0.02, 0), S(q.t0, low.h + 0.02, 0)], [0, 1, 0], z, col, buv, stay);
            }
            if (indoor && !tiled && q.y0 === 0 && q.y1 > 0.3 && q.room.type !== 'garage') { // skirting
              const b = batch(B, 'ceiling', true), col = lin(look.skirting), S = (t, y, k) => v3(add(facePoint(w, side, t), w.n, side * k), y), buv = [[q.t0, 0.06], [q.t1, 0.06], [q.t1, 0.12], [q.t0, 0.12]].map(([t, y]) => wallUV(lay, chart, t, y)), z = [[0, 0], [0, 0], [0, 0], [0, 0]];
              b.quad([S(q.t0, 0, u), S(q.t1, 0, u), S(q.t1, 0.085, u), S(q.t0, 0.085, u)], n, z, col, buv, stay); b.quad([S(q.t0, 0.085, u), S(q.t1, 0.085, u), S(q.t1, 0.085, 0), S(q.t0, 0.085, 0)], [0, 1, 0], z, col, buv, stay);
              for (const [t, s] of [[q.t0, -1], [q.t1, 1]]) if (w.openings.some((o) => Math.abs(o.t0 - t) < 0.01 || Math.abs(o.t1 - t) < 0.01)) b.quad([S(t, 0, 0), S(t, 0, u), S(t, 0.085, u), S(t, 0.085, 0)], [w.d[0] * s, 0, w.d[1] * s], z, col, buv, stay);
            }
          }
        });
        // cut top, free ends and the insides of openings
        const O = wallOutline(w), bt = batch(D, 'matte'), tk = O.map((p) => bt.vert(v3(p, w.h), [0, 1, 0], [0, 0], cap, probe.top, stay)); for (const t of THREE.ShapeUtils.triangulateShape(O.map((p) => new THREE.Vector2(...p)), [])) { const [a, b, c] = t.map((i) => O[i]), s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); bt.i.push(tk[t[0]], tk[s > 0 ? t[2] : t[1]], tk[s > 0 ? t[1] : t[2]]); }
        const across = (t, sgn, y0, y1) => { const r = [facePoint(w, 1, t), facePoint(w, -1, t)], N = [w.d[0] * sgn, 0, w.d[1] * sgn], P = [v3(r[0], y0), v3(r[1], y0), v3(r[1], y1), v3(r[0], y1)]; batch(D, 'matte').quad(P, N, [[0, 0], [1, 0], [1, 1], [0, 1]], lin(look.reveal ?? 0xf4efe5), P.map((x) => { const g = [x[0] + N[0] * 0.15, x[2] + N[2] * 0.15]; return [...probe([g[0], x[1], g[1]], N, f.index, null)]; }), stay); };
        const flat = (o, y, up) => { const P = [[o.t0, 1], [o.t1, 1], [o.t1, -1], [o.t0, -1]].map(([t, s]) => v3(facePoint(w, s, t), y)); batch(D, 'matte').quad(P, [0, up, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], lin(look.reveal ?? 0xf4efe5), P.map((x) => [...probe([x[0], x[1] + up * 0.1, x[2]], [0, up, 0], f.index, null)]), stay); };
        for (const c of wallCaps(w)) { const N = [c.n[0], 0, c.n[1]]; batch(D, 'matte').quad([v3(c.p, 0), v3(c.q, 0), v3(c.q, w.h), v3(c.p, w.h)], N, [[0, 0], [1, 0], [1, 1], [0, 1]], lin(look.reveal ?? 0xf4efe5), [[c.p, 0], [c.q, 0], [c.q, w.h], [c.p, w.h]].map(([p, y]) => [...probe([p[0] + N[0] * 0.15, f.y + y, p[1] + N[2] * 0.15], N, f.index, null)]), stay); }
        for (const o of w.openings) { across(o.t0, 1, o.y0, o.y1); across(o.t1, -1, o.y0, o.y1); flat(o, o.y1, -1); if (o.y0 > 0.01) flat(o, o.y0, 1); }
      }
      for (const o of w.openings) {
        const white = lin(look.trim), h = w.t / 2;
        if (o.type === 'window') {
          const inS = f.rooms.find((r) => r.id === o.sides[0]), k = inS && !OUTDOOR.has(inS.type) ? 1 : -1;
          glazing(o.t0, o.t1, o.y0, o.y1, Math.max(1, Math.round(o.width / 0.85)), white, o.y0 < 0.2 && o.y1 > 1.8 ? 0.9 : 0);
          if (o.y0 > 0.2) { box(D, 'satin', white, o.t0 - 0.04, o.t1 + 0.04, k > 0 ? 0.03 : -h - 0.05, k > 0 ? h + 0.05 : -0.03, o.y0 - 0.005, o.y0 + 0.022); }
        } else if (o.type === 'door') {
          const lit = 0.022, a = 0.06; if (w.kind !== 'glass') for (const s of [1, -1]) { const u0 = s > 0 ? h : -h - 0.014, u1 = s > 0 ? h + 0.014 : -h; box(D, 'satin', white, o.t0 - a, o.t0 + 0.004, u0, u1, 0, o.y1 + a, { face: s }); box(D, 'satin', white, o.t1 - 0.004, o.t1 + a, u0, u1, 0, o.y1 + a, { face: s }); box(D, 'satin', white, o.t0, o.t1, u0, u1, o.y1 - 0.004, o.y1 + a, { face: s }); }
          box(D, 'satin', white, o.t0, o.t0 + lit, -h, h, 0, o.y1); box(D, 'satin', white, o.t1 - lit, o.t1, -h, h, 0, o.y1); box(D, 'satin', white, o.t0, o.t1, -h, h, o.y1 - lit, o.y1);
          F.doors.push({ w, o, f, lit });
        } else if (w.kind !== 'glass' && o.y1 < w.h - 0.05) { for (const s of [1, -1]) { const u0 = s > 0 ? h : -h - 0.012, u1 = s > 0 ? h + 0.012 : -h, a = 0.07; box(D, 'satin', white, o.t0 - a, o.t0, u0, u1, 0, o.y1 + a, { face: s }); box(D, 'satin', white, o.t1, o.t1 + a, u0, u1, 0, o.y1 + a, { face: s }); box(D, 'satin', white, o.t0, o.t1, u0, u1, o.y1, o.y1 + a, { face: s }); } }
      }
    }
    const FL = {};
    for (const st of f.fixed) if (st.type === 'stairs' && st.path) addStairs(st);
    function addStairs(st) {
      const away = st.toIndex < 0, brown = lin(look.stair), pale = lin(look.riser);
      for (const q of stairSteps(st)) { const S = away && q.y > f.ceiling - 0.02 ? FL : D, wood = batch(S, 'wood'), white = batch(S, 'satin'), u = [Math.cos(q.angle), Math.sin(q.angle)], v = [-u[1], u[0]], P = (a, b, y) => v3(add(add(q.c, u, a), v, b), y), e = q.width / 2 - 0.005, r = q.run / 2, lt = (p, n) => [...probe([p[0], p[1] + 0.3, p[2]], n, f.index, null)], quad = (b, pts, n, col) => b.quad(pts, n, [[0, 0], [1, 0], [1, 0.3], [0, 0.3]], col, pts.map((p) => lt(p, n)), stay);
        if (q.poly) { // landing or winder: a slab of any outline
          const lo = Math.max(0, q.y - q.rise * 2.2), m = q.poly.reduce((s, p) => add(s, p, 1 / q.poly.length), [0, 0]); for (let i = 1; i + 1 < q.poly.length; i++) { const T = [q.poly[0], q.poly[i], q.poly[i + 1]]; quad(wood, [...T, T[2]].map((p) => v3(p, q.y)), [0, 1, 0], brown); quad(white, [...T, T[2]].map((p) => v3(p, lo)), [0, -1, 0], pale); }
          q.poly.forEach((p, i) => { const r = q.poly[(i + 1) % q.poly.length], e = sub(r, p), L = Math.hypot(...e) || 1; let n = [e[1] / L, -e[0] / L]; if (dot(n, sub(p, m)) < 0) n = [-n[0], -n[1]]; quad(wood, [v3(p, q.y - 0.035), v3(r, q.y - 0.035), v3(r, q.y), v3(p, q.y)], [n[0], 0, n[1]], brown); quad(white, [v3(p, lo), v3(r, lo), v3(r, q.y - 0.035), v3(p, q.y - 0.035)], [n[0], 0, n[1]], pale); }); continue; }
        quad(wood, [P(-r - 0.025, -e, q.y), P(r, -e, q.y), P(r, e, q.y), P(-r - 0.025, e, q.y)], [0, 1, 0], brown); quad(wood, [P(-r - 0.025, -e, q.y - 0.035), P(-r - 0.025, e, q.y - 0.035), P(-r - 0.025, e, q.y), P(-r - 0.025, -e, q.y)], [-u[0], 0, -u[1]], brown);
        quad(white, [P(-r, -e, q.y - q.rise), P(-r, e, q.y - q.rise), P(-r, e, q.y - 0.03), P(-r, -e, q.y - 0.03)], [-u[0], 0, -u[1]], pale); const lo = Math.max(0, q.y - q.rise * 2.2); for (const s of [1, -1]) quad(white, [P(-r, s * e, lo), P(r, s * e, lo), P(r, s * e, q.y - 0.002), P(-r, s * e, q.y - 0.002)], [v[0] * s, 0, v[1] * s], pale); quad(white, [P(-r, -e, lo), P(r, -e, lo), P(r, e, lo), P(-r, e, lo)], [0, -1, 0], pale); }
      if (away) { // the floor above is not in the plan: a plain shaft, so nobody looks into the sky
        const R = stairRects(st), u = R[0].u, v = R[0].v, C = R.flatMap((r) => rectEdges(r).map((e) => e[0])), a = C.map((p) => dot(p, u)), b = C.map((p) => dot(p, v)), x = [Math.min(...a), Math.max(...a)], z = [Math.min(...b), Math.max(...b)], P = (i, j) => [u[0] * x[i] + v[0] * z[j], u[1] * x[i] + v[1] * z[j]], top = st.rise + 2.3, b1 = batch(FL, 'matte'), lit = (n) => [...probe([st.path[0][0], f.y + 1.8, st.path[0][1]], n, f.index, null)].map((q) => q * 0.8);
        for (const [p, q, n] of [[P(0, 0), P(1, 0), v], [P(1, 1), P(0, 1), [-v[0], -v[1]]], [P(0, 1), P(0, 0), u], [P(1, 0), P(1, 1), [-u[0], -u[1]]]]) b1.quad([v3(p, f.ceiling), v3(q, f.ceiling), v3(q, top), v3(p, top)], [n[0], 0, n[1]], [[0, 0], [1, 0], [1, 1], [0, 1]], pale, [0, 1, 2, 3].map(() => lit([n[0], 0, n[1]])), stay);
        b1.quad([P(0, 0), P(1, 0), P(1, 1), P(0, 1)].map((p) => v3(p, top)), [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], pale, [0, 1, 2, 3].map(() => lit([0, -1, 0])), stay); return;
      }
      // handrail round the opening upstairs, except where you step off
      const up = house.floors[st.toIndex], U = floors[st.toIndex], n = st.path.length, end = st.path[n - 1], out = sub(end, st.path[n - 2]); lifts.push(() => { const bar = U.railBatch = U.railBatch || new Batch(false), col = lin(look.rail), wd = lin(look.handrail); for (const h of stairRects(st)) for (const [p, q, m] of rectEdges(h)) { if (dot(m, out) > 0.9 * Math.hypot(...out) && segDistance(end, p, q).d < 0.1) continue; const L = dist(p, q), N = Math.max(2, Math.round(L / 0.12)); let run = null; const free = (z) => { const g = lerp(p, q, z); return up.rooms.some((r) => inPolygon(add(g, m, 0.05), r.polygon)) && !up.walls.some((w) => segDistance(g, w.a, w.b).d < w.t / 2 + 0.12) && !stairRects(st).some((o) => o !== h && Math.abs(dot(sub(g, o.c), o.u)) < o.hw - 0.02 && Math.abs(dot(sub(g, o.c), o.v)) < o.hd - 0.02); };
        const post = (g, k, y0, y1, c) => stick(bar, [g[0], up.y + y0, g[1]], [g[0], up.y + y1, g[1]], k, c, (x, nn) => [...probe(x, nn, up.index, null)], [0, up.y, 0, 0]); for (let i = 0; i <= N; i++) { const z = i / N; if (free(z)) { post(lerp(p, q, z), i % 8 ? 0.008 : 0.02, 0, 0.94, col); run = run === null ? z : run; } if ((!free(z) || i === N) && run !== null) { const a = lerp(p, q, run), b = lerp(p, q, z); if (dist(a, b) > 0.1) stick(bar, [a[0], up.y + 0.95, a[1]], [b[0], up.y + 0.95, b[1]], 0.025, wd, (x, nn) => [...probe(x, nn, up.index, null)], [0, up.y, 0, 0]); run = null; } } } });
    }
    // furniture
    const list = items.filter((i) => i.floor === f.index), order = new Map([...new Set(list.map((i) => i.room))].map((r, i) => [r, i])), FM = {}, FX = {};
    for (const it of list) {
      const ca = Math.cos(it.angle), sa = Math.sin(it.angle), delay = it.fixed && !it.rides ? 0 : 0.05 + 0.55 * ((order.get(it.room) || 0) / Math.max(1, order.size)) + 0.012 * (list.indexOf(it) % 7), pop = delay ? [it.c[0], f.y + (it.high ? (it.y0 ?? 0) + 0.5 : 0), it.c[1], delay] : stay, S = it.type === 'pendant' || it.type === 'ceiling' ? FL : it.fixed && !it.rides || it.base ? FX : FM;
      const green = ['plant', 'grasses'].includes(it.type) && f.rooms.find((r) => r.id === it.room)?.clear, bend = (P) => { const p = [P[0], P[2]]; if (inPolygon(p, green)) return; let best = 9, to = p; for (let i = 0; i < green.length; i++) { const a = green[i], b = green[(i + 1) % green.length], s = segDistance(p, a, b); if (s.d < best) { best = s.d; to = lerp(a, b, s.t); } } P[0] = to[0] + (it.c[0] - to[0]) * 0.03; P[2] = to[1] + (it.c[1] - to[1]) * 0.03; }; // leaves lean on a wall, they do not grow through it
      look.shapes(it).forEach((q, qi) => {
        const [mat, hex] = look.paint(q.m, it.tone || 0, it), g = geometryOf(q), R = turnXYZ(q.rx, q.ry, q.rz), b = batch(S, mat, mat === 'glass'), col = lin(hex), base = b.count, high = it.high || it.type === 'art', off = ((qi * 0.37) % 1) + (it.c[0] * 0.13) % 1;
        const ax = q.k === 'box' ? [0, 1, 2].sort((i, j) => q.s[j] - q.s[i]) : [0, 1, 2];
        for (let i = 0; i < g.P.length; i += 3) {
          const l = [g.P[i], g.P[i + 1], g.P[i + 2]], p0 = R(l), n0 = R([g.N[i], g.N[i + 1], g.N[i + 2]]), x = p0[0] + q.p[0], y = p0[1] + q.p[1], z = p0[2] + q.p[2], P = [it.c[0] + x * ca - z * sa, f.y + (it.y0 || 0) + y, it.c[1] + x * sa + z * ca], N = [n0[0] * ca - n0[2] * sa, n0[1], n0[0] * sa + n0[2] * ca];
          if (green) bend(P);
          const uv = mat === 'glass' ? [0, 0] : q.k === 'canvas' ? [g.UV[(i / 3) * 2], g.UV[(i / 3) * 2 + 1]] : mat.startsWith('rug') ? (q.k === 'cyl' ? [l[0] / q.s[0] / 2 + 0.5, l[2] / q.s[0] / 2 + 0.5] : [l[0] / q.s[0] + 0.5, l[2] / q.s[2] + 0.5]) : [l[ax[0]] + off, l[ax[1]] * (1) + l[ax[2]] + off * 0.7];
          let L; if (mat === 'glass') L = [0, 0]; else { L = [...probe([P[0] + N[0] * 0.1, P[1] + N[1] * 0.1, P[2] + N[2] * 0.1], N, f.index, it.room)]; if (!high) { const k = (N[1] < 0.5 ? 0.72 + 0.28 * Math.min(1, Math.max(0, y) / 0.35) : 1) * (N[1] < -0.5 ? 0.6 : 1); L = L.map((v) => v * k); } }
          b.vert(P, N, uv, col, L, pop);
        }
        for (const i of g.I) b.i.push(base + i);
      });
    }
    const make = (S, group, cast, receive = true) => { for (const [name, b] of Object.entries(S)) { const m = b.mesh(mats[name]); m.castShadow = cast && !['glass', 'glow'].includes(name); if (mats.shadow) m.customDepthMaterial = mats.shadow; m.receiveShadow = receive && name !== 'glass'; m.renderOrder = name === 'glass' ? 5 : name === 'curtain' ? 4 : 0; m.frustumCulled = false; group.add(m); } };
    make(B, F.solid, true); make(D, F.solid, true); if (F.glassBatch) make(F.glassBatch, F.solid, false); make(FX, F.solid, true); make(FM, F.decor, true); make(FL, F.lamps, true); make(G, F.roof, true);
    F.roof.children.forEach((m) => { m.material = mats.ceiling; });
    // an unseen lid over rooms and wall tops, so the sun only comes in through openings
    const L = []; const tri = (poly, y) => { for (const t of THREE.ShapeUtils.triangulateShape(poly.map((p) => new THREE.Vector2(...p)), [])) for (const i of t) L.push(poly[i][0], f.y + y, poly[i][1]); };
    for (const r of f.rooms) if (!OUTDOOR.has(r.type)) tri(r.polygon, f.ceiling + 0.02); for (const w of f.walls) if (w.kind === 'outer' || w.kind === 'inner') { const u = w.t / 2 + (w.kind === 'inner' ? 0.1 : 0); tri([[0, u], [w.L, u], [w.L, -u], [0, -u]].map(([t, k]) => add(add(w.a, w.d, t), w.n, k)), f.ceiling + 0.03); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); F.lid = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })); F.lid.castShadow = true;
    for (const d of F.doors) d.leaf = leaf(d, F);
  }
  lifts.forEach((l) => l()); for (const F of floors) if (F.railBatch) { const m = F.railBatch.mesh(mats.satin); m.castShadow = true; m.receiveShadow = true; F.solid.add(m); }

  function leaf({ w, o, f, lit }, F) {
    const g = new THREE.Group(), n = o.style === 'double' || o.style === 'folding' ? 2 : 1, W = o.width - 2 * lit, H = o.y1 - lit - 0.008, out = [], sliding = o.style === 'sliding';
    const outside = o.sides.some((id) => { const r = f.rooms.find((q) => q.id === id); return !r || OUTDOOR.has(r.type); }), col = lin(o.entrance && !o.glazed ? look.frontDoor : look.door), glazed = o.glazed || sliding || (n === 2 && !o.entrance), side = o.swing || 1;
    for (let k = 0; k < n; k++) {
      const start = n === 2 ? k === 0 : o.hingeAtStart ?? true, lw = o.leaves ? (W * o.leaves[k]) / o.width : W / n, dir = start ? 1 : -1, b = new Batch(false), m = new Batch(false), gl = new Batch(true), th = 0.04, room = f.rooms.find((r) => r.id === o.sides[side > 0 ? 0 : 1]) || f.rooms.find((r) => r.id === o.sides[side > 0 ? 1 : 0]), centre = o.at;
      const light = (N) => [...probe([centre[0] + w.n[0] * side * (w.t / 2 + 0.6), f.y + 1.1, centre[1] + w.n[1] * side * (w.t / 2 + 0.6)], N, f.index, room?.id || null)], X = [w.d[0] * dir, w.d[1] * dir];
      const bar = (B1, x0, x1, y0, y1, z0, z1, c) => { for (const [N, q] of [[[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[0, 0, -1], [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]], [[1, 0, 0], [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]], [[0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]]]) B1.quad(q, N, [[0, 0], [1, 0], [1, 1], [0, 1]], c, q.map(() => light([w.n[0] * side * 0.8 + X[0] * 0.6, 0, w.n[1] * side * 0.8 + X[1] * 0.6])), [0, 0, 0, 0]); };
      const s = 0.1; bar(b, 0, s, 0.008, H, -th / 2, th / 2, col); bar(b, lw - s - 0.003, lw - 0.003, 0.008, H, -th / 2, th / 2, col); for (const [y0, y1] of glazed ? [[0.008, 0.2], [H - 0.11, H]] : [[0.008, 0.2], [0.92, 1.04], [H - 0.12, H]]) bar(b, s, lw - s, y0, y1, -th / 2, th / 2, col);
      if (glazed) { const q = [[s, 0.2, 0], [lw - s, 0.2, 0], [lw - s, H - 0.11, 0], [s, H - 0.11, 0]]; gl.quad(q, [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], q.map(() => [0, 0]), [0, 0, 0, 0]); } else bar(b, s, lw - s, 0.2, H - 0.12, -0.011, 0.011, col.map((v) => v * 0.93));
      if (!sliding) for (const z of [1, -1]) { const zz = z * (th / 2 + 0.03); bar(m, lw - 0.175, lw - 0.055, 1.0, 1.018, Math.min(zz - 0.008, zz + 0.008), Math.max(zz - 0.008, zz + 0.008), lin(look.handle)); bar(m, lw - 0.072, lw - 0.054, 1.0, 1.018, Math.min(0, zz), Math.max(0, zz), lin(look.handle)); }
      const piv = new THREE.Group(), mb = b.mesh(mats.satin); mb.receiveShadow = true; piv.add(mb); if (m.count) piv.add(m.mesh(mats.metal)); if (gl.count) { const q = gl.mesh(mats.glass); q.renderOrder = 5; piv.add(q); }
      const t = start ? o.t0 + lit : o.t1 - lit, at = add(add(w.a, w.d, t), w.n, sliding || w.kind === 'glass' ? 0.02 : side * (w.t / 2 - th / 2 - 0.004)); piv.position.set(at[0], f.y, at[1]); const base = Math.atan2(X[1], X[0]); let turn = Math.atan2(w.n[1] * side, w.n[0] * side) - base; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI;
      piv.rotation.y = -base; g.add(piv); out.push({ piv, base, turn: Math.sign(turn), slide: sliding ? { from: at, d: X, by: lw * 0.82 } : null });
    }
    F.solid.add(g); return { parts: out, at: o.at, floor: f.index, outside, sliding, open: outside ? 0 : 1, now: -1, y: f.y };
  }
  return floors;
}
function stick(b, p, q, k, col, light, pop) { const d = q.map((v, i) => v - p[i]), up = Math.abs(d[1]) > Math.hypot(d[0], d[2]), a = up ? [1, 0, 0] : [0, 1, 0], c = up ? [0, 0, 1] : (() => { const L = Math.hypot(d[0], d[2]); return [-d[2] / L, 0, d[0] / L]; })(); for (const [m, o] of [[a, c], [c, a]]) for (const s of [1, -1]) { const n = m.map((v) => v * s), P = [[p, -1], [q, -1], [q, 1], [p, 1]].map(([e, z]) => e.map((v, i) => v + n[i] * k + o[i] * k * z)); b.quad(P, n, [[0, 0], [1, 0], [1, 1], [0, 1]], col, P.map((x) => light(x, n)), pop); } }
function rectEdges(h) { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(h.c, h.u, i * h.hw), h.v, j * h.hd)), n = [[-h.v[0], -h.v[1]], h.u, h.v, [-h.u[0], -h.u[1]]]; return c.map((p, i) => [p, c[(i + 1) % 4], n[i]]); }
/** Takes turned rectangles out of a flat piece and returns what is left. */
function cut(poly, holes) {
  let list = [poly];
  for (const h of holes) list = list.flatMap((P) => { const out = []; let rest = P; for (const [p, , n] of rectEdges(h)) { const side = (q) => dot(sub(q, p), n), A = [], B = []; for (let i = 0; i < rest.length; i++) { const a = rest[i], b = rest[(i + 1) % rest.length], x = side(a), y = side(b); (x > 0 ? A : B).push(a); if (x > 0 !== y > 0 && Math.abs(x - y) > 1e-9) { const m = lerp(a, b, x / (x - y)); A.push(m); B.push(m); } } if (A.length > 2) out.push(A); rest = B; if (rest.length < 3) return out; } return out; });
  return list;
}
