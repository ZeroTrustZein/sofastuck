// Shared by the command line tools and the web page, so the home that `check`
// approves is exactly the home a visitor walks through. No dependencies.
// Plan axes: x to the right, z down the picture. Height is y. Metres everywhere
// after resolve().

export const EPS = 1e-6;
const UNIT = { m: 1, cm: 0.01, mm: 0.001, ft: 0.3048, in: 0.0254 };
export const DEFAULTS = { ceiling: 2.7, door: 2.1, sill: 0.9, head: 2.1, slab: 0.3 };
export const OUTDOOR = new Set(['terrace', 'balcony', 'deck', 'porch', 'garden', 'patio']);
export const WALL_KINDS = ['outer', 'inner', 'glass', 'railing'];

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const len = (a) => Math.hypot(a[0], a[1]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** "36'-0\"", "13' 3 1/2\"", "3.45 m", "345 cm", 3.45 -> metres. null when unreadable. */
export function parseLength(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase().replace(/[’′]/g, "'").replace(/[”″]|''/g, '"').replace(',', '.');
  const frac = (whole, f) => {
    let x = parseFloat(whole || '0');
    if (f) { const [n, d] = f.split('/'); x += +n / +d; }
    return x;
  };
  let m = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)\s*-?\s*(?:(\d+(?:\.\d+)?)?(?:\s*-?\s*(\d+\/\d+))?\s*(?:"|in|inches)?)?$/);
  if (m) return parseFloat(m[1]) * 0.3048 + frac(m[2], m[3]) * 0.0254;
  m = s.match(/^(\d+(?:\.\d+)?)?(?:\s*-?\s*(\d+\/\d+))?\s*(?:"|in|inches)$/);
  if (m && (m[1] || m[2])) return frac(m[1], m[2]) * 0.0254;
  m = s.match(/^(\d+(?:\.\d+)?)\s*(m|cm|mm)?$/);
  if (m) return parseFloat(m[1]) * UNIT[m[2] || 'm'];
  return null;
}

/** "18.4 m2", "198 sq ft", 18.4 -> square metres. null when unreadable. */
export function parseArea(v) {
  if (typeof v === 'number') return v;
  const m = String(v).toLowerCase().replace(',', '.').match(/^\s*(\d+(?:\.\d+)?)\s*(m2|m²|sqm|sq m|sq ?ft|ft2|ft²|sq\. ?ft\.?)?\s*$/);
  if (!m) return null;
  return parseFloat(m[1]) * (m[2] && /ft/.test(m[2]) ? 0.09290304 : 1);
}

/** Scale from plan.json, with how well its references agree. Never invents one. */
export function readScale(plan) {
  if (plan.units !== 'px') {
    const u = UNIT[plan.units];
    if (!u) return { error: `units must be px, m, cm, mm, ft or in, not "${plan.units}"` };
    return { value: u, spread: 0, refs: [], source: 'units' };
  }
  const sc = plan.scale || {};
  const refs = [];
  for (const r of sc.references || []) {
    const m = parseLength(r.length);
    if (!m || !r.a || !r.b) return { error: `scale reference "${r.label || r.length}" needs a, b and a readable length` };
    const px = dist(r.a, r.b);
    if (px < 2) return { error: `scale reference "${r.label || r.length}" has both ends in one place` };
    refs.push({ label: r.label || String(r.length), metres: m, px, value: m / px, floor: r.floor });
  }
  if (!refs.length) return { error: 'scale.references is empty: give at least one length measured on the picture' };
  // least squares through the origin: long dimensions count for more than short ones
  const value = refs.reduce((s, r) => s + r.metres * r.px, 0) / refs.reduce((s, r) => s + r.px * r.px, 0);
  let spread = 0;
  for (const r of refs) { r.off = (value * r.px - r.metres) / r.metres; spread = Math.max(spread, Math.abs(r.off)); }
  return { value, spread, refs, source: sc.source || 'printed-dimensions' };
}

export function polygonArea(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) s += cross(p[i], p[(i + 1) % p.length]);
  return s / 2;
}
export function centroid(p) {
  let a = 0, x = 0, y = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length], c = cross(p[i], q);
    a += c; x += (p[i][0] + q[0]) * c; y += (p[i][1] + q[1]) * c;
  }
  return Math.abs(a) < EPS ? [...p[0]] : [x / (3 * a), y / (3 * a)];
}
export function inPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) &&
      pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
