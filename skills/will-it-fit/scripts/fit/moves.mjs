// The space an item has to get through, and how much of it is left around the item in one position.
//
// An item is a box: length, width, height. It can stand, lie on its side, be tilted along its length up to
// standing on end, and turn on the spot. Walls, door heads, ceilings, steps and built-in things are upright
// prisms. The gap between the two is found with separating axes, which never says more than the real distance.
import { add, sub, dot, facePoint, inPolygon, rectCorners } from '../lib/geometry.mjs';
import { doubt, stays } from '../lib/stand.mjs';

export const FRAME = 0.03; // a door frame takes this much from each side and from the top of the hole in the wall
const TALL = 3; // on the top floor, walls go on up: nothing is carried over them

export { doubt };

function prism(poly, z0, z1, more) {
  let A = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; A += p[0] * q[1] - q[0] * p[1]; }
  const P = A < 0 ? [...poly].reverse() : poly, nx = [], ny = [], hi = [], lo = [];
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], e = sub(q, p), l = Math.hypot(...e); if (l < 1e-6) return; const n = [e[1] / l, -e[0] / l], d = P.map((r) => dot(r, n)); nx.push(n[0]); ny.push(n[1]); hi.push(Math.max(...d)); lo.push(Math.min(...d)); });
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  return { P, nx, ny, hi, lo, z0, z1, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], mh: 0, mz: 0, ...more };
}

/** Everything solid on every floor. Of `items`, only what stays is in the way: not loose furniture, nor what nobody drew.
 *  `one`: at every double door only the main leaf is open and the other one stays shut. */
