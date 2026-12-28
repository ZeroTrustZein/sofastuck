// Shot 2: the item is carried in, and the answer comes at the end.
import { clamp, mix, mix3, soft, ease, blur, sample, around, reach, turnTo } from './motion.mjs';

export const cm = (m) => { const v = Math.abs(Math.round(m * 1000) / 10); return v >= 20 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1); };
const capital = (s) => s.replace(/^the /, '').replace(/^./, (c) => c.toUpperCase());

/** The page moves the item by its own clock, which runs slower where it is tight. This is that clock: seconds at each step of the way. */
export function clock(frames, stop) {
  const smooth = (t) => t * t * (3 - 2 * t), T = [0];
  for (let i = 1; i <= stop; i++) { const c = Math.min(frames[i][12], frames[i - 1][12]), pace = 1.15 * (0.42 + 0.58 * smooth(clamp((c - 0.01) / 0.1))); T.push(T[i - 1] + (frames[i][0] - frames[i - 1][0]) / pace); }
  const raw = T[stop] || 1, squeeze = clamp(raw, 7, 20) / raw; return T.map((t) => t * squeeze);
}
/** The eight corners of the item at a place on the way (`i` may lie between two steps). */
export function corners(plug, i) {
  const F = plug.frames, a = F[Math.floor(i)], b = F[Math.min(F.length - 1, Math.floor(i) + 1)], k = i - Math.floor(i), c = [8, 9, 10].map((n) => mix(a[n], b[n], k)), s = Math.sign(a[4] * b[4] + a[5] * b[5] + a[6] * b[6] + a[7] * b[7]) || 1; let q = [4, 5, 6, 7].map((n) => mix(a[n], b[n] * s, k)); const l = Math.hypot(...q); q = q.map((v) => v / l);
  const turn = ([x, y, z]) => { const [u, v, w, r] = q, tx = 2 * (v * z - w * y), ty = 2 * (w * x - u * z), tz = 2 * (u * y - v * x); return [x + r * tx + v * tz - w * ty, y + r * ty + w * tx - u * tz, z + r * tz + u * ty - v * tx]; }, { w, d, h } = plug.item;
  return [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => { const p = turn([(x * w) / 2, (y * h) / 2, (z * d) / 2]); return p.map((v, n) => v + c[n]); })));
}