export function segDistance(p, a, b) {
  const d = sub(b, a), l2 = dot(d, d);
  const t = l2 < EPS ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), d) / l2));
  return { d: dist(p, add(a, d, t)), t };
}
export function polyDistance(p, poly) {
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) m = Math.min(m, segDistance(p, poly[i], poly[(i + 1) % poly.length]).d);
  return m;
}
/** A good spot for a label or a visitor: the inside point farthest from every edge. */
export function innerPoint(poly, extra = () => 0) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const c = centroid(poly);
  let best = null, bd = -Infinity;
  const n = 28;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const p = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * j) / n];
    if (!inPolygon(p, poly)) continue;
    const d = Math.min(polyDistance(p, poly), 1.6) - 0.04 * dist(p, c) + extra(p);
    if (d > bd) { bd = d; best = p; }
  }
  return best || c;
}
export function lineHit(p, d, q, e) {
  const c = cross(d, e);
  if (Math.abs(c) < 1e-9) return null;
  return add(p, d, cross(sub(q, p), e) / c);
}
export function rectCorners(c, w, d, angle = 0) {
  const u = [Math.cos(angle), Math.sin(angle)], v = [-u[1], u[0]];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(c, u, (i * w) / 2), v, (j * d) / 2));
}

/** plan.json -> the home in metres. Assumes check() has passed; stays calm when it has not. */
export function resolve(plan) {
  const scale = readScale(plan);
  const s = scale.value || 0.01;
  const H = { ...DEFAULTS, ...(plan.heights || {}) };
  const f0 = plan.floors[0];
  const pt = (f, p) => (typeof p === 'string' ? (f.points || {})[p] : p);
  const ref0 = pt(f0, f0.align) || [0, 0];
  let ox = Infinity, oy = Infinity;
  for (const w of f0.walls || []) for (const e of ['a', 'b']) {
    const p = pt(f0, w[e]);
    if (p) { ox = Math.min(ox, p[0]); oy = Math.min(oy, p[1]); }
  }
  if (!Number.isFinite(ox)) { ox = 0; oy = 0; }
  let y = 0;
  const floors = plan.floors.map((f, index) => {
    const al = index ? pt(f, f.align) || ref0 : ref0;
    const P = (p) => { const q = pt(f, p) || [NaN, NaN]; return [(q[0] - al[0] + ref0[0] - ox) * s, (q[1] - al[1] + ref0[1] - oy) * s]; };
    const ceiling = f.ceiling || H.ceiling;
    const walls = (f.walls || []).map((w) => {
      const a = P(w.a), b = P(w.b), L = dist(a, b) || EPS, d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      const kind = w.kind || 'inner';
      return { id: w.id, a, b, L, d, n: [-d[1], d[0]], t: w.thickness * s, kind, h: w.height || (kind === 'railing' ? 1.0 : ceiling), openings: [] };
    });
    const rooms = (f.rooms || []).map((r) => ({
      id: r.id, name: r.name || r.id, type: r.type || 'room', add: r.add || 'usual', polygon: (r.polygon || []).map(P), printed: r.printed, floor: index,
    }));
    const byId = new Map(walls.map((w) => [w.id, w]));
    for (const o of f.openings || []) {
      const w = byId.get(o.wall);
      if (!w) continue;
      const at = P(o.at), rel = sub(at, w.a), tc = dot(rel, w.d), width = o.width * s;
      const op = {
        id: o.id, type: o.type, wall: w.id, floor: index, at: add(w.a, w.d, tc), off: Math.abs(dot(rel, w.n)), tc, width,
        t0: tc - width / 2, t1: tc + width / 2,
        y0: o.type === 'window' ? (o.sill ?? H.sill) : 0,
        y1: Math.min(w.h, o.head ?? (o.type === 'window' ? H.head : o.type === 'door' ? H.door : Math.min(ceiling - 0.25, 2.3))),
        style: o.style || (o.type === 'door' ? 'hinged' : 'plain'), entrance: !!o.entrance, glazed: !!o.glazed,
      };
      const side = (k) => rooms.find((r) => inPolygon(add(op.at, w.n, k * (w.t / 2 + 0.12)), r.polygon)) || null;
      op.sides = [side(1)?.id || null, side(-1)?.id || null];
      if (o.type === 'door') {
        op.hingeAtStart = o.hinge ? dot(sub(P(o.hinge), w.a), w.d) < tc : null;
        const into = o.opens_into === 'outside' ? null : o.opens_into;
        op.swing = o.opens_into === undefined ? 0 : op.sides[0] === into ? 1 : op.sides[1] === into ? -1 : 0;
        // a double door: how wide the two leaves are, seen along the wall. The main one hangs at the hinge.
        if (op.style === 'double') { const main = o.main_leaf ? o.main_leaf * s : width / 2; op.main = op.hingeAtStart === false ? 1 : 0; op.leaves = op.main ? [width - main, main] : [main, width - main]; }
      }
      w.openings.push(op);
    }
    for (const w of walls) w.openings.sort((p, q) => p.t0 - q.t0);
    const fixed = (f.fixed || []).map((x, i) => {
      const o = { id: x.id || `${x.type}${i + 1}`, type: x.type, floor: index, angle: ((x.angle || 0) * Math.PI) / 180, height: x.height, loose: !!x.loose };
      if (x.box) {
        const a = P([x.box[0], x.box[1]]), b = P([x.box[2], x.box[3]]);
        o.c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; o.w = Math.abs(b[0] - a[0]); o.d = Math.abs(b[1] - a[1]);
      }
      if (x.path) {
        o.path = x.path.map(P); o.width = x.width * s; o.to = x.to_floor; o.steps = x.steps; o.turn = x.turn || 'landing';
      }
      if (x.faces) o.faces = x.faces;
      return o;
    });
    const out = { index, id: f.id || `floor${index}`, name: f.name || `Floor ${index + 1}`, y, ceiling, walls, rooms, fixed, slab: H.slab,
      paper: [(al[0] - ref0[0]) * s, (al[1] - ref0[1]) * s], image: f.image || plan.image };
    y += ceiling + H.slab;
    joinWalls(out);
    for (const r of rooms) { r.clear = clearPolygon(out, r); r.area = Math.abs(polygonArea(r.clear)); r.spot = innerPoint(r.clear); }
    return out;
  });
  for (const f of floors) for (const x of f.fixed) if (x.type === 'stairs' && x.path) {
    const up = floors.find((g) => g.id === x.to);
    // a stair to a floor that is not in the plan is drawn all the same and climbs out of view
    x.toIndex = up ? up.index : -1; x.rise = up ? up.y - f.y : f.ceiling + f.slab;
    x.cum = [0]; for (let i = 1; i < x.path.length; i++) x.cum.push(x.cum[i - 1] + dist(x.path[i - 1], x.path[i]));
    x.length = x.cum[x.cum.length - 1];
    // the first steps have enough headroom, so the floor above reaches over them
    Object.assign(x, stairLayout(x));
    x.clear = Math.max(0, Math.min(stairAlong(x, f.ceiling - 2.02) / x.length, (x.cum[1] - 0.3) / x.length));
  }
  const all = floors.flatMap((f) => f.walls.flatMap((w) => [w.a, w.b]));
  const b = all.length ? [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))] : [0, 0, 1, 1];
  return { title: plan.title || 'Home', scale, metresPerUnit: s, origin: [ox, oy], bounds: b, floors, heights: H,
    assumptions: plan.assumptions || [], unsure: plan.unsure || [] };
}