export function buildWorld(house, items = [], measured = {}, { one = false } = {}) {
  const U = doubt(house), wallDoubt = U.width(1.2) / 2, M = { doors: {}, ceilings: {}, stairs: {}, ...measured }, exact = 0.005;
  const floors = house.floors.map((f) => {
    const out = [], top = house.floors[f.index + 1]?.y ?? f.y + f.ceiling + TALL, ceiling = M.ceilings[f.id] ?? f.ceiling;
    for (const w of f.walls) {
      const rail = w.kind === 'railing', z1 = rail ? f.y + w.h : top, name = { kind: rail ? 'railing' : 'wall', id: w.id, floor: f.index, mz: rail ? 0.05 : 0 };
      const quad = (l0, l1, r0, r1) => [facePoint(w, 1, l0), facePoint(w, 1, l1), facePoint(w, -1, r1), facePoint(w, -1, r0)], ends = w.s || { L0: 0, R0: 0, L1: w.L, R1: w.L };
      let l = ends.L0, r = ends.R0;
      for (const o of w.openings.filter((q) => q.type !== 'window')) {
        const m = M.doors[o.id] || {}, fr = o.type === 'door' ? FRAME : 0, full = m.width ?? o.width - 2 * fr, head = m.height ?? o.y1 - fr, shut = one && o.leaves;
        // with one leaf open the way through ends at the edge of the other leaf
        const clear = shut ? m.one_leaf ?? (o.leaves[o.main] * full) / o.width - 0.01 : full, side = shut ? (o.main ? 1 : -1) : 0, a = side < 0 ? o.tc - full / 2 : side > 0 ? o.tc + full / 2 - clear : o.tc - full / 2, b = a + clear;
        const mh = (shut ? m.one_leaf : m.width) ? exact : (U.width(o.width) + (fr ? 0.02 : 0)) / 2, back = Math.max(wallDoubt, mh), door = { id: o.id, floor: f.index, clear, head, pair: o.leaves ? (shut ? 1 : 2) : 0 };
        const from = Math.min(a, o.tc - full / 2) - back; if (from > Math.min(l, r)) out.push(prism(quad(l, from, r, from), f.y, z1, { ...name, mh: wallDoubt }));
        // the two sides of the opening are judged on their own, so that a measured door counts as measured
        for (const [p, q] of [[a - back, a], [b, b + back]]) out.push(prism(quad(p, q, p, q), f.y, z1, { ...door, kind: 'door', mh }));
        if (!rail) out.push(prism(quad(a - 0.02, b + 0.02, a - 0.02, b + 0.02), f.y + head, top, { ...door, kind: 'head', mz: m.height ? exact : U.head }));
        if (shut) { const [p, q] = side < 0 ? [b + back, o.tc + full / 2] : [o.tc - full / 2, a - back]; if (q > p) out.push(prism(quad(p, q, p, q), f.y, z1, { ...door, kind: 'door', mh })); }
        l = r = Math.max(b, o.tc + full / 2) + back;
      }
      if (Math.max(ends.L1, ends.R1) - Math.min(l, r) > 1e-4) out.push(prism(quad(l, ends.L1, r, ends.R1), f.y, z1, { ...name, mh: wallDoubt }));
    }
    for (const i of items) if (i.floor === f.index && stays(i) && i.w && i.d && i.type !== 'stairs' && (i.y0 || 0) < 0.05 && i.h > 0.03) out.push(prism(rectCorners(i.c, i.w, i.d, i.angle), f.y, f.y + i.h, { kind: 'item', id: i.id, type: i.type, floor: f.index, mh: wallDoubt, mz: 0.03 }));
    return { index: f.index, y: f.y, ceiling, mc: M.ceilings[f.id] ? exact : U.ceiling, prisms: out, rooms: f.rooms };
  });
  const stairs = [];
  for (const f of house.floors) for (const x of f.fixed) if (x.type === 'stairs' && x.path) {
    for (const t of x.treads) floors[f.index].prisms.push(prism(t.poly || rectCorners(t.c, t.run, t.width, t.angle), f.y, f.y + t.y, { kind: 'step', id: x.id, floor: f.index, mh: wallDoubt, mz: 0.03 }));
    if (x.toIndex < 0) continue;
    const straight = x.treads.every((t) => !t.poly && Math.abs(Math.sin(t.angle - x.treads[0].angle)) < 0.02); if (!straight) { stairs.push({ id: x.id, from: f.index, to: x.toIndex, straight }); continue; }
    const a = x.path[0], b = x.path[x.path.length - 1], th = Math.atan2(b[1] - a[1], b[0] - a[0]), u = [Math.cos(th), Math.sin(th)], up = house.floors[x.toIndex], hole = (x.clear || 0) * x.length, width = M.stairs[x.id]?.width ?? x.width, half = x.width / 2, v = [-u[1], u[0]], at = (s, k) => add(add(a, u, s), v, k * half);
    // upstairs the hole is railed on every side but the one where the steps arrive
    const rail = (s0, s1, k0, k1) => floors[up.index].prisms.push(prism([at(s0, k0), at(s1, k0), at(s1, k1), at(s0, k1)], up.y, up.y + 1, { kind: 'railing', id: x.id, floor: up.index, mh: U.stairs / 2, mz: 0.05 })), e = 0.05 / half; rail(hole, x.length, 1, 1 + e); rail(hole, x.length, -1 - e, -1); rail(hole - 0.05, hole, -1 - e, 1 + e);
    const steps = [[-99, 0, f.y]]; let s = 0; for (const t of x.treads) { steps.push([s, s + t.run, f.y + t.y]); s += t.run; } steps[steps.length - 1][1] = x.length; steps.push([x.length, 99, up.y]);
    stairs.push({ id: x.id, from: f.index, to: x.toIndex, straight, hole, half, a, u, th, length: x.length, width, steps, mw: M.stairs[x.id]?.width ? exact : (U.width(x.width) + 0.02) / 2,
      slab: prism([at(-6, 1), at(hole, 1), at(hole, -1), at(-6, -1)], f.y + floors[f.index].ceiling, up.y, { kind: 'edge', id: x.id, floor: f.index, mh: U.stairs, mz: Math.max(U.stairs, floors[f.index].mc) }) });
  }
  const b = house.bounds, x0 = b[0] - 6, y0 = b[1] - 6, step = 0.5, nx = Math.ceil((b[2] + 6 - x0) / step), ny = Math.ceil((b[3] + 6 - y0) / step);
  for (const F of floors) {
    const inside = F.rooms.filter((r) => !['terrace', 'balcony', 'deck', 'porch', 'garden', 'patio'].includes(r.type)), n = 0.1; F.n = n; F.nx = Math.ceil((nx * step) / n); F.ny = Math.ceil((ny * step) / n); F.roof = new Uint8Array(F.nx * F.ny);
    for (let j = 0; j < F.ny; j++) for (let i = 0; i < F.nx; i++) { const p = [x0 + (i + 0.5) * n, y0 + (j + 0.5) * n]; if (inside.some((r) => inPolygon(p, r.polygon))) F.roof[j * F.nx + i] = 1; }
    F.cells = new Map();
  }
  const inside = (p) => { const F = floors[p.f]; return F.roof[Math.floor((p.y - y0) / F.n) * F.nx + Math.floor((p.x - x0) / F.n)] === 1; };
  return { house, floors, stairs, doubt: U, x0, y0, step, nx, ny, inside };
}

