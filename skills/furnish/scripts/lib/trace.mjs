// Compares plan.json with the picture itself: are the walls really where the plan says,
// and does the picture show walls the plan forgot? Works on black, grey, coloured or
// white-on-blue drawings because it looks for edges and for the plan's own wall colour.
import { wallPieces, segDistance, add, dot, sub, dist, cross } from './geometry.mjs';

const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const med3 = (list) => [0, 1, 2].map((k) => median(list.map((c) => c[k])));
const cdist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function sample(pic, x, y) {
  x = Math.max(0, Math.min(pic.w - 1.001, x)); y = Math.max(0, Math.min(pic.h - 1.001, y));
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, w = pic.w, D = pic.data, o = [0, 0, 0];
  for (let k = 0; k < 3; k++) o[k] = (D[(j * w + i) * 3 + k] * (1 - u) + D[(j * w + i + 1) * 3 + k] * u) * (1 - v) + (D[((j + 1) * w + i) * 3 + k] * (1 - u) + D[((j + 1) * w + i + 1) * 3 + k] * u) * v;
  return o;
}

/** metres on a floor <-> pixels of its picture */
export function mapper(house, plan, floor) {
  const s = house.metresPerUnit, f = plan.floors[floor.index], pt = (g, p) => (typeof p === 'string' ? g.points[p] : p);
  const r0 = pt(plan.floors[0], plan.floors[0].align) || [0, 0], al = floor.index ? pt(f, f.align) || r0 : r0;
  const off = [al[0] - r0[0] + house.origin[0], al[1] - r0[1] + house.origin[1]];
  return { toPx: (p) => [p[0] / s + off[0], p[1] / s + off[1]], toM: (q) => [(q[0] - off[0]) * s, (q[1] - off[1]) * s], s };
}

/** For each step across a line: at what share of the places along it does the picture change there?
 *  A real wall face scores near 1 even when the rooms beside it have different colours. */
function faceVotes(pic, at, along, half, step) {
  const n = Math.round((2 * half) / step) + 1, V = new Float32Array(n);
  for (const t of along) {
    const c = []; for (let i = 0; i < n; i++) c.push(sample(pic, ...at(t, -half + i * step)));
    for (let i = 1; i < n - 1; i++) {
      const g = cdist(c[i + 1], c[i - 1]); if (g < 14) continue;
      const l = i > 1 ? cdist(c[i], c[i - 2]) : 0, r = i < n - 2 ? cdist(c[i + 2], c[i]) : 0;
      if (g >= l && g >= r) V[i]++;
    }
  }
  const w = Math.max(1, Math.round(1.2 / step)), S = [];
  for (let i = 0; i < n; i++) { let s = 0, m = 0; for (let k = -w; k <= w; k++) if (V[i + k]) { s += V[i + k]; m += V[i + k] * k; } S.push({ u: -half + (i + (s ? m / s : 0)) * step, g: Math.min(1, s / along.length) }); }
  return S.filter((p, i) => p.g > 0.4 && p.g >= (S[i - 1]?.g || 0) && p.g >= (S[i + 1]?.g || 0)).filter((p, i, A) => !i || p.u - A[i - 1].u > 0.3);
}
function edges(P) {
  const g = P.map((_, i) => (i < 1 || i > P.length - 2 ? 0 : cdist(P[i + 1].c, P[i - 1].c)));
  return P.map((p, i) => ({ u: p.u, g: g[i] >= (g[i - 1] || 0) && g[i] > (g[i + 1] || 0) ? g[i] : 0, raw: g[i] })).filter((e) => e.g > 0);
}