/** The steps of a stair, and how high you stand at each point along it. A turn is a flat
 *  landing, or three winders when "turn" is "winders". */
export function stairLayout(st) {
  const h = st.width / 2, n = st.steps || Math.max(3, Math.round(st.rise / 0.18)), rise = st.rise / n, per = st.turn === 'winders' ? 3 : 1, turns = [];
  const dir = (i) => { const d = sub(st.path[i], st.path[i - 1]), l = len(d) || 1; return [d[0] / l, d[1] / l]; };
  for (let i = 1; i < st.path.length - 1; i++) if (Math.abs(cross(dir(i), dir(i + 1))) > 0.5) turns.push(i);
  const parts = []; let s = 0;
  for (const i of turns) { parts.push({ a: s, b: Math.max(s, st.cum[i] - h) }, { turn: i, a: Math.max(s, st.cum[i] - h), b: Math.min(st.length, st.cum[i] + h) }); s = Math.min(st.length, st.cum[i] + h); }
  parts.push({ a: s, b: st.length });
  const flights = parts.filter((p) => !p.turn), total = flights.reduce((q, p) => q + p.b - p.a, 0) || 1; let left = Math.max(0, n - turns.length * per), length = total;
  for (const p of flights) { p.n = p === flights[flights.length - 1] ? left : Math.min(left, Math.round((left * (p.b - p.a)) / (length || 1))); left -= p.n; length -= p.b - p.a; }
  const treads = [], profile = [[0, 0]]; let k = 0;
  parts.forEach((p, q) => {
    if (!p.turn) {
      const run = (p.b - p.a) / (p.n || 1);
      for (let i = 0; i < p.n; i++) { const m = p.a + (i + 0.5) * run; let j = 1; while (j < st.cum.length - 1 && st.cum[j] < m) j++; const d = dir(j); k++; treads.push({ c: add(st.path[j - 1], d, m - st.cum[j - 1]), angle: Math.atan2(d[1], d[0]), run, width: st.width, y: k * rise, rise }); }
      if (p.b > p.a) profile.push([p.b, (k + (parts[q + 1]?.turn && per === 1 ? 1 : 0)) * rise]);
      return;
    }
    const c = st.path[p.turn], d1 = dir(p.turn), d2 = dir(p.turn + 1), at = (x, z) => add(add(c, d1, x * h), d2, z * h), I = at(-1, 1), A = at(-1, -1), O = at(1, -1), B = at(1, 1), t = 2 * Math.tan(Math.PI / 6);
    for (const poly of per === 1 ? [[A, O, B, I]] : [[I, A, at(-1 + t, -1)], [I, at(-1 + t, -1), O, at(1, 1 - t)], [I, at(1, 1 - t), B]]) { k++; treads.push({ c, angle: Math.atan2(d1[1], d1[0]), run: st.width, width: st.width, y: k * rise, rise, poly }); }
    profile.push([p.b, k * rise]);
  });
  return { treads, profile };
}
/** Height above the lower floor at a distance along the stair, and the other way round. */
export function stairHeight(st, s) { const P = st.profile; for (let i = 1; i < P.length; i++) if (s <= P[i][0]) { const [a, b] = [P[i - 1], P[i]]; return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0] || 1); } return P[P.length - 1][1]; }
export function stairAlong(st, y) { const P = st.profile; for (let i = 1; i < P.length; i++) if (y < P[i][1]) { const [a, b] = [P[i - 1], P[i]]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1); } return st.length; }