/** Size of the item in one posture: how far it reaches along its heading, across it, and up. */
export function reach(size, pose) {
  const l = size[0] / 2, b = (pose.roll ? size[2] : size[1]) / 2, h = (pose.roll ? size[1] : size[2]) / 2, C = Math.cos(pose.ph), S = Math.sin(pose.ph);
  return { l, b, h, C, S, hu: l * C + h * S, hz: l * S + h * C };
}
export const footprint = (size, pose) => { const r = reach(size, pose); return rectCorners([pose.x, pose.y], 2 * r.hu, 2 * r.b, pose.th); };

/** The gap between the box and one prism. Negative: they overlap by that much. `k` = +1 counts the plan's error against you, -1 for you. */
function gap(R, x, y, zc, cu, su, o, k, cap) {
  let best = -Infinity, up = 0; const { l, b, h, C, S, hu, hz } = R, mh = k * o.mh, mz = k * o.mz;
  const zs = Math.max(o.z0 - (zc + hz), zc - hz - o.z1) - mz; if (zs >= cap) return [cap, 0]; best = zs; up = 1;
  for (let i = 0; i < o.nx.length; i++) {
    const nx = o.nx[i], ny = o.ny[i], c = nx * x + ny * y, r = Math.abs(nx * cu + ny * su) * hu + Math.abs(ny * cu - nx * su) * b, s = Math.max(c - r - o.hi[i], o.lo[i] - c - r) - mh;
    if (s > best) { if (s >= cap) return [cap, 0]; best = s; up = 0; }
  }
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const p of o.P) { const dx = p[0] - x, dy = p[1] - y, a = dx * cu + dy * su, c = dy * cu - dx * su; if (a < u0) u0 = a; if (a > u1) u1 = a; if (c < v0) v0 = c; if (c > v1) v1 = c; }
  const s1 = Math.max(u0 - hu, -u1 - hu) - mh, s2 = Math.max(v0 - b, -v1 - b) - mh; if (s1 > best) { best = s1; up = 0; } if (s2 > best) { best = s2; up = 0; } if (best >= cap) return [cap, 0];
  if (C > 1e-6 && S > 1e-6) {
    const a0 = o.z0 - zc, a1 = o.z1 - zc, m1 = mh * C + mz * S, m3 = mh * S + mz * C;
    const e1 = Math.max(u0 * C + a0 * S - l, -(u1 * C + a1 * S) - l) - m1, e3 = Math.max(-u1 * S + a0 * C - h, -(-u0 * S + a1 * C) - h) - m3;
    if (e1 > best) { best = e1; up = S; } if (e3 > best) { best = e3; up = C; } if (best >= cap) return [cap, 0];
    // edges of the prism against edges of the tilted box
    for (let i = 0; i < o.nx.length; i++) {
      const tx = -(o.ny[i] * cu - o.nx[i] * su), ty = o.nx[i] * cu + o.ny[i] * su; // edge direction, seen from the box: along, across
      for (const [ex, ez, hx] of [[C, S, 0], [-S, C, 1]]) {
        let ax = ty * ez, ay = -tx * ez, az = -ty * ex; const n = Math.hypot(ax, ay, az); if (n < 1e-6) continue; ax /= n; ay /= n; az /= n;
        const r = l * Math.abs(ax * C + az * S) + b * Math.abs(ay) + h * Math.abs(-ax * S + az * C); let lo = Infinity, hi = -Infinity;
        for (const p of o.P) { const dx = p[0] - x, dy = p[1] - y, q = (dx * cu + dy * su) * ax + (dy * cu - dx * su) * ay; if (q < lo) lo = q; if (q > hi) hi = q; }
        lo += Math.min(az * a0, az * a1); hi += Math.max(az * a0, az * a1); const s = Math.max(lo - r, -hi - r) - mh * Math.hypot(ax, ay) - mz * Math.abs(az); if (s > best) { best = s; up = Math.abs(az); if (best >= cap) return [cap, 0]; }
      }
    }
  }
  return [best, up];
}

/** Lowest height at which the item can lie on a stair without cutting into a step. */
export function restOnStair(st, size, pose) {
  const { l, h, C, S, hu, hz } = reach(size, pose), low = -l * C + h * S; let z = -Infinity;
  for (const [a, b, top] of st.steps) {
    const p = Math.max(a - pose.s, -hu), q = Math.min(b - pose.s, hu); if (q <= p + 1e-9) continue;
    const t = Math.min(q, Math.max(p, low)), under = -hz + (t >= low ? (t - low) * (S / Math.max(C, 1e-6)) : (low - t) * (C / Math.max(S, 1e-6))); z = Math.max(z, top - under);
  }
  return z - hz; // height of the lowest point
}
export const onStair = (st, pose) => ({ ...pose, x: st.a[0] + st.u[0] * pose.s, y: st.a[1] + st.u[1] * pose.s, th: st.th });