export function traceFloor(pic, house, plan, floor) {
  const m = mapper(house, plan, floor), s = m.s, walls = [];
  for (const w of floor.walls) {
    const a = m.toPx(w.a), L = w.L / s, t = w.t / s, d = w.d, n = w.n, reach = t / 2 + Math.max(0.16 / s, t * 0.5, 4);
    const at = (x, u) => [a[0] + d[0] * x + n[0] * u, a[1] + d[1] * x + n[1] * u];
    const solid = []; // where the wall should be plain wall, away from corners
    const inset = Math.min(L * 0.12, 0.2 / s), others = floor.walls.filter((o) => o !== w);
    const joined = (x) => { const c = add(w.a, w.d, x * s); return others.some((o) => [1, -1].some((k) => segDistance(add(c, n, k * (w.t / 2 + 0.03)), o.a, o.b).d < o.t / 2 + 0.02)); };
    for (const p of wallPieces(w)) if (!p.of) for (let x = Math.max(p.t0 / s, 0) + inset; x <= Math.min(p.t1 / s, L) - inset; x += Math.max(1, L / 160)) if (!joined(x)) solid.push(x);
    const r = { w, a, L, t, at, ok: false, checked: false, strength: 0, shift: 0, thick: t };
    walls.push(r);
    if (w.kind === 'glass' || w.kind === 'railing' || solid.length < 4) continue;
    r.checked = true; r.solid = solid;
    const fit = (xs) => {
      const E = faceVotes(pic, at, xs, reach, Math.min(0.5, t / 12));
      let best = null;
      for (const p of E) for (const q of E) {
        const th = q.u - p.u; if (th < t * 0.5 || th > t * 1.8 || p.g < 0.45 || q.g < 0.45) continue;
        const score = Math.min(p.g, q.g) + 0.3 * (p.g + q.g) - (0.7 * Math.abs((p.u + q.u) / 2)) / reach - (0.5 * Math.abs(th - t)) / t;
        if (!best || score > best.score) best = { score, u0: p.u, u1: q.u, g: Math.min(p.g, q.g) };
      }
      return best;
    };
    const all = fit(solid);
    if (!all) continue;
    r.ok = true; r.strength = all.g; r.shift = (all.u0 + all.u1) / 2; r.thick = all.u1 - all.u0;
    const mid = (solid[0] + solid[solid.length - 1]) / 2, h1 = solid.filter((x) => x < mid), h2 = solid.filter((x) => x >= mid);
    if (L * s > 1.2 && h1.length > 8 && h2.length > 8) {
      const p = fit(h1), q = fit(h2);
      if (p && q && Math.abs(p.u1 - p.u0 - r.thick) < r.thick * 0.3 && Math.abs(q.u1 - q.u0 - r.thick) < r.thick * 0.3) {
        r.line = [{ x: median(h1), u: (p.u0 + p.u1) / 2 }, { x: median(h2), u: (q.u0 + q.u1) / 2 }];
      }
    }
  }
  // the colour walls are drawn in, and the colour of plain floor
  const inside = [], ground = [];
  for (const r of walls) if (r.ok) for (const x of r.solid) for (const k of [-0.22, 0, 0.22]) inside.push(sample(pic, ...r.at(x, r.shift + k * r.thick)));
  for (const q of floor.rooms) for (let i = 0; i < 60; i++) {
    const a = q.clear[i % q.clear.length], p = add(a, sub(q.spot, a), 0.15 + 0.8 * ((i * 0.381966) % 1)); ground.push(sample(pic, ...m.toPx(p)));
  }
  const wallColour = med3(inside), floorColour = med3(ground), contrast = cdist(wallColour, floorColour);
  const filled = inside.length > 20 && contrast > 45, near = contrast * 0.45;
  const isWall = (c) => cdist(c, wallColour) < near;
  const openings = [];
  if (filled) for (const r of walls) if (r.ok || r.w.kind === 'outer') for (const o of r.w.openings) {
    const wallish = (x) => { let k = 0; for (const u of [-0.25, 0, 0.25]) if (isWall(sample(pic, ...r.at(x, r.shift + u * r.thick)))) k++; return k >= 2; };
    // A door lining is often drawn in the wall's own colour, but it is thinner than the wall. When the colour
    // fills the whole thickness only a few centimetres further on, that is where the wall really starts.
    const full = (x) => { let k = 0; for (let i = -3; i <= 3; i++) if (isWall(sample(pic, ...r.at(x, r.shift + i * 0.135 * r.thick)))) k++; return k >= 6; };
    const c = o.tc / s, span = (dir, test) => {
      const lim = o.width / s / 2 + 0.45 / s, need = Math.max(3, r.thick * 0.3); let run = 0;
      for (let x = o.width / s * 0.2; x < lim; x++) { if (test(c + dir * x)) { if (++run >= need) return x - run + 1; } else run = 0; }
      return null;
    };
    const edge = (dir) => { const a = span(dir, wallish), b = o.type === 'window' ? null : span(dir, full); return a !== null && b !== null && b > a && (b - a) * s < 0.1 ? b : a; };
    const lo = edge(-1), hi = edge(1);
    let covered = 0; for (let i = 0; i <= 20; i++) if (wallish(o.t0 / s + (o.width / s) * (0.1 + 0.04 * i))) covered++;
    openings.push({ o, r, t0: lo === null ? null : c - lo, t1: hi === null ? null : c + hi, covered: covered / 21 });
  }
  return { walls, openings, wallColour, floorColour, filled, isWall, map: m };
}