/** Rounds the home to millimetres for the page, then works every joint out again from the rounded
 *  numbers. Rounding the joints themselves would leave hairline gaps between walls. */
export function tidy(exact) {
  const house = JSON.parse(JSON.stringify(exact, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : k === 'nodes' ? undefined : v)));
  house.metresPerUnit = exact.metresPerUnit; house.scale = exact.scale; house.origin = exact.origin;
  for (const f of house.floors) {
    for (const w of f.walls) { w.L = dist(w.a, w.b) || EPS; w.d = [(w.b[0] - w.a[0]) / w.L, (w.b[1] - w.a[1]) / w.L]; w.n = [-w.d[1], w.d[0]]; for (const o of w.openings) { o.tc = (o.t0 + o.t1) / 2; o.at = add(w.a, w.d, o.tc); } }
    joinWalls(f); delete f.nodes;
  }
  return house;
}

/** Work out where each wall's two faces start and stop so corners meet cleanly at any angle. */
export function joinWalls(floor) {
  const ends = [];
  for (const w of floor.walls) {
    w.s = { L0: 0, R0: 0, L1: w.L, R1: w.L, joined0: false, joined1: false }; // L = +n side, R = -n side
    ends.push({ w, end: 0, p: w.a, d: w.d }, { w, end: 1, p: w.b, d: [-w.d[0], -w.d[1]] });
  }
  const low = (w) => w.kind === 'railing';
  const used = new Set();
  floor.nodes = [];
  for (const e of ends) {
    if (used.has(e)) continue;
    const g = ends.filter((o) => !used.has(o) && low(o.w) === low(e.w) && dist(o.p, e.p) <= Math.max(o.w.t, e.w.t) * 0.55 + 0.01);
    g.forEach((o) => used.add(o));
    floor.nodes.push({ p: e.p, ends: g });
    if (g.length < 2) { butt(e); continue; }
    g.forEach((o) => { o.ang = Math.atan2(o.d[1], o.d[0]); });
    g.sort((p, q) => p.ang - q.ang);
    const maxT = Math.max(...g.map((o) => o.w.t));
    for (let i = 0; i < g.length; i++) {
      const A = g[i], B = g[(i + 1) % g.length];
      // the corner between A and the next wall round: A's far side meets B's near side
      const nA = [-A.d[1], A.d[0]], nB = [-B.d[1], B.d[0]];
      const pa = add(A.p, nA, A.w.t / 2), pb = add(B.p, nB, -B.w.t / 2);
      let q = Math.abs(cross(A.d, B.d)) < 0.02 ? null : lineHit(pa, A.d, pb, B.d);
      if (q && dist(q, A.p) > maxT * 4) q = null;
      set(A, +1, q ? dot(sub(q, A.p), A.d) : 0);
      set(B, -1, q ? dot(sub(q, B.p), B.d) : 0);
    }
  }
  // A wall that ends against the side of another one runs on to that wall's middle, so that no gap stays
  // when the drawing stops a little short or the two meet at an angle.
  function butt(E) {
    let best = null;
    for (const o of floor.walls) {
      if (o === E.w || low(o) !== low(E.w) || Math.abs(cross(E.d, o.d)) < 0.2) continue;
      const q = segDistance(E.p, o.a, o.b); if (q.d <= o.t / 2 + Math.max(0.02, E.w.t * 0.25) + 0.005 && (!best || q.d < best.d)) best = { d: q.d, o };
    }
    if (!best) return; const n = [-E.d[1], E.d[0]], far = best.o.t + E.w.t + 0.05;
    for (const side of [1, -1]) { const q = lineHit(add(E.p, n, (side * E.w.t) / 2), E.d, best.o.a, best.o.d), out = q ? dot(sub(q, E.p), E.d) : 0; set(E, side, Math.abs(out) < far ? out : 0); }
  }
  // out = distance from the wall end into the wall; side is relative to the outgoing direction
  function set(E, side, out) {
    const s = E.w.s;
    if (E.end === 0) { s[side > 0 ? 'L0' : 'R0'] = dot(sub(E.p, E.w.a), E.w.d) + out; s.joined0 = true; }
    else { s[side > 0 ? 'R1' : 'L1'] = E.w.L - out; s.joined1 = true; }
  }
}
export const facePoint = (w, side, t) => add(add(w.a, w.d, t), w.n, (side * w.t) / 2);
export function wallOutline(w) {
  const s = w.s;
  return [facePoint(w, 1, s.L0), facePoint(w, 1, s.L1), w.b, facePoint(w, -1, s.R1), facePoint(w, -1, s.R0), w.a];
}
/** Upright solid pieces of a wall: t range along it, y range up it. */
export function wallPieces(w) {
  const out = [];
  const full = (t0, t1) => { if (t1 - t0 > 1e-4) out.push({ t0, t1, y0: 0, y1: w.h }); };
  let t = Math.min(0, w.s ? Math.min(w.s.L0, w.s.R0) : 0);
  const end = Math.max(w.L, w.s ? Math.max(w.s.L1, w.s.R1) : w.L);
  for (const o of w.openings) {
    full(t, o.t0);
    if (o.y0 > 1e-3) out.push({ t0: o.t0, t1: o.t1, y0: 0, y1: o.y0, of: o.id });
    if (w.h - o.y1 > 1e-3) out.push({ t0: o.t0, t1: o.t1, y0: o.y1, y1: w.h, of: o.id });
    t = Math.max(t, o.t1);
  }
  full(t, end);
  return out;
}
/** Which wall (if any) runs along the room edge p-q. */
export function edgeWall(floor, p, q, slack = 0.06) {
  let best = null, score = 0;
  for (const w of floor.walls) {
    let hit = 0;
    for (let i = 1; i < 12; i++) if (segDistance(lerp(p, q, i / 12), w.a, w.b).d <= w.t / 2 + slack) hit++;
    const par = Math.abs(dot(w.d, sub(q, p))) / (dist(p, q) || 1);
    if (par > 0.95 && hit > score) { score = hit; best = w; }
  }
  return score >= 4 ? best : null;
}
/** The room as you could measure it with a tape: polygon pulled in to the wall faces. */
export function clearPolygon(floor, room) {
  let P = room.polygon;
  if (P.length < 3) return P;
  if (polygonArea(P) < 0) P = [...P].reverse();
  const n = P.length, lines = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], L = dist(a, b) || EPS, d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], inn = [-d[1], d[0]];
    const w = edgeWall(floor, a, b);
    // distance from this edge to the wall's near face
    const off = w ? w.t / 2 + dot(sub(add(w.a, w.d, dot(sub(lerp(a, b, 0.5), w.a), w.d)), a), inn) : 0;
    lines.push({ p: add(a, inn, off), d, b: add(b, inn, off) });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const A = lines[(i + n - 1) % n], B = lines[i];
    // edges that run nearly in line meet far away or nowhere: keep both ends instead
    const bend = Math.abs(cross(A.d, B.d)), q = bend < 0.03 ? null : lineHit(A.p, A.d, B.p, B.d);
    if (q && dist(q, P[i]) < (bend < 0.3 ? 0.3 : 1)) out.push(q); else out.push(A.b, B.p);
  }
  return out;
}

