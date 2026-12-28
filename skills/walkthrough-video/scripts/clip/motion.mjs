// Small tools for camera moves: easing, smoothing, a camera as numbers, and where a point lands in the picture.
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); }, soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); }, out = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), gap3 = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
/** The same angle as `a`, but at most half a turn away from `near`. */
export const turnTo = (a, near) => { let d = (a - near) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return near + d; };
/** Rounds off a list of numbers, or of points, taken at a steady step. `spread` is counted in steps. The ends stay where they are; with `rest` it comes to rest there instead. */
export function blur(list, spread, rest = false) {
  if (spread < 0.3 || list.length < 3) return list.slice(); const flat = typeof list[0] === 'number', L = flat ? list.map((v) => [v]) : list, n = L.length, r = Math.ceil(spread * 3), w = Array.from({ length: r + 1 }, (_, i) => Math.exp(-(i * i) / (2 * spread * spread)));
  // beyond the ends the list goes on mirrored through its end point, so that the ends stay in place
  const at = (i, k) => (rest ? L[clamp(i, 0, n - 1)][k] : i < 0 ? 2 * L[0][k] - L[Math.min(n - 1, -i)][k] : i >= n ? 2 * L[n - 1][k] - L[Math.max(0, 2 * (n - 1) - i)][k] : L[i][k]);
  const res = L.map((p, i) => p.map((_, k) => { let s = at(i, k) * w[0], t = w[0]; for (let j = 1; j <= r; j++) { s += (at(i - j, k) + at(i + j, k)) * w[j]; t += 2 * w[j]; } return s / t; })); return flat ? res.map((v) => v[0]) : res;
}
/** Reads a list taken at a steady step, at any place in between. */
export function sample(list, x) { const i = clamp(Math.floor(x), 0, list.length - 1), j = Math.min(list.length - 1, i + 1), k = clamp(x - i); return typeof list[0] === 'number' ? mix(list[i], list[j], k) : mix3(list[i], list[j], k); }

/** A camera is { p: [x, y, z], yaw, pitch, fov }. Yaw 0 looks along -z; fov is the upright angle in degrees. It never leans sideways. */
export const facing = (from, to) => ({ yaw: Math.atan2(from[0] - to[0], from[2] - to[2]), pitch: Math.atan2(to[1] - from[1], Math.hypot(to[0] - from[0], to[2] - from[2])) });
/** Looks at `to` from an angle: th goes round, ph down from straight above, r is the distance. */
export const around = (to, th, ph, r, fov) => { const p = [to[0] + r * Math.sin(ph) * Math.sin(th), to[1] + r * Math.cos(ph), to[2] + r * Math.sin(ph) * Math.cos(th)]; return { p, ...facing(p, to), fov }; };
/** Where a point lands: x and y from 0 to 1 across the picture, from the top left. `z` is the distance ahead; behind the camera it is negative. */
export function project(cam, aspect, q) {
  const d = [q[0] - cam.p[0], q[1] - cam.p[1], q[2] - cam.p[2]], s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), a = Math.sin(cam.pitch), b = Math.cos(cam.pitch), side = d[0] * c - d[2] * s, flat = -d[0] * s - d[2] * c, z = flat * b + d[1] * a, up = d[1] * b - flat * a, v = Math.tan((cam.fov * Math.PI) / 360);
  return { x: 0.5 + side / z / v / aspect / 2, y: 0.5 - up / z / v / 2, z };
}
/** The shortest distance from which all points lie inside a window of the picture (0 to 1), looking at `to` from an angle. */
export function reach(points, to, th, ph, fov, aspect, [x0, y0, x1, y1]) {
  let near = 1, far = 200; for (let i = 0; i < 40; i++) { const r = (near + far) / 2, cam = around(to, th, ph, r, fov), ok = points.every((q) => { const s = project(cam, aspect, q); return s.z > 0.1 && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1; }); if (ok) far = r; else near = r; } return far;
}
/** Moves the picture up or down (`by` is a part of its height, + lifts what you see) without moving the camera. */
export const lift = (cam, by) => ({ ...cam, pitch: cam.pitch - Math.atan(by * 2 * Math.tan((cam.fov * Math.PI) / 360)) });