/** The question at the start. A name can be "Sofa", "Your sofa", "The big one", "Anna's desk" or "IKEA Kivik". */
export function question(name) {
  const n = name.trim(), first = n.split(/\s+/)[0], lower = /^[A-Z][a-z'\u2019-]*$/.test(first) && !/['\u2019]s$/.test(first) ? n[0].toLowerCase() + n.slice(1) : n, owned = /^(my|your|our|his|her|its|their|the|this|that|these|those|a|an)$/i.test(first) || /['\u2019]s$/.test(first);
  return `Will ${owned ? lower : `the ${lower}`} fit?`;
}
export function carryShot(home, { tall, captions = true, title = null } = {}) {
  const D = home.plug; if (!D?.frames) throw new Error('The shot "carry" needs a page from will-it-fit. This one has no item to carry.'); const F = D.frames, last = F.length - 1; if (last < 2) throw new Error('This page has no way in to film: the item could not be placed, or no way was searched for.');
  const stuck = D.stop !== null && D.stop !== undefined, stop = stuck ? D.stop : last, T = clock(F, stop), end = T[stop], aspect = tall ? 9 / 16 : 16 / 9, fov = tall ? 38 : 30;
  // ---- time ----
  const lead = 0.35, retry = stuck ? 0.95 : 0, stay = stuck ? 2.4 : 1.95, go = clamp(end / 3.2, 8.02 - lead - retry - stay, 8.5), hit = lead + go, answer = hit + retry, seconds = answer + stay;
  const index = (now) => { let i = 1; while (i < stop && T[i] < now) i++; return i - 1 + clamp((now - T[i - 1]) / (T[i] - T[i - 1] || 1)); };
  // how far back it is pulled before the second try, as a time on the page's clock
  let j = stop; while (j > 1 && F[stop][0] - F[j][0] < 0.34) j--; const back = end - T[j];
  const nowAt = (t) => { if (t < lead) return 0; if (t < hit) { const u = (t - lead) / go; return end * (stuck ? Math.sin((u * Math.PI) / 2) * 0.25 + 0.75 * u : mix(u, soft(u), 0.8)); } if (!stuck) return end; const u = t - hit; return u < 0.12 ? end : u < 0.5 ? end - back * soft((u - 0.12) / 0.38) : u < 0.62 ? end - back : end - back * (1 - Math.pow(clamp((u - 0.62) / (retry - 0.62)), 2)); };
  // ---- camera: follows calmly, closes in for the answer ----
  const step = 1 / 30, n = Math.ceil(seconds / step) + 1, mid = Array.from({ length: n }, (_, i) => { const t = i * step, k = index(nowAt(t > hit ? hit : t)); return sample(F.map((f) => [f[8], f[9], f[10]]), k); }), way = blur(mid, 9);
  const gate = D.gates.find((g) => g.worst) || (D.tight && { ...D.tight, at: [D.tight.at[0], D.tight.at[2]], y: D.tight.at[1] - 1 }) || D.gates[D.gates.length - 1], tight = stuck && gate ? [gate.at[0], (gate.y || 0) + 1, gate.at[1]] : null;
  // Which side to look from. An upright picture has room for a long item only when it points away from the camera, so the camera goes behind it.
  const size = Math.max(D.item.w, D.item.d, D.item.h), view = home.orbit, tail = F[stop], nose = tight || [tail[8], 0, tail[10]], e = F[Math.max(0, j - 12)], behind = Math.atan2(e[8] - nose[0], e[10] - nose[2]), P = D.places[0], facingIt = P ? Math.atan2(-Math.sin(P.angle), Math.cos(P.angle)) : view;
  const lean = (to, most) => view + clamp(turnTo(to, view) - view, -most, most), front = stuck ? lean(behind, tall ? 1.25 : 0.12) : lean(facingIt, 0.8);
  const b = home.house.bounds, whole = [b[0], b[2]].flatMap((x) => [b[1], b[3]].flatMap((z) => [0, 2.4].map((y) => [x, y, z]))), heart = [(b[0] + b[2]) / 2, 0.6, (b[1] + b[3]) / 2];
  const window = tall ? [0.07, 0.27, 0.93, 0.8] : [0.1, 0.06, 0.9, 0.8], thFar = view - 0.42, phFar = tall ? 0.5 : 0.72, far = reach(whole, heart, thFar, phFar, fov, aspect, window) * 0.66;
  const path = Array.from({ length: n }, (_, i) => {
    const t = i * step, p = way[i], fin = ease((t - hit + 1.1) / 1.8), box = corners(D, index(nowAt(Math.min(t, hit)))), hold = tight ? [...box, [tight[0], (gate.y || 0) + (gate.h || 2), tight[2]]] : box, to = tight ? mix3(p, mix3(p, tight, 0.5), fin) : p;
    const th = mix(view - 0.1, front, ease((t - 0.6) / (hit - 0.6))) + 0.05 * Math.max(0, t - hit), ph = mix(tall ? 0.6 : 0.74, tall ? 0.72 : 0.86, fin); return { to, th, ph, r: Math.max(size * 1.7, reach(fin > 0.3 ? hold : box, to, th, ph, fov, aspect, window)) };
  });
  // never closer than the item needs a little earlier or later, then smoothed: the distance changes calmly and nothing is cut off
  const need = path.map((_, i) => Math.max(...path.slice(Math.max(0, i - 12), i + 13).map((q) => q.r))), dist = blur(need, 9);
  const cam = (t) => { const x = t / step, dive = ease(t / 1.9), i = Math.floor(x), k = x - i, a = path[Math.min(n - 1, i)], c = path[Math.min(n - 1, i + 1)], push = 1 - 0.05 * ease((t - answer) / 2.4) * (stuck ? 1 : 0); return around(mix3(mix3(heart, a.to, 0.62), mix3(a.to, c.to, k), dive), mix(thFar, mix(a.th, c.th, k), dive), mix(phFar, mix(a.ph, c.ph, k), dive), mix(far, sample(dist, x) * push, dive), fov); };
  // ---- words ----
  const W = D.words, name = D.item.name.toLowerCase(), sizes = W.title.split(',').slice(1).join(',').trim(), said = [], pins = [];
  if (captions) {
    said.push({ big: title || question(D.item.name), small: sizes, from: 0, to: Math.min(3.2, hit - 0.5) });
    const a = W.carry.answer, g = D.gates.find((q) => q.worst) || D.tight, by = g && `${cm(g.spare)} cm ${g.spare < 0 ? 'too tight' : 'to spare'}`;
    if (a === 'yes') said.push({ big: W.carry.both ? 'Yes, with both doors open.' : 'Yes, it goes in.', small: by ? `Tightest spot: ${by}` : '', tone: 'yes', from: answer, to: seconds });
    else if (a === 'no') said.push({ big: 'No, it gets stuck.', small: g ? `${capital(g.name || g.text)}` : '', tone: 'no', from: answer + 0.45, to: seconds });
    else said.push({ big: 'Too close to call.', small: W.tape ? `Measure ${W.tape}` : '', tone: 'close', from: answer, to: seconds });
  }
  const near = (p, y) => { let best = 0, bd = 1e9; F.forEach((f, i) => { const d = Math.hypot(f[8] - p[0], f[10] - p[1]) + Math.abs(f[9] - y - 1) * 0.6; if (d < bd) { bd = d; best = i; } }); return best; }, when = (i) => { for (let t = 0; t < seconds; t += step) if (index(nowAt(t)) >= i) return t; return seconds; };
  const shown = [...D.gates.map((g) => ({ g, text: g.name + (g.high ? ', height' : '') + (g.both ? ', both doors open' : ''), at: [g.at[0], g.y + g.h + 0.12, g.at[1]], i: near(g.at, g.y) })), ...(D.tight ? [{ g: { ...D.tight, worst: true }, text: D.tight.text, at: [D.tight.at[0], D.tight.at[1] + 1.3, D.tight.at[2]], i: near([D.tight.at[0], D.tight.at[2]], D.tight.at[1]) }] : [])];
  for (const { g, text, at, i } of shown) { const held = stuck && g.worst; if (stuck && i > stop && !held) continue; const from = held ? answer : Math.max(0.5, when(Math.max(0, i - 5))); pins.push({ big: `${cm(g.spare)} cm ${g.spare < 0 ? 'too tight' : 'to spare'}`, small: held ? '' : capital(text), tone: g.state, at, from, to: held ? seconds : Math.min(seconds, from + 1.6) }); }
  const at = (t) => ({ mode: 'carry', cam: cam(t), now: nowAt(t), apart: 0, inside: 0, clear: mix(0.12, 1.15, ease((t - hit + 1.1) / 1.4)) });
  return { shot: 'carry', seconds, at, captions: said, pins, beats: [0, 0.35, ...pins.map((p) => p.from), hit, answer], end, index: (t) => index(nowAt(t)), notes: [`${name}, ${stuck ? 'up to where it gets stuck' : 'all the way in'}`] };
}