// ---- walking ------------------------------------------------------------------

export const BODY = { radius: 0.2, step: 0.42, height: 1.75, eye: 1.6 };

/** Every solid a visitor can bump into, as upright boxes: centre, half sizes, angle, y range. */
export function solids(house, items = []) {
  const out = [];
  const push = (floor, c, hw, hd, u, y0, y1, id) => out.push({ floor, c, hw, hd, u, v: [-u[1], u[0]], y0, y1, id });
  for (const f of house.floors) {
    for (const w of f.walls) for (const p of wallPieces(w)) {
      push(f.index, add(w.a, w.d, (p.t0 + p.t1) / 2), (p.t1 - p.t0) / 2, w.t / 2, w.d, f.y + p.y0, f.y + p.y1, w.id);
    }
    // window glass stops people too, also when the sill is low enough to step over
    for (const w of f.walls) for (const o of w.openings) if (o.type === 'window') push(f.index, add(w.a, w.d, o.tc), o.width / 2, w.t / 2, w.d, f.y, f.y + o.y1, o.id);
    for (const x of f.fixed) if (x.type === 'column') push(f.index, x.c, x.w / 2, x.d / 2, [Math.cos(x.angle), Math.sin(x.angle)], f.y, f.y + f.ceiling, x.id);
  }
  for (const i of items) if (i.solid) push(i.floor, i.c, i.w / 2, i.d / 2, [Math.cos(i.angle), Math.sin(i.angle)], house.floors[i.floor].y + (i.y0 || 0), house.floors[i.floor].y + i.h, i.id);
  return out;
}