/** Wall-coloured shapes in the picture that no wall, column or fixed item explains. */
export function missingWalls(pic, floor, tr) {
  if (!tr.filled) return [];
  const { map: m, isWall } = tr, s = m.s, P = floor.walls.flatMap((w) => [m.toPx(w.a), m.toPx(w.b)]);
  const x0 = Math.max(0, Math.floor(Math.min(...P.map((p) => p[0])) - 0.15 / s)), x1 = Math.min(pic.w, Math.ceil(Math.max(...P.map((p) => p[0])) + 0.15 / s));
  const y0 = Math.max(0, Math.floor(Math.min(...P.map((p) => p[1])) - 0.15 / s)), y1 = Math.min(pic.h, Math.ceil(Math.max(...P.map((p) => p[1])) + 0.15 / s));
  const W = x1 - x0, H = y1 - y0, I = new Int32Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { const q = ((y + y0) * pic.w + x + x0) * 3; row += isWall([pic.data[q], pic.data[q + 1], pic.data[q + 2]]) ? 1 : 0; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
  const thin = Math.min(...floor.walls.filter((w) => w.kind === 'inner' || w.kind === 'outer').map((w) => w.t / s)), r = Math.max(1, Math.round(thin * 0.33));
  const known = [];
  for (const w of floor.walls) known.push({ c: add(w.a, w.d, w.L / 2), u: w.d, hw: w.L / 2 + w.t, hd: w.t * 0.9 + 0.05 });
  for (const x of floor.fixed) if (x.c) known.push({ c: x.c, u: [Math.cos(x.angle), Math.sin(x.angle)], hw: x.w / 2 + 0.12, hd: x.d / 2 + 0.12 });
  const mark = new Uint8Array(W * H);
  for (let y = r; y < H - r; y++) for (let x = r; x < W - r; x++) {
    const n = I[(y + r + 1) * (W + 1) + x + r + 1] - I[(y - r) * (W + 1) + x + r + 1] - I[(y + r + 1) * (W + 1) + x - r] + I[(y - r) * (W + 1) + x - r];
    if (n < (2 * r + 1) ** 2 * 0.97) continue;
    const p = m.toM([x + x0, y + y0]);
    if (!known.some((k) => { const q = sub(p, k.c); return Math.abs(dot(q, k.u)) < k.hw && Math.abs(q[0] * -k.u[1] + q[1] * k.u[0]) < k.hd; })) mark[y * W + x] = 1;
  }
  const out = [], stack = [];
  for (let k = 0; k < mark.length; k++) if (mark[k] === 1) {
    let a = Infinity, b = Infinity, c = -1, d = -1, n = 0; stack.push(k); mark[k] = 2;
    while (stack.length) {
      const q = stack.pop(), x = q % W, y = (q - x) / W; n++; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const e = x + i, f = y + j; if (e >= 0 && f >= 0 && e < W && f < H && mark[f * W + e] === 1) { mark[f * W + e] = 2; stack.push(f * W + e); } }
    }
    const size = Math.max(c - a, d - b) * s; if (size > 0.3) out.push({ box: [a + x0, b + y0, c + x0, d + y0], size });
  }
  return out.sort((p, q) => q.size - p.size).slice(0, 12);
}

