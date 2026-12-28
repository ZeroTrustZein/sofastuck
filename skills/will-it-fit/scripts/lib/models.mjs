// Furniture as lists of simple shapes. Shared by the light bake (as boxes) and the page (as meshes).
// Local axes: x along the width, y up, z from the back (-) to the front (+). Metres.
// Shape: { k: kind, s: size, p: centre, m: material, r: edge rounding, ry/rx/rz: turns }

const box = (w, h, d, x, y, z, m, r = 0.01, e = {}) => ({ k: 'box', s: [w, h, d], p: [x, y, z], m, r: Math.min(r, w / 2.01, h / 2.01, d / 2.01), ...e });
const cyl = (r0, r1, h, x, y, z, m, e = {}) => ({ k: 'cyl', s: [r0, r1, h], p: [x, y, z], m, ...e }); // r0 top, r1 bottom
const ball = (a, b, c, x, y, z, m, e = {}) => ({ k: 'ball', s: [a, b, c], p: [x, y, z], m, ...e });
const rnd = (seed) => { let s = (seed * 9301 + 49297) % 233280; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };
const legs = (w, d, h, r, m, inset = 0.05) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => cyl(r, r * 0.75, h, i * (w / 2 - inset), h / 2, j * (d / 2 - inset), m));

function plant(h, seed, pot = 0.16) {
  const R = rnd(seed), o = [cyl(pot, pot * 0.78, pot * 1.7, 0, pot * 0.85, 0, 'pot'), cyl(pot * 0.92, pot * 0.92, 0.01, 0, pot * 1.66, 0, 'soil')];
  const n = Math.round(16 + h * 12);
  for (let i = 0; i < n; i++) { const t = i / n, a = i * 2.4 + R() * 0.5; o.push({ k: 'leaf', s: [h * (0.42 + 0.4 * R()), 0.07 + 0.075 * h * R(), 0.5 + 0.7 * R()], p: [0, pot * 1.6 + (h - pot) * 0.35 * t * R(), 0], ry: a, lift: 1.35 - t * 0.75 - R() * 0.2, m: i % 3 ? 'leaf' : 'leaf2' }); }
  return o;
}
function books(w, h, d, x, y, z, seed) {
  const R = rnd(seed), o = []; let t = -w / 2 + 0.02;
  while (t < w / 2 - 0.05) {
    if (R() < 0.16) { t += 0.05 + R() * 0.12; continue; }
    if (R() < 0.1) { const r = 0.045 + R() * 0.03; if (t + 2 * r > w / 2) break; o.push(ball(r, r * 1.3, r, x + t + r, y + r * 1.3, z, 'pot')); t += 2 * r + 0.04; continue; }
    const b = 0.022 + R() * 0.03, q = h * (0.62 + R() * 0.28); o.push(box(b, q, d * 0.75, x + t + b / 2, y + q / 2, z + d * 0.05, ['book1', 'book2', 'book3', 'book4', 'book5'][Math.floor(R() * 5)], 0.002)); t += b + 0.002;
  }
  return o;
}
const chair = (x, z, ry, m = 'wood') => {
  const c = Math.cos(ry), s = Math.sin(ry), T = (q) => ({ ...q, p: [x + q.p[0] * c + q.p[2] * s, q.p[1], z - q.p[0] * s + q.p[2] * c], ry: (q.ry || 0) + ry });
  return [box(0.44, 0.05, 0.43, 0, 0.455, 0, 'seat', 0.022), box(0.42, 0.2, 0.025, 0, 0.74, -0.2, m, 0.012, { rx: -0.12 }), ...legs(0.42, 0.42, 0.44, 0.017, m, 0.03), cyl(0.013, 0.013, 0.36, -0.185, 0.6, -0.195, m, { rx: -0.1 }), cyl(0.013, 0.013, 0.36, 0.185, 0.6, -0.195, m, { rx: -0.1 })].map(T);
};

/** Building blocks for models kept elsewhere. */
export const parts = { box, cyl, ball, rnd, legs, plant, books };