export function stairAt(st, p) {
  let best = null;
  for (let i = 1; i < st.path.length; i++) {
    const a = st.path[i - 1], b = st.path[i], q = segDistance(p, a, b);
    if (q.d <= st.width / 2 && (!best || q.d < best.d)) best = { d: q.d, s: st.cum[i - 1] + q.t * (st.cum[i] - st.cum[i - 1]) };
  }
  if (!best) return null;
  // a flat tread at each end so stepping on and off is level
  return best.s / st.length;
}

/** Is p in the opening the stair makes in the floor above? */
export const stairOpen = (st, p) => { const u = stairAt(st, p); return u !== null && u >= (st.clear || 0); };

export class Walker {
  constructor(house, items = []) { this.house = house; this.setItems(items); }
  setItems(items) {
    this.solids = solids(this.house, items);
    this.cell = 1; this.map = new Map();
    for (const s of this.solids) {
      const rx = Math.abs(s.u[0]) * s.hw + Math.abs(s.v[0]) * s.hd + 0.4, rz = Math.abs(s.u[1]) * s.hw + Math.abs(s.v[1]) * s.hd + 0.4;
      for (let i = Math.floor(s.c[0] - rx); i <= Math.floor(s.c[0] + rx); i++) for (let j = Math.floor(s.c[1] - rz); j <= Math.floor(s.c[1] + rz); j++) {
        const k = i + ',' + j; if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push(s);
      }
    }
  }
  /** Pushes a circle out of whatever it overlaps. Returns null when it cannot. */
  free(p, y, r = BODY.radius) {
    let q = [...p];
    const near = this.map.get(Math.floor(p[0]) + ',' + Math.floor(p[1]));
    if (!near) return q;
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (const s of near) {
        if (s.y1 <= y + BODY.step - 0.02 || s.y0 >= y + BODY.height) continue;
        const rel = sub(q, s.c), a = dot(rel, s.u), b = dot(rel, s.v);
        const ca = Math.max(-s.hw, Math.min(s.hw, a)), cb = Math.max(-s.hd, Math.min(s.hd, b));
        let da = a - ca, db = b - cb;
        const d = Math.hypot(da, db);
        if (d >= r - 1e-6) continue;
        if (d < 1e-9) {
          const ea = s.hw - Math.abs(a), eb = s.hd - Math.abs(b);
          if (ea < eb) { da = Math.sign(a) || 1; db = 0; q = add(q, s.u, da * (ea + r)); } else { db = Math.sign(b) || 1; q = add(q, s.v, db * (eb + r)); }
        } else { q = add(add(q, s.u, (da / d) * (r - d + 1e-5)), s.v, (db / d) * (r - d + 1e-5)); }
        moved = true;
      }
      if (!moved) return q;
    }
    return null;
  }
  /** Height of the ground at p for someone standing at y. null = cannot go there. */
  ground(p, y) {
    let best = -Infinity;
    for (const f of this.house.floors) {
      let hole = false;
      for (const g of this.house.floors) for (const st of g.fixed) if (st.type === 'stairs' && st.path) {
        const u = stairAt(st, p);
        if (u === null) continue;
        if (st.toIndex === f.index && stairOpen(st, p)) hole = true;
        if (g.index === f.index) {
          const h = g.y + (st.toIndex < 0 ? 9 : stairHeight(st, Math.max(0, Math.min(1, u * 1.04 - 0.02)) * st.length));
          if (h <= y + BODY.step) best = Math.max(best, h);
          else if (h < y + BODY.height + 0.1 || st.toIndex < 0) return null;
        }
      }
      const slab = f.index === 0 ? true : !hole && f.rooms.some((r) => inPolygon(p, r.polygon));
      if (slab && f.y <= y + BODY.step) best = Math.max(best, f.y);
    }
    return best === -Infinity || y - best > BODY.step + 0.05 ? null : best;
  }
  /** Moves a visitor {x,y,z} by dx,dz, sliding along walls. Never tunnels: long moves are cut up. */
  move(pos, dx, dz) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.05));
    let { x, y, z } = pos;
    for (let i = 0; i < n; i++) {
      const want = [x + dx / n, z + dz / n];
      let q = this.free(want, y);
      if (!q || dist(q, [x, z]) > 0.12) continue;
      let g = this.ground(q, y);
      if (g === null) { // slide along the edge of a stairwell or slab
        for (const alt of [[x + dx / n, z], [x, z + dz / n]]) {
          const a = this.free(alt, y); if (!a || dist(a, [x, z]) > 0.12) continue;
          const h = this.ground(a, y); if (h !== null) { q = a; g = h; break; }
        }
        if (g === null) continue;
      }
      [x, z] = q; y = g;
    }
    return { x, y, z };
  }
  floorAt(y) { let k = 0; for (const f of this.house.floors) if (y >= f.y - 0.6 * f.slab - 0.9) k = f.index; return k; }
  roomAt(p, y) { return this.house.floors[this.floorAt(y)].rooms.find((r) => inPolygon(p, r.polygon)) || null; }
}