/** Dark/light runs along a line: lets the assistant read wall faces to the pixel. */
export function measureLine(pic, a, b) {
  const L = dist(a, b), n = Math.max(2, Math.round(L * 2)), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], nn = [-d[1], d[0]], P = [];
  for (let i = 0; i <= n; i++) { const x = (i / n) * L; P.push({ u: x, c: med3([-2, -1, 0, 1, 2].map((k) => sample(pic, a[0] + d[0] * x + nn[0] * k, a[1] + d[1] * x + nn[1] * k))) }); }
  const E = edges(P).filter((e) => e.g > 30), runs = []; let last = 0;
  for (const e of [...E, { u: L }]) {
    if (e.u - last > 0.8) {
      const c = med3(P.filter((p) => p.u > last + 0.3 && p.u < e.u - 0.3).map((p) => p.c).concat([P[Math.min(n, Math.round(last + e.u))].c]));
      runs.push({ from: last, to: e.u, colour: c, p: [a[0] + d[0] * last, a[1] + d[1] * last], q: [a[0] + d[0] * e.u, a[1] + d[1] * e.u] });
    }
    last = e.u;
  }
  return runs;
}

/** Moves walls onto the lines in the picture. Returns the changed plan and a list of every move. */
export function snapPlan(pic, house, plan, index, limit = 0.3) {
  const floor = house.floors[index], tr = traceFloor(pic, house, plan, floor), f = plan.floors[index], s = tr.map.s, log = [];
  // plans use two or three wall thicknesses: group what was measured
  const good = tr.walls.filter((r) => r.ok), groups = [];
  for (const r of [...good].sort((a, b) => a.thick - b.thick)) { const g = groups[groups.length - 1]; if (g && r.thick < g[0].thick * 1.04 + 0.8) g.push(r); else groups.push([r]); }
  for (const g of groups) { const t = median(g.map((r) => r.thick)); for (const r of g) r.newThick = t; }
  for (const r of good) {
    const w = f.walls.find((x) => x.id === r.w.id), v = Math.round(r.newThick * 10) / 10;
    if (Math.abs(v - w.thickness) > Math.max(1, w.thickness * 0.08)) { log.push(`wall ${w.id}: thickness ${w.thickness} -> ${v}`); w.thickness = v; }
  }
  // every wall that was found gives one or two points its centre line must pass through
  const lines = new Map();
  for (const r of good) {
    const L = r.line || [{ x: r.L * 0.25, u: r.shift }, { x: r.L * 0.75, u: r.shift }], p = r.at(L[0].x, L[0].u), q = r.at(L[1].x, L[1].u), l = dist(p, q), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    const along = Math.abs(dot(d, r.w.d)); if (along < 0.998) continue; // do not swing a wall round
    // straight and level walls stay straight and level
    if (Math.abs(r.w.d[0]) < 0.006 || Math.abs(r.w.d[1]) < 0.006) { const c = r.at(r.L / 2, r.shift); lines.set(r.w.id, { p: c, n: r.w.n, d: r.w.d }); } else lines.set(r.w.id, { p, n: [-d[1], d[0]], d });
  }
  const pt = (p) => (typeof p === 'string' ? f.points[p] : p), key = (p) => (typeof p === 'string' ? p : p.map((x) => Math.round(x * 10) / 10).join(',')), moved = new Map();
  const solve = (ref) => {
    const k = key(ref); if (moved.has(k)) return moved.get(k);
    const p = pt(ref), here = f.walls.filter((w) => key(w.a) === k || key(w.b) === k); let A = [0.02, 0, 0.02], b = [0, 0];
    const dirOf = (w) => { const d = sub(pt(w.b), pt(w.a)), l = Math.hypot(...d); return [d[0] / l, d[1] / l]; };
    for (const u of here) for (const v of here) if (u.id < v.id && lines.has(u.id) && lines.has(v.id) && Math.abs(cross(dirOf(u), dirOf(v))) < 0.05) {
      const step = Math.abs(dot(sub(lines.get(u.id).p, lines.get(v.id).p), lines.get(u.id).n));
      if (step > Math.max(2, 0.03 / s)) log.push(`walls ${u.id} and ${v.id} run in line but their centres are ${step.toFixed(1)} px apart: give each its own point instead of sharing ${k}`);
    }
    for (const w of f.walls) {
      const l = lines.get(w.id); if (!l) continue;
      const wa = pt(w.a), wb = pt(w.b), L = dist(wa, wb), d = [(wb[0] - wa[0]) / L, (wb[1] - wa[1]) / L], rel = sub(p, wa), t = dot(rel, d), u = Math.abs(rel[0] * -d[1] + rel[1] * d[0]);
      if (t < -w.thickness * 0.6 || t > L + w.thickness * 0.6 || u > w.thickness * 0.6) continue;
      // a wall that only passes by must not drag the end of a wall that runs alongside it
      if (here.length && !here.includes(w) && here.some((h) => Math.abs(cross(dirOf(h), d)) < 0.3)) continue;
      const c = dot(sub(l.p, p), l.n); A = [A[0] + l.n[0] ** 2, A[1] + l.n[0] * l.n[1], A[2] + l.n[1] ** 2]; b = [b[0] + l.n[0] * c, b[1] + l.n[1] * c];
    }
    const D = A[0] * A[2] - A[1] ** 2, dx = (A[2] * b[0] - A[1] * b[1]) / D, dy = (A[0] * b[1] - A[1] * b[0]) / D, far = Math.hypot(dx, dy);
    const q = far * s > limit ? [...p] : [Math.round((p[0] + dx) * 10) / 10, Math.round((p[1] + dy) * 10) / 10];
    if (far * s > limit) log.push(`point ${k}: the nearest line is ${(far * s).toFixed(2)} m away, too far to move by itself. Look there.`);
    else if (far > 1.5) log.push(`point ${k}: [${p.map((v) => Math.round(v * 10) / 10)}] -> [${q}]`);
    moved.set(k, q); return q;
  };
  const jobs = [];
  for (const w of f.walls) for (const e of ['a', 'b']) { const q = solve(w[e]); if (typeof w[e] !== 'string') jobs.push(() => { w[e] = q; }); }
  for (const r of f.rooms || []) r.polygon.forEach((p, i) => { const q = solve(p); if (typeof p !== 'string') jobs.push(() => { r.polygon[i] = q; }); });
  const old = f.walls.map((w) => ({ w, a: [...pt(w.a)], b: [...pt(w.b)] }));
  if (f.points) for (const k of Object.keys(f.points)) if (moved.has(k)) jobs.push(() => { f.points[k] = moved.get(k); });
  jobs.forEach((j) => j());
  // openings follow their wall, and take the width of the gap in the picture when that is clear
  for (const o of f.openings || []) {
    const w = old.find((x) => x.w.id === o.wall); if (!w) continue;
    const e = tr.openings.find((x) => x.o.id === o.id), a = pt(w.w.a), b = pt(w.w.b), L = dist(a, b), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let t = dot(sub(pt(o.at), a), d), width = o.width;
    if (e && e.t0 !== null && e.t1 !== null && e.covered < 0.3) {
      const nw = e.t1 - e.t0, nt = (e.t0 + e.t1) / 2, base = dot(sub(w.a, a), d);
      if (Math.abs(nw - width) > Math.max(3, width * 0.08) && Math.abs(nw - width) * s < 0.3 && nw > width * 0.6) { log.push(`${o.type} ${o.id}: width ${Math.round(width * 10) / 10} -> ${Math.round(nw * 10) / 10}`); width = nw; t = nt + base; }
    }
    const p = add(a, d, t); o.at = p.map((v) => Math.round(v * 10) / 10); o.width = Math.round(width * 10) / 10;
  }
  return { log, found: good.length, checked: tr.walls.filter((r) => r.checked).length };
}