export const MODELS = {
  sofa({ w, d }) {
    const n = w > 1.9 ? 3 : 2, a = 0.17, iw = w - 2 * a, o = [box(w - 0.06, 0.2, d - 0.08, 0, 0.23, 0, 'fabric', 0.04), box(w - 0.04, 0.5, 0.2, 0, 0.53, -d / 2 + 0.12, 'fabric', 0.07, { rx: -0.06 })];
    for (const s of [-1, 1]) o.push(box(a, 0.42, d - 0.04, s * (w / 2 - a / 2), 0.4, 0, 'fabric', 0.06));
    for (let i = 0; i < n; i++) { const x = -iw / 2 + (iw / n) * (i + 0.5); o.push(box(iw / n - 0.012, 0.17, d - 0.26, x, 0.4, 0.09, 'fabric', 0.055), box(iw / n - 0.03, 0.4, 0.17, x, 0.65, -d / 2 + 0.28, 'fabric', 0.075, { rx: -0.2 })); }
    o.push(box(0.44, 0.42, 0.15, -iw / 2 + 0.22, 0.66, -d / 2 + 0.43, 'accent', 0.07, { rx: -0.32, rz: 0.1 }), box(0.42, 0.4, 0.14, iw / 2 - 0.25, 0.65, -d / 2 + 0.43, 'linen', 0.065, { rx: -0.32, rz: -0.12 }), ...legs(w, d, 0.13, 0.022, 'wooddark', 0.1));
    return o;
  },
  armchair: ({ w, d }) => [box(w - 0.04, 0.18, d - 0.1, 0, 0.27, 0, 'accent', 0.05), box(w - 0.24, 0.15, d - 0.26, 0, 0.41, 0.07, 'accent', 0.06), box(w - 0.1, 0.5, 0.18, 0, 0.6, -d / 2 + 0.13, 'accent', 0.08, { rx: -0.16 }), box(0.12, 0.34, d - 0.12, -w / 2 + 0.07, 0.43, 0, 'accent', 0.055), box(0.12, 0.34, d - 0.12, w / 2 - 0.07, 0.43, 0, 'accent', 0.055), ...legs(w, d, 0.18, 0.02, 'wooddark', 0.1), box(0.4, 0.3, 0.12, 0, 0.6, -d / 2 + 0.32, 'linen', 0.055, { rx: -0.3 })],
  coffee: ({ w, d, round }) => round
    ? [cyl(w / 2, w / 2, 0.035, 0, 0.38, 0, 'wood', { seg: 40 }), cyl(w * 0.36, w * 0.3, 0.36, 0, 0.18, 0, 'wooddark', { seg: 32 }), ball(0.09, 0.05, 0.09, 0.12, 0.44, 0.05, 'pot'), box(0.24, 0.025, 0.17, -0.13, 0.41, -0.05, 'book2', 0.004, { ry: 0.4 }), box(0.2, 0.02, 0.15, -0.13, 0.433, -0.05, 'book4', 0.004, { ry: 0.6 })]
    : [box(w, 0.04, d, 0, 0.38, 0, 'wood', 0.012), box(w - 0.1, 0.02, d - 0.1, 0, 0.14, 0, 'wood', 0.008), ...legs(w, d, 0.36, 0.02, 'metal', 0.05), ball(0.1, 0.055, 0.1, w * 0.25, 0.455, 0, 'pot'), box(0.27, 0.028, 0.19, -w * 0.2, 0.414, 0.03, 'book2', 0.004, { ry: 0.3 }), box(0.22, 0.022, 0.16, -w * 0.2, 0.439, 0.03, 'book5', 0.004, { ry: 0.1 })],
  rug: ({ w, d }) => [box(w, 0.012, d, 0, 0.006, 0, 'rug', 0.004)],
  runner: ({ w, d }) => [box(w, 0.01, d, 0, 0.005, 0, 'rug2', 0.004)],
  tv: ({ w, d }) => [box(w, 0.34, d, 0, 0.31, 0, 'wood', 0.012), box(w / 2 - 0.02, 0.29, 0.012, -w / 4, 0.31, d / 2 + 0.003, 'wood', 0.004), box(w / 2 - 0.02, 0.29, 0.012, w / 4, 0.31, d / 2 + 0.003, 'wood', 0.004), ...legs(w, d, 0.14, 0.018, 'metal', 0.08), box(Math.min(1.35, w * 0.8), Math.min(1.35, w * 0.8) * 0.57, 0.035, 0, 0.96, -d / 2 + 0.09, 'screen', 0.008), box(0.3, 0.02, 0.16, 0, 0.49, -d / 2 + 0.14, 'black', 0.005), box(0.04, 0.12, 0.03, 0, 0.55, -d / 2 + 0.1, 'black', 0.005), ...plant(0.42, 7, 0.07).map((q) => ({ ...q, p: [q.p[0] - w / 2 + 0.15, q.p[1] + 0.48, q.p[2]] })), box(0.2, 0.03, 0.15, w / 2 - 0.2, 0.495, 0.02, 'book1', 0.004), box(0.18, 0.03, 0.14, w / 2 - 0.2, 0.525, 0.02, 'book3', 0.004, { ry: 0.2 })],
  lamp: () => [cyl(0.14, 0.15, 0.025, 0, 0.0125, 0, 'black'), cyl(0.011, 0.011, 1.4, 0, 0.72, 0, 'metal'), cyl(0.15, 0.2, 0.27, 0, 1.5, 0, 'shade', { seg: 28, open: true, light: 1 })],
  pendant: ({ h, over }) => { const y = over ? 1.7 : Math.min(2.2, h - 0.35); return [cyl(0.004, 0.004, Math.max(0.05, h - y - 0.2), 0, (h + y + 0.2) / 2, 0, 'black'), cyl(0.05, over ? 0.22 : 0.2, 0.18, 0, y + 0.1, 0, 'pendant', { seg: 32, open: true }), ball(0.05, 0.05, 0.05, 0, y + 0.06, 0, 'bulb', { light: 1.6 })]; },
  ceiling: ({ h }) => [cyl(0.19, 0.17, 0.07, 0, h - 0.036, 0, 'shade', { seg: 32, light: 1.2 })],
  plant: ({ h }) => plant(h, Math.round(h * 100), Math.min(0.2, 0.1 + h * 0.06)),
  shelf: ({ w, h, d, both }) => {
    if (both) { // stands in the room: books on both sides
      const half = MODELS.shelf({ w, h, d: d / 2 }), put = (q, k) => ({ ...q, p: [q.p[0] * k, q.p[1], (q.p[2] + d / 4) * k], ry: (q.ry || 0) + (k < 0 ? Math.PI : 0) });
      return [...half.map((q) => put(q, 1)), ...half.map((q) => put(q, -1)), box(w + 0.03, 0.03, d + 0.03, 0, h + 0.015, 0, 'wood', 0.006)];
    }
    const t = 0.022, n = Math.max(2, Math.round((h - 0.1) / 0.36)), o = [box(t, h, d, -w / 2 + t / 2, h / 2, 0, 'wood', 0.003), box(t, h, d, w / 2 - t / 2, h / 2, 0, 'wood', 0.003), box(w, h, 0.01, 0, h / 2, -d / 2 + 0.006, 'wood', 0.002)], bays = Math.max(1, Math.round(w / 0.9)), bw = (w - t) / bays;
    for (let i = 1; i < bays; i++) o.push(box(t, h, d, -w / 2 + t / 2 + i * bw, h / 2, 0, 'wood', 0.003));
    for (let i = 0; i <= n; i++) { const y = 0.05 + ((h - 0.06) * i) / n; o.push(box(w - 0.01, t, d - 0.01, 0, y, 0, 'wood', 0.003)); if (i < n) for (let b = 0; b < bays; b++) if ((i * 7 + b * 5) % 6) o.push(...books(bw - 0.05, (h - 0.06) / n - 0.05, d, -w / 2 + t / 2 + bw * (b + 0.5), y + 0.012, 0, i * 13 + b * 31 + Math.round(w * 10))); }
    return o;
  },
  wardrobe: ({ w, h, d }) => {
    const n = Math.max(1, Math.round(w / 0.55)), o = [box(w, h, d - 0.02, 0, h / 2, -0.01, 'cabinet', 0.006), box(w - 0.04, 0.06, 0.02, 0, 0.03, d / 2 - 0.02, 'black', 0.002)];
    for (let i = 0; i < n; i++) { const x = -w / 2 + (w / n) * (i + 0.5); o.push(box(w / n - 0.008, h - 0.09, 0.02, x, h / 2 + 0.035, d / 2 - 0.006, 'cabinet', 0.004), box(0.012, 0.32, 0.018, x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.045), h * 0.48, d / 2 + 0.014, 'brass', 0.004)); }
    return o;
  },
  bed: ({ w, d, single }) => {
    const o = [box(w, 0.2, d - 0.06, 0, 0.2, 0.02, 'wooddark', 0.02), ...legs(w, d, 0.1, 0.025, 'wooddark', 0.12), box(w + 0.06, 0.95, 0.09, 0, 0.55, -d / 2 + 0.05, 'headboard', 0.04), box(w - 0.04, 0.22, d - 0.14, 0, 0.41, 0.03, 'linen', 0.07), box(w + 0.03, 0.13, d * 0.66, 0, 0.5, d * 0.16, 'duvet', 0.06), box(w + 0.035, 0.05, 0.26, 0, 0.565, -d * 0.13, 'linen', 0.024), box(w + 0.05, 0.04, 0.55, 0, 0.565, d * 0.32, 'accent', 0.02)];
    for (const s of single ? [0] : [-1, 1]) o.push(box(0.62, 0.17, 0.4, s * w * 0.24, 0.6, -d / 2 + 0.33, 'linen', 0.08, { rx: 0.42 }), box(0.48, 0.15, 0.34, s * w * 0.24, 0.62, -d / 2 + 0.52, 'accent2', 0.07, { rx: 0.7 }));
    return o;
  },
  nightstand: ({ w, d }) => [box(w, 0.36, d, 0, 0.3, 0, 'wood', 0.012), box(w - 0.03, 0.15, 0.012, 0, 0.39, d / 2 + 0.002, 'wood', 0.003), box(w - 0.03, 0.15, 0.012, 0, 0.215, d / 2 + 0.002, 'wood', 0.003), box(0.08, 0.01, 0.014, 0, 0.44, d / 2 + 0.012, 'brass', 0.003), ...legs(w, d, 0.12, 0.014, 'wooddark', 0.04), cyl(0.055, 0.065, 0.16, 0, 0.56, -0.02, 'pot'), cyl(0.09, 0.13, 0.17, 0, 0.75, -0.02, 'shade', { seg: 24, open: true, light: 0.55 })],
  desk: ({ w, d }) => [box(w, 0.03, d, 0, 0.735, 0, 'wood', 0.008), ...legs(w, d, 0.72, 0.018, 'metal', 0.05), box(0.33, 0.012, 0.23, 0, 0.757, 0.06, 'metal', 0.004), box(0.33, 0.21, 0.008, 0, 0.86, -0.07, 'screen', 0.004, { rx: -0.25 }), cyl(0.04, 0.035, 0.1, w / 2 - 0.15, 0.8, -d / 2 + 0.14, 'pot'), box(0.2, 0.05, 0.15, -w / 2 + 0.18, 0.775, -d / 2 + 0.14, 'book3', 0.004), ...chair(0, d / 2 + 0.12, Math.PI)],
  table: ({ w, d, round, seats }) => {
    const o = round ? [cyl(w / 2, w / 2, 0.035, 0, 0.735, 0, 'wood', { seg: 48 }), cyl(0.05, 0.05, 0.68, 0, 0.38, 0, 'wooddark'), cyl(0.1, 0.27, 0.05, 0, 0.03, 0, 'wooddark', { seg: 32 })] : [box(w, 0.04, d, 0, 0.735, 0, 'wood', 0.014), ...legs(w, d, 0.72, 0.03, 'wood', 0.09), box(w - 0.2, 0.06, d - 0.2, 0, 0.69, 0, 'wood', 0.006)];
    if (round) for (let i = 0; i < seats; i++) { const a = (i / seats) * 6.2832 + 0.785, r = w / 2 + 0.13; o.push(...chair(Math.sin(a) * r, Math.cos(a) * r, a + Math.PI, 'wooddark')); }
    else { const n = Math.floor((seats || 4) / 2) - (seats >= 6 && w < 1.75 ? 1 : 0) || 1; for (let i = 0; i < n; i++) { const x = -w / 2 + (w / n) * (i + 0.5); o.push(...chair(x, d / 2 + 0.1, Math.PI, 'wooddark'), ...chair(x, -d / 2 - 0.1, 0, 'wooddark')); } if (seats >= 6 && w < 1.75) o.push(...chair(w / 2 + 0.12, 0, -Math.PI / 2, 'wooddark'), ...chair(-w / 2 - 0.12, 0, Math.PI / 2, 'wooddark')); }
    o.push(ball(0.14, 0.06, 0.14, 0, 0.8, 0, 'pot'), ball(0.045, 0.045, 0.045, 0.04, 0.85, 0.02, 'fruit'), ball(0.043, 0.043, 0.043, -0.045, 0.85, 0.01, 'fruit'), ball(0.045, 0.043, 0.045, 0, 0.85, -0.05, 'fruit2'));
    return o;
  },
  sideboard: ({ w, d }) => [box(w, 0.6, d, 0, 0.46, 0, 'wood', 0.012), ...Array.from({ length: Math.round(w / 0.5) }, (_, i, A) => 0).map((_, i, A) => box(w / A.length - 0.01, 0.55, 0.014, -w / 2 + (w / A.length) * (i + 0.5), 0.46, d / 2 + 0.003, 'wood', 0.004)), ...legs(w, d, 0.17, 0.018, 'metal', 0.08), cyl(0.05, 0.07, 0.24, -w * 0.3, 0.88, 0, 'pot'), box(0.26, 0.03, 0.2, w * 0.25, 0.775, 0, 'book1', 0.004), ball(0.09, 0.09, 0.09, w * 0.25, 0.87, 0, 'accent')],
  console: ({ w, d }) => [box(w, 0.03, d, 0, 0.8, 0, 'wood', 0.008), box(w - 0.08, 0.02, d - 0.04, 0, 0.22, 0, 'wood', 0.006), ...legs(w, d, 0.79, 0.013, 'metal', 0.03), ball(0.1, 0.05, 0.08, w * 0.25, 0.85, 0, 'pot'), cyl(0.045, 0.055, 0.2, -w * 0.28, 0.915, 0, 'accent'), box(0.3, 0.2, 0.22, -w * 0.2, 0.33, 0, 'basket', 0.03), { k: 'disc', s: [Math.min(0.32, w * 0.35), 0.02], p: [0, 1.52, -d / 2 + 0.015], m: 'mirror' }],
  art: ({ w, h, y0 = 0, tone = 0 }) => [box(w, h, 0.025, 0, h / 2, 0, tone % 2 ? 'wood' : 'black', 0.004), { k: 'canvas', s: [w - 0.05, h - 0.05], p: [0, h / 2, 0.016], m: 'art' + (tone % 4) }],
  mirror: ({ w, h, round = true }) => (round ? [{ k: 'disc', s: [w / 2, 0.02], p: [0, h / 2, 0], m: 'brass' }, { k: 'disc', s: [w / 2 - 0.014, 0.012], p: [0, h / 2, 0.009], m: 'mirror' }] : [box(w, h, 0.02, 0, h / 2, 0, 'brass', 0.004), box(w - 0.03, h - 0.03, 0.01, 0, h / 2, 0.009, 'mirror', 0.002)]),
  clock: ({ w }) => [{ k: 'disc', s: [w / 2, 0.03], p: [0, w / 2, 0], m: 'black' }, { k: 'disc', s: [w / 2 - 0.012, 0.014], p: [0, w / 2, 0.01], m: 'white' }, box(0.012, w * 0.3, 0.004, 0, w / 2 + w * 0.13, 0.02, 'black', 0.001), box(w * 0.22, 0.012, 0.004, w * 0.09, w / 2, 0.02, 'black', 0.001)],
  ledge: ({ w, seed = 3 }) => [box(w, 0.03, 0.19, 0, 0, 0.085, 'wood', 0.005), box(0.02, 0.09, 0.14, -w / 2 + 0.12, -0.05, 0.08, 'brass', 0.003), box(0.02, 0.09, 0.14, w / 2 - 0.12, -0.05, 0.08, 'brass', 0.003), ...books(w * 0.52, 0.27, 0.17, -w * 0.2, 0.017, 0.085, seed), cyl(0.045, 0.055, 0.15, w * 0.2, 0.09, 0.085, 'pot'), ...plant(0.36, seed + 5, 0.06).map((q) => ({ ...q, p: [q.p[0] + w * 0.38, q.p[1] + 0.015, q.p[2] + 0.09] }))],
  sconce: () => [box(0.07, 0.12, 0.02, 0, 0, 0.01, 'brass', 0.006), cyl(0.008, 0.008, 0.09, 0, 0.02, 0.06, 'brass', { rx: Math.PI / 2 }), cyl(0.05, 0.075, 0.13, 0, 0.05, 0.12, 'shade', { seg: 22, open: true, light: 0.3 })],
  towels: ({ w }) => [cyl(0.01, 0.01, w, 0, 0, 0.07, 'brass', { rz: Math.PI / 2 }), ...[-1, 1].map((s) => cyl(0.009, 0.009, 0.07, s * (w / 2 - 0.02), 0, 0.035, 'brass', { rx: Math.PI / 2 })), box(w * 0.42, 0.62, 0.035, -w * 0.22, -0.29, 0.072, 'towel', 0.014), box(w * 0.36, 0.44, 0.04, w * 0.22, -0.2, 0.072, 'towel2', 0.014), box(w * 0.37, 0.03, 0.044, w * 0.22, -0.36, 0.072, 'towel', 0.004)],
  mat: ({ w, d }) => [box(w, 0.018, d, 0, 0.009, 0, 'towel', 0.008), box(w - 0.12, 0.004, d - 0.12, 0, 0.0185, 0, 'towel2', 0.002)],
  bottles: ({ w }) => [box(w, 0.025, 0.13, 0, 0, 0.065, 'stone', 0.004), cyl(0.026, 0.03, 0.16, -w * 0.3, 0.092, 0.065, 'glass1'), cyl(0.012, 0.012, 0.035, -w * 0.3, 0.19, 0.065, 'black'), cyl(0.03, 0.032, 0.1, -w * 0.08, 0.062, 0.065, 'pot'), ...plant(0.26, 4, 0.045).map((q) => ({ ...q, p: [q.p[0] + w * 0.24, q.p[1] + 0.012, q.p[2] + 0.065] }))],
  hamper: ({ w, h }) => [cyl(w / 2, w / 2.25, h - 0.04, 0, h / 2 - 0.02, 0, 'basket', { seg: 26 }), cyl(w / 2 + 0.008, w / 2 + 0.008, 0.035, 0, h - 0.02, 0, 'wood', { seg: 26 }), ball(0.015, 0.015, 0.015, 0, h + 0.005, 0, 'black')],
  curtain: ({ w, h }) => [{ k: 'curtain', s: [w, h], p: [0, h / 2, 0], m: 'curtain' }],
  rod: ({ w, h }) => [cyl(0.012, 0.012, w, 0, h - 0.03, 0, 'metal', { rz: Math.PI / 2 })],
  counter: ({ w, d, upper, gap }) => {
    const n = Math.max(1, Math.round(w / 0.6)), o = [box(w, 0.1, d - 0.08, 0, 0.05, -0.04, 'black', 0.002), box(w, 0.76, d - 0.03, 0, 0.48, -0.015, 'kitchen', 0.004), box(w + 0.005, 0.035, d + 0.012, 0, 0.8825, 0.006, 'worktop', 0.005)];
    for (let i = 0; i < n; i++) { const x = -w / 2 + (w / n) * (i + 0.5); o.push(box(w / n - 0.006, 0.735, 0.018, x, 0.48, d / 2 - 0.022, 'kitchen', 0.003), box(Math.min(0.18, w / n - 0.1), 0.01, 0.022, x, 0.8, d / 2 - 0.006, 'brass', 0.003)); }
    if (upper) { o.push(box(w, 0.52, 0.012, 0, 1.16, -d / 2 + 0.008, 'splash', 0.002)); for (let i = 0; i < n; i++) { const x = -w / 2 + (w / n) * (i + 0.5); if (gap !== undefined && Math.abs(x - gap) < 0.36) continue; o.push(box(w / n - 0.004, 0.72, 0.33, x, 1.78, -d / 2 + 0.17, 'kitchen', 0.004), box(w / n - 0.01, 0.7, 0.016, x, 1.78, -d / 2 + 0.34, 'kitchen', 0.003)); } o.push(box(w - 0.05, 0.012, 0.03, 0, 1.415, -d / 2 + 0.22, 'strip', 0.002, { light: 0.5 })); }
    return o;
  },
  sink: ({ w, d }) => [box(w, 0.006, d, 0, 0.9035, 0, 'metal', 0.003), box(w - 0.06, 0.004, d - 0.08, 0, 0.9075, 0.01, 'steel', 0.002), cyl(0.013, 0.015, 0.26, 0, 1.03, -d / 2 + 0.03, 'metal'), cyl(0.011, 0.011, 0.17, 0, 1.155, -d / 2 + 0.11, 'metal', { rx: Math.PI / 2 })],
  hob: ({ w, d }) => [box(w, 0.008, d, 0, 0.9045, 0, 'screen', 0.003), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => cyl(0.085, 0.085, 0.002, i * w * 0.23, 0.91, j * d * 0.23, 'black', { seg: 28 }))],
  hood: ({ w }) => [box(w, 0.06, 0.45, 0, 1.6, 0, 'metal', 0.01), box(0.26, 0.9, 0.24, 0, 2.08, -0.08, 'metal', 0.006)],
  range: ({ w, d }) => [box(w, 0.9, d, 0, 0.45, 0, 'white', 0.015), box(w - 0.12, 0.38, 0.01, 0, 0.42, d / 2 + 0.002, 'screen', 0.01), cyl(0.01, 0.01, w - 0.16, 0, 0.68, d / 2 + 0.03, 'metal', { rz: Math.PI / 2 }), box(w, 0.1, 0.03, 0, 0.95, -d / 2 + 0.02, 'white', 0.01), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => cyl(0.08, 0.08, 0.012, i * w * 0.22, 0.906, j * d * 0.2, 'black', { seg: 24 }))],
  fridge: ({ w, d, h }) => [box(w, h, d - 0.03, 0, h / 2, -0.015, 'metal', 0.015), box(w - 0.004, h * 0.62, 0.03, 0, h * 0.68, d / 2 - 0.012, 'metal', 0.012), box(w - 0.004, h * 0.34, 0.03, 0, h * 0.185, d / 2 - 0.012, 'metal', 0.012), box(0.016, 0.42, 0.03, -w / 2 + 0.06, h * 0.62, d / 2 + 0.02, 'steel', 0.006)],
  bath: ({ w, d }) => { const L = Math.max(w, d), S = Math.min(w, d), t = 0.07, q = [box(L, 0.52, t, 0, 0.28, -S / 2 + t / 2, 'ceramic', 0.03), box(L, 0.52, t, 0, 0.28, S / 2 - t / 2, 'ceramic', 0.03), box(t, 0.52, S, -L / 2 + t / 2, 0.28, 0, 'ceramic', 0.03), box(t, 0.52, S, L / 2 - t / 2, 0.28, 0, 'ceramic', 0.03), box(L - t, 0.12, S - t, 0, 0.08, 0, 'ceramic', 0.02), box(L - 2 * t, 0.01, S - 2 * t, 0, 0.36, 0, 'water', 0.002), cyl(0.012, 0.012, 0.2, -L / 2 + 0.05, 0.64, 0, 'metal'), cyl(0.011, 0.011, 0.14, -L / 2 + 0.11, 0.73, 0, 'metal', { rz: Math.PI / 2 }), box(0.34, 0.03, S + 0.02, L * 0.24, 0.555, 0, 'wood', 0.006)]; return w >= d ? q : q.map((s) => ({ ...s, p: [s.p[2], s.p[1], s.p[0]], ry: (s.ry || 0) + Math.PI / 2 })); },
  shower: ({ w, d }) => [box(w, 0.05, d, 0, 0.025, 0, 'ceramic', 0.01), box(w, 1.95, 0.008, 0, 1.02, d / 2 - 0.004, 'pane', 0.001), box(0.02, 1.97, 0.02, -w / 2 + 0.01, 1.02, d / 2 - 0.005, 'metal', 0.003), cyl(0.01, 0.01, 1.1, 0, 1.6, -d / 2 + 0.05, 'metal'), cyl(0.11, 0.11, 0.012, 0, 2.13, -d / 2 + 0.24, 'metal', { seg: 28 }), cyl(0.01, 0.01, 0.2, 0, 2.15, -d / 2 + 0.14, 'metal', { rx: Math.PI / 2 })],
  toilet: ({ d }) => [box(0.37, 0.36, 0.17, 0, 0.6, -d / 2 + 0.1, 'ceramic', 0.03), box(0.39, 0.03, 0.19, 0, 0.795, -d / 2 + 0.1, 'ceramic', 0.012), ball(0.19, 0.12, 0.27, 0, 0.32, d / 2 - 0.3, 'ceramic'), cyl(0.12, 0.13, 0.3, 0, 0.15, d / 2 - 0.36, 'ceramic', { seg: 28 }), { k: 'cyl', s: [0.19, 0.19, 0.035], p: [0, 0.425, d / 2 - 0.29], m: 'ceramic', seg: 32, sz: 1.32 }],
  basin: ({ w, d }) => [box(w, 0.42, d - 0.03, 0, 0.58, -0.015, 'vanity', 0.008), box(w - 0.02, 0.19, 0.014, 0, 0.69, d / 2 - 0.02, 'vanity', 0.003), box(w - 0.02, 0.19, 0.014, 0, 0.48, d / 2 - 0.02, 'vanity', 0.003), box(w + 0.01, 0.07, d, 0, 0.83, 0, 'ceramic', 0.02), box(w * 0.62, 0.006, d * 0.55, 0, 0.8665, 0.03, 'steel', 0.002), cyl(0.012, 0.014, 0.16, 0, 0.94, -d / 2 + 0.07, 'metal'), cyl(0.01, 0.01, 0.12, 0, 1.015, -d / 2 + 0.12, 'metal', { rx: Math.PI / 2 }), box(Math.min(0.75, w), 0.75, 0.015, 0, 1.52, -d / 2 + 0.012, 'mirror', 0.004), box(Math.min(0.6, w * 0.8), 0.04, 0.05, 0, 1.96, -d / 2 + 0.035, 'strip', 0.01, { light: 0.6 })],
  washer: ({ w, d }) => [box(w, 0.82, d - 0.02, 0, 0.41, -0.01, 'white', 0.015), box(w + 0.02, 0.035, d + 0.02, 0, 0.84, 0, 'wood', 0.006), { k: 'cyl', s: [0.17, 0.17, 0.02], p: [0, 0.44, d / 2 + 0.008], m: 'metal', rx: Math.PI / 2, seg: 32 }, { k: 'cyl', s: [0.13, 0.13, 0.026], p: [0, 0.44, d / 2 + 0.01], m: 'screen', rx: Math.PI / 2, seg: 32 }, box(w - 0.08, 0.07, 0.008, 0, 0.77, d / 2 + 0.002, 'steel', 0.002)],
  fireplace: ({ w, d, h }) => [box(w, h, d * 0.72, 0, h / 2, -d * 0.14, 'wall', 0.004), box(w * 0.92, 1.12, d * 0.3, 0, 0.56, d * 0.32, 'brick', 0.006), box(w * 0.5, 0.68, 0.02, 0, 0.36, d * 0.475, 'soot', 0.003), box(w * 1.04, 0.07, d * 0.5, 0, 1.17, d * 0.3, 'wooddark', 0.012), box(w, 0.03, 0.42, 0, 0.015, d / 2 + 0.18, 'stone', 0.006), ...[-0.12, 0.02, 0.14].map((x, i) => cyl(0.04, 0.045, 0.42, x * 0.6, 0.1 + i * 0.035, d * 0.49 + 0.05, 'bark', { rz: Math.PI / 2, ry: 0.25 * (i - 1) })), { k: 'ball', s: [0.13, 0.1, 0.05], p: [0, 0.2, d * 0.49 + 0.03], m: 'fire', light: 0.8 }],
  bench: ({ w, d }) => [box(w, 0.06, d, 0, 0.43, 0, 'wood', 0.012), ...legs(w, d, 0.4, 0.02, 'metal', 0.06), box(w - 0.06, 0.06, d - 0.04, 0, 0.485, 0, 'fabric', 0.028)],
  // something low and solid the plan does not name: a plain wooden cabinet
  block: ({ w, d, h }) => { const n = Math.max(1, Math.round(w / 0.5)), k = (w - 0.02) / n; return [box(w, h - 0.03, d - 0.02, 0, (h - 0.03) / 2, -0.01, 'vanity', 0.004), box(w + 0.01, 0.03, d + 0.01, 0, h - 0.015, 0, 'worktop', 0.006), ...Array.from({ length: n }, (_, i) => box(k - 0.008, h - 0.12, 0.016, -w / 2 + 0.01 + k * (i + 0.5), h / 2 + 0.01, d / 2 - 0.012, 'vanity', 0.004)), ...Array.from({ length: n }, (_, i) => box(0.12, 0.012, 0.018, -w / 2 + 0.01 + k * (i + 0.5), h - 0.12, d / 2 + 0.004, 'black', 0.003))]; },
  column: ({ w, d, h }) => (Math.abs(w - d) < 0.06 ? [cyl(w / 2, w / 2, h, 0, h / 2, 0, 'wooddark', { seg: 28 })] : [box(w, h, d, 0, h / 2, 0, 'wall', 0.004)]),
  lounger: ({ w, d }) => [box(w, 0.05, d * 0.62, 0, 0.32, d * 0.15, 'wood', 0.012), box(w - 0.06, 0.09, d * 0.6, 0, 0.39, d * 0.15, 'linen', 0.04), box(w, 0.6, 0.05, 0, 0.6, -d * 0.27, 'wood', 0.012, { rx: -0.35 }), box(w - 0.06, 0.55, 0.09, 0, 0.62, -d * 0.2, 'linen', 0.04, { rx: -0.35 }), ...legs(w, d * 0.8, 0.31, 0.02, 'wood', 0.05)],
  stool: ({ w }) => [cyl(w / 2, w / 2, 0.03, 0, 0.44, 0, 'wood', { seg: 32 }), ...legs(w * 0.9, w * 0.9, 0.43, 0.012, 'metal', 0.06), ball(0.06, 0.09, 0.06, 0, 0.54, 0, 'pot')],
  coats: ({ w }) => [box(w, 0.09, 0.022, 0, 1.68, 0, 'wood', 0.005), ...Array.from({ length: Math.round(w / 0.17) }, (_, i) => cyl(0.012, 0.012, 0.07, -w / 2 + 0.09 + i * 0.17, 1.67, 0.04, 'metal', { rx: Math.PI / 2 })), box(0.34, 0.85, 0.09, -w / 2 + 0.2, 1.22, 0.06, 'accent', 0.045), box(0.3, 0.72, 0.08, -w / 2 + 0.52, 1.28, 0.06, 'linen', 0.04)],
};

/** All shapes of an item, in item space. */
export function shapesOf(item, more = null) { const f = more?.(item) || MODELS[item.type]; return f ? f(item) : MODELS.block(item); }

/** The same as plain boxes, for tracing light. */
export function boxesOf(item) {
  const out = [];
  for (const q of shapesOf(item)) {
    if (['leaf', 'canvas', 'disc'].includes(q.k) || q.m === 'pane' || q.light || q.m === 'rug' || q.m === 'rug2') continue;
    let s = q.s; if (q.k === 'cyl') s = [Math.max(q.s[0], q.s[1]) * 1.75, q.s[2], Math.max(q.s[0], q.s[1]) * 1.75]; if (q.k === 'ball') s = q.s.map((v) => v * 1.6); if (q.k === 'curtain') s = [q.s[0], q.s[1], 0.05];
    if (Math.max(...s) < 0.09) continue;
    out.push({ s, p: q.p, ry: q.ry || 0, rx: q.rx || 0, rz: q.rz || 0, m: q.m });
  }
  return out;
}
export const lightsOf = (item) => shapesOf(item).filter((q) => q.light).map((q) => ({ p: q.p, power: q.light, size: Math.max(0.06, q.s[0]) }));