/** Walkable cells of every floor, for reachability and tap-to-walk. */
export class Nav {
  constructor(house, walker, res = 0.1, r = BODY.radius + 0.01) {
    this.house = house; this.walker = walker; this.res = res; this.r = r;
    const m = 1.2, b = house.bounds;
    this.x0 = b[0] - m; this.z0 = b[1] - m;
    this.nx = Math.ceil((b[2] - b[0] + 2 * m) / res); this.nz = Math.ceil((b[3] - b[1] + 2 * m) / res);
    this.ok = house.floors.map((f) => {
      const g = new Uint8Array(this.nx * this.nz);
      const stairs = house.floors.flatMap((q) => q.fixed.filter((x) => x.type === 'stairs' && x.path));
      for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
        const p = this.point(i, j);
        if (f.index > 0 && !f.rooms.some((q) => inPolygon(p, q.polygon))) continue;
        if (stairs.some((st) => (st.toIndex === f.index ? stairOpen(st, p) : st.floor === f.index && stairAt(st, p) !== null))) continue;
        const q = walker.free(p, f.y, r - 0.01);
        if (q && dist(q, p) < 1e-4) g[j * this.nx + i] = 1;
      }
      return g;
    });
    this.links = [];
    for (const f of house.floors) for (const st of f.fixed) if (st.type === 'stairs' && st.toIndex >= 0) {
      const foot = this.near(add(st.path[0], this.unit(st.path[1], st.path[0]), 0.3), f.index, 0.9);
      const n = st.path.length, head = this.near(add(st.path[n - 1], this.unit(st.path[n - 2], st.path[n - 1]), 0.3), st.toIndex, 0.9);
      if (foot >= 0 && head >= 0) this.links.push({ a: [f.index, foot], b: [st.toIndex, head], st });
      else st.blocked = foot < 0 ? 'bottom' : 'top';
    }
  }
  unit(from, to) { const d = sub(to, from), l = len(d) || 1; return [d[0] / l, d[1] / l]; }
  point(i, j) { return [this.x0 + (i + 0.5) * this.res, this.z0 + (j + 0.5) * this.res]; }
  cellPoint(k) { return this.point(k % this.nx, Math.floor(k / this.nx)); }
  near(p, floor, max = 0.6) {
    const ci = Math.floor((p[0] - this.x0) / this.res), cj = Math.floor((p[1] - this.z0) / this.res), R = Math.ceil(max / this.res);
    let best = -1, bd = Infinity;
    for (let j = Math.max(0, cj - R); j <= Math.min(this.nz - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(this.nx - 1, ci + R); i++) {
      const k = j * this.nx + i; if (!this.ok[floor][k]) continue;
      const d = dist(this.point(i, j), p); if (d < bd && d <= max) { bd = d; best = k; }
    }
    return best;
  }
  /** Flood from a cell. Returns distance per floor (Infinity = not reachable) and where each came from. */
  flood(floor, cell) {
    const N = this.nx * this.nz, D = this.ok.map(() => new Float32Array(N).fill(Infinity)), from = this.ok.map(() => new Int32Array(N).fill(-1));
    let q = [[floor, cell]]; D[floor][cell] = 0;
    while (q.length) {
      const next = [];
      for (const [f, k] of q) {
        const i = k % this.nx, j = (k - i) / this.nx, d = D[f][k];
        for (const [a, b, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]) {
          const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= this.nx || y >= this.nz) continue;
          const m = y * this.nx + x; if (!this.ok[f][m]) continue;
          if (c > 1 && !(this.ok[f][j * this.nx + x] && this.ok[f][y * this.nx + i])) continue;
          if (d + c < D[f][m] - 1e-3) { D[f][m] = d + c; from[f][m] = k; next.push([f, m]); }
        }
        for (const L of this.links) for (const [s, e] of [[L.a, L.b], [L.b, L.a]]) if (s[0] === f && s[1] === k && d + 40 < D[e[0]][e[1]]) {
          D[e[0]][e[1]] = d + 40; from[e[0]][e[1]] = -2 - this.links.indexOf(L); next.push(e);
        }
      }
      q = next;
    }
    return { D, from };
  }
  /** Points to walk through from p to q, or null. */
  path(p, fp, q, fq) {
    const a = this.near(p, fp), b = this.near(q, fq); if (a < 0 || b < 0) return null;
    const { D, from } = this.flood(fp, a); if (D[fq][b] === Infinity) return null;
    const out = [{ p: this.cellPoint(b), floor: fq }];
    let f = fq, k = b;
    while (!(f === fp && k === a)) {
      const c = from[f][k];
      if (c <= -2) {
        const L = this.links[-2 - c], up = L.b[0] === f && L.b[1] === k, pts = up ? [...L.st.path].reverse() : L.st.path;
        for (const s of pts) out.push({ p: s, stair: true });
        [f, k] = up ? L.a : L.b;
      } else k = c;
      out.push({ p: this.cellPoint(k), floor: f });
    }
    out.reverse();
    // drop points that a straight walk covers
    const keep = [out[0]];
    for (let i = 1; i < out.length - 1; i++) {
      const A = keep[keep.length - 1], C = out[i + 1];
      if (out[i].stair || C.stair || A.stair || !this.clear(A, C)) keep.push(out[i]);
    }
    keep.push(out[out.length - 1]);
    return keep;
  }
  clear(a, b) {
    if (a.floor !== b.floor) return false;
    const n = Math.ceil(dist(a.p, b.p) / (this.res / 2));
    for (let i = 0; i <= n; i++) {
      const p = lerp(a.p, b.p, i / (n || 1)), c = Math.floor((p[0] - this.x0) / this.res), r = Math.floor((p[1] - this.z0) / this.res);
      if (!this.ok[a.floor][r * this.nx + c]) return false;
    }
    return true;
  }
}