function near(world, F, x, y, r) {
  const i = Math.max(0, Math.min(world.nx - 1, Math.floor((x - world.x0) / world.step))), j = Math.max(0, Math.min(world.ny - 1, Math.floor((y - world.y0) / world.step))), q = Math.ceil(r * 4), key = (q * 1000 + j) * 1000 + i; let list = F.cells.get(key);
  if (!list) { const cx = world.x0 + i * world.step, cy = world.y0 + j * world.step, R = q / 4; list = F.prisms.filter((o) => o.box[0] < cx + world.step + R && o.box[2] > cx - R && o.box[1] < cy + world.step + R && o.box[3] > cy - R); F.cells.set(key, list); }
  return list;
}

/** Room left around the item in one pose, up to `cap`, and what is closest.
 *  Pose: { f: floor, x, y, th: heading, ph: tilt (0 flat, 90 degrees on end), roll: on its side, st, s: place on a stair }. */
export function clearance(world, size, pose, k = 0, cap = 0.06, tell = null, only = null) {
  const R = reach(size, pose), st = pose.st === undefined ? null : world.stairs[pose.st]; let c = cap;
  const take = (v, up, what) => { if (v < c && (!only || only(what))) { c = v; if (tell) { tell.up = up > 0.7; tell.by = what; } } };
  const cu = Math.cos(pose.th), su = Math.sin(pose.th);
  if (st) {
    const z = restOnStair(st, size, pose), zc = z + R.hz, up = world.floors[st.to];
    take(st.width / 2 - R.b - k * st.mw, 0, { kind: 'stairs', id: st.id, floor: st.from, clear: st.width });
    if (c > -1) { const [v, u] = gap(R, pose.x, pose.y, zc, cu, su, st.slab, k, cap); take(v, u, st.slab); }
    take(up.y + up.ceiling - (zc + R.hz) - k * up.mc, 1, { kind: 'ceiling', floor: st.to });
    for (const F of [world.floors[st.from], up]) for (const o of near(world, F, pose.x, pose.y, R.hu + R.b + cap)) if (o.kind !== 'step' && (!only || only(o))) { const [v, u] = gap(R, pose.x, pose.y, zc, cu, su, o, k, cap); take(v, u, o); }
    return c;
  }
  // nothing can be put down over the open stairwell; it may only reach over the last steps
  for (const q of world.stairs) if (q.straight && q.to === pose.f) { const dx = pose.x - q.a[0], dy = pose.y - q.a[1], s = dx * q.u[0] + dy * q.u[1]; if (s > q.hole - 0.1 && s < q.length - 0.45 && Math.abs(dy * q.u[0] - dx * q.u[1]) < q.half) { take(-1, 1, { kind: 'edge', id: q.id, floor: pose.f }); return -1; } }
  const F = world.floors[pose.f], zc = F.y + R.hz, r = Math.hypot(R.hu, R.b), head = F.ceiling - 2 * R.hz - k * F.mc;
  if (head < cap) {
    const roof = (px, py) => F.roof[Math.floor((py - world.y0) / F.n) * F.nx + Math.floor((px - world.x0) / F.n)];
    let under = roof(pose.x, pose.y); for (let a = -1; a <= 1 && !under; a += 2) for (let b = -1; b <= 1; b += 2) if (roof(pose.x + a * R.hu * cu - b * R.b * su, pose.y + a * R.hu * su + b * R.b * cu)) under = 1;
    if (under) take(head, 1, { kind: 'ceiling', floor: pose.f });
  }
  const wx = R.hu * Math.abs(cu) + R.b * Math.abs(su) + cap, wy = R.hu * Math.abs(su) + R.b * Math.abs(cu) + cap;
  for (const o of near(world, F, pose.x, pose.y, r + cap)) { const m = k * o.mh, q = o.box; if (q[0] - m > pose.x + wx || q[2] + m < pose.x - wx || q[1] - m > pose.y + wy || q[3] + m < pose.y - wy) continue; if (only && !only(o)) continue; const [v, u] = gap(R, pose.x, pose.y, zc, cu, su, o, k, cap); if (v < c) take(v, u, o); }
  return c;
}
/** Height of the lowest point of the item in this pose. */
export const base = (world, size, pose) => (pose.st === undefined ? world.floors[pose.f].y : restOnStair(world.stairs[pose.st], size, pose));
