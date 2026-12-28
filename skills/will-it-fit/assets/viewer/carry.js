// Adds the item to the page: it is carried in along the way that was worked out, every door shows its verdict,
// and a panel gives both answers. Loaded by the viewer as its plug-in.
import * as THREE from 'three';
import { itemMesh } from './mesh.js';
import { cutaway } from './materials.js';

const HUE = { yes: 0x1f9d57, close: 0xe39a12, no: 0xd5372b, wait: 0xf4efe6 }, BLUE = 0x2459d8, CSS = { yes: '#1b8a4c', close: '#a86a00', no: '#c22f24' };
const cm = (m) => { const v = Math.abs(Math.round(m * 1000) / 10); return v >= 20 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1); }, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);

export const mode = 'carry';
/** A plain body with a softer band, for things that need no model: a mattress, a box. */
function solid({ w, d, h }) {
  const P = [], N = [], C = [], I = [], a = new THREE.Color(BLUE), b = new THREE.Color(0x5b86f0), H = [0, 0.42, 0.58, 1];
  const quad = (q, n, c) => { const k = P.length / 3; for (const p of q) { P.push(...p); N.push(...n); C.push(c.r, c.g, c.b); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }, x = w / 2, z = d / 2;
  for (let i = 0; i < 3; i++) { const l = H[i] * h, u = H[i + 1] * h, c = i === 1 ? b : a; quad([[-x, l, z], [x, l, z], [x, u, z], [-x, u, z]], [0, 0, 1], c); quad([[x, l, -z], [-x, l, -z], [-x, u, -z], [x, u, -z]], [0, 0, -1], c); quad([[x, l, z], [x, l, -z], [x, u, -z], [x, u, z]], [1, 0, 0], c); quad([[-x, l, -z], [-x, l, z], [-x, u, z], [-x, u, -z]], [-1, 0, 0], c); }
  quad([[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]], [0, 1, 0], b); quad([[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]], [0, -1, 0], a);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })); m.castShadow = true; m.frustumCulled = false; return m;
}
export function start(ctx) {
  const { uniforms, data, floors, home, renderer, S, me, orbit, go, aspect, wake, ask, calm, $ } = ctx, D = data.plug, F = D.frames, last = F.length - 1, stop = D.stop ?? last, W = D.words;
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
#fit{position:fixed;left:max(20px,env(safe-area-inset-left));top:84px;width:316px;padding:14px 16px 12px;font-size:13.5px}
#fit h2{font:600 15.5px/1.3 ui-serif,Georgia,serif;margin:0 0 8px}#fit section{border-top:1px solid var(--line);padding:9px 0 7px}#fit section b{display:block;font-weight:600}
#fit em{font-style:normal;font-weight:700;font-size:17px;display:flex;align-items:center;gap:7px;margin:1px 0 2px}#fit em i{width:11px;height:11px;border-radius:50%;background:currentColor}
#fit p{margin:2px 0;color:var(--soft)}#fit .tape{color:var(--ink);background:rgba(227,154,18,.16);border-radius:8px;padding:7px 9px;margin-top:6px}
#fit .play{display:flex;gap:9px;align-items:center;border-top:1px solid var(--line);padding-top:10px}#fit .play button{background:var(--ink);color:var(--paper,#fff);border-radius:8px;height:34px;min-width:74px;padding:0 13px}body.eve #fit .play button{color:#201d1a}
#fit input{flex:1;min-width:0;accent-color:#2459d8}#fit .spots{display:flex;gap:5px;margin-top:6px}#fit .spots button{border:1px solid var(--line);border-radius:7px;padding:2px 9px}#fit .spots button[aria-pressed=true]{background:#2459d8;color:#fff}
.gate{position:fixed;left:0;top:0;transform:translate(-50%,-100%);color:#fff;border-radius:9px;padding:5px 11px 6px;font-size:13px;line-height:1.25;white-space:nowrap;opacity:0;transition:opacity .35s;pointer-events:none;box-shadow:0 3px 14px rgba(0,0,0,.25)}.gate strong{display:block;font-size:17px}
#head{padding:8px 13px;margin:-6px 0 0 -6px;background:var(--card);border-radius:12px}
body.walk #fit,body.plan #fit .tape{display:none}
@media(max-width:700px),(max-height:620px){#fit{top:auto;left:10px;right:10px;width:auto;bottom:calc(max(18px,env(safe-area-inset-bottom)) + 62px);padding:9px 12px}#fit h2,#fit p,#fit .spots{display:none}#fit .tape{display:none}#fit section{display:inline-block;width:49%;border:0;padding:0 0 6px;font-size:12px}#fit em{font-size:14px}#about{display:none}.gate{font-size:11px;padding:3px 8px}.gate strong{font-size:14px}}` }));

  // ---- the item ---------------------------------------------------------------
  cutaway(ctx.mats);
  const it = D.item, item = it.type === 'plain' ? solid(it) : itemMesh({ type: it.type, w: it.w, d: it.d, h: it.h, tone: 0 }, (m, hex) => (['accent', 'linen', 'accent2', 'duvet'].includes(m) ? 0x5b86f0 : ['wooddark', 'black', 'metal'].includes(m) ? 0x1b2c5e : BLUE)), group = new THREE.Group();
  item.geometry.computeBoundingBox(); { const b = item.geometry.boundingBox; item.scale.set(it.w / (b.max.x - b.min.x), it.h / (b.max.y - b.min.y), it.d / (b.max.z - b.min.z)); item.position.set((-(b.max.x + b.min.x) / 2) * item.scale.x, -b.min.y * item.scale.y, (-(b.max.z + b.min.z) / 2) * item.scale.z); }
  const blue = item.geometry.attributes.color, red = new THREE.BufferAttribute(new Float32Array(blue.count * 3), 3); { const c = new THREE.Color(HUE.no); for (let i = 0; i < blue.count; i++) { const l = 0.45 + 0.9 * Math.min(1, blue.getX(i) + blue.getY(i)); red.setXYZ(i, c.r * l, c.g * l, c.b * l); } } let isRed = false;
  item.material.emissive = new THREE.Color(BLUE); item.material.emissiveIntensity = 0.12; group.add(item); home.add(group);
  const glow = (hex, opacity) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: hex, emissiveIntensity: 1, transparent: true, opacity, toneMapped: false, depthWrite: false });
  const slab = (w, h, d, x, y, z) => { const g = new THREE.BufferGeometry(), P = [], I = []; for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) P.push(x + (i - 0.5) * w, y + (j - 0.5) * h, z + (k - 0.5) * d); for (const q of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  const pin = (state, name, spare, high, worst, both) => { const e = document.createElement('div'); e.className = 'gate'; e.style.background = CSS[state]; const b = document.createElement('strong'); b.textContent = `${cm(spare)} cm ${spare < 0 ? 'too tight' : 'to spare'}`; e.append(b, `${name.replace(/^the /, '').replace(/^./, (c) => c.toUpperCase())}${high ? ', height' : ''}${both ? ', both doors open' : ''}${worst ? ' (tightest)' : ''}`); document.body.append(e); return e; };

  // ---- doors light up as it comes through ----------------------------------------
  const near = (p, y) => { let best = 0, bd = 1e9; F.forEach((f, i) => { const d = Math.hypot(f[8] - p[0], f[10] - p[1]) + Math.abs(f[9] - y - 1) * 0.6; if (d < bd) { bd = d; best = i; } }); return best; };
  const gates = D.gates.map((g) => { const m = glow(HUE.wait, 0.5), G = new THREE.Group(), k = 0.06, z = g.t + 0.03; for (const q of [slab(k, g.h + k, z, -g.w / 2 - k / 2, (g.h + k) / 2, 0), slab(k, g.h + k, z, g.w / 2 + k / 2, (g.h + k) / 2, 0), slab(g.w, k, z, 0, g.h + k / 2, 0), slab(g.w, 0.012, z, 0, 0.012, 0)]) { const e = new THREE.Mesh(q, m); e.renderOrder = 6; G.add(e); } G.position.set(g.at[0], g.y, g.at[1]); G.rotation.y = -Math.atan2(g.d[1], g.d[0]); home.add(G); return { ...g, m, G, i: near(g.at, g.y), e: pin(g.state, g.name, g.spare, g.high, g.worst, g.both), top: [g.at[0], g.y + g.h + 0.3, g.at[1]] }; });
  if (D.tight) gates.push({ ...D.tight, worst: true, floor: -1, m: null, i: near([D.tight.at[0], D.tight.at[2]], D.tight.at[1]), e: pin(D.tight.state, D.tight.text, D.tight.spare, false, true), top: [D.tight.at[0], D.tight.at[1] + 1.6, D.tight.at[2]] });

  // ---- the way, as a ribbon on the floor --------------------------------------------
  const ribbon = glow(BLUE, 0.4); if (F.length > 1) { const P = [], I = [], half = 0.05; let at = null; F.forEach((f) => { const x = f[8], z = f[10], y = f[11] ? Math.min(f[2], f[9]) - 0.1 : floors.reduce((s, q) => (q.f.y <= f[9] ? q.f.y : s), 0) + 0.025; if (at && Math.hypot(x - at[0], z - at[1]) < 0.12) return; const d = at ? [x - at[0], z - at[1]] : [F[Math.min(last, 8)][8] - x, F[Math.min(last, 8)][10] - z], l = Math.hypot(...d) || 1; P.push(x - (d[1] / l) * half, y, z + (d[0] / l) * half, x + (d[1] / l) * half, y, z - (d[0] / l) * half); const n = P.length / 3; if (at) I.push(n - 4, n - 3, n - 2, n - 3, n - 1, n - 2); at = [x, z]; }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); ribbon.side = THREE.DoubleSide; const m = new THREE.Mesh(g, ribbon); m.renderOrder = 5; home.add(m); }

  // ---- time: slower where it is tight ---------------------------------------------------
  const T = [0]; for (let i = 1; i <= stop; i++) { const c = Math.min(F[i][12], F[i - 1][12]), pace = 1.15 * (0.42 + 0.58 * ease(clamp((c - 0.01) / 0.1, 0, 1))); T.push(T[i - 1] + (F[i][0] - F[i - 1][0]) / pace); } const raw = T[stop] || 1, squeeze = clamp(raw, 7, 20) / raw, end = raw * squeeze; for (let i = 0; i < T.length; i++) T[i] *= squeeze;
  const A = new THREE.Quaternion(), B = new THREE.Quaternion(), C = new THREE.Vector3(), shown = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(); let now = 0, playing = !calm && last > 0, place = 0, zoom = 1, turned = 0, first = true, level = 0;
  const free = (k) => { const p = D.places[k]; group.position.set(p.c[0], p.y, p.c[1]); group.quaternion.setFromAxisAngle(UP, -p.angle); C.set(p.c[0], p.y + it.h / 2, p.c[1]); level = p.floor; };
  const put = (t) => {
    if (last < 1) { if (D.places.length) free(place); else group.visible = false; return 0; }
    let i = 1; while (i < stop && T[i] < t) i++; const a = F[i - 1], b = F[i], k = clamp((t - T[i - 1]) / (T[i] - T[i - 1] || 1), 0, 1), mix = (n) => a[n] + (b[n] - a[n]) * k;
    A.set(a[4], a[5], a[6], a[7]); B.set(b[4], b[5], b[6], b[7]); A.slerp(B, k); C.set(mix(8), mix(9), mix(10)); V.set(0, it.h / 2, 0).applyQuaternion(A); group.quaternion.copy(A); group.position.copy(C).sub(V); level = floors.reduce((s, q, n) => (C.y - it.h / 2 > q.f.y - 0.9 ? n : s), 0); return i - 1 + k;
  };

  // ---- the panel ----------------------------------------------------------------------------
  const box = document.createElement('div'); box.id = 'fit'; box.className = 'card'; const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }; box.append(el('h2', W.title));
  for (const [q, a] of [['Does it stand in the room?', W.stand], ['Can it be carried there?', W.carry]]) { const s = el('section'), m = el('em'); m.style.color = CSS[a.answer]; m.append(el('i'), a.word); s.append(el('b', q), m, ...a.lines.map((l) => el('p', l))); if (a === W.carry && W.tape) s.append(el('p', `Measure ${W.tape}`, 'tape')); if (a === W.stand && D.places.length > 1) { const d = el('div', '', 'spots'); D.places.forEach((_, k) => { const b = el('button', `Place ${k + 1}`); b.onclick = () => { place = k; playing = false; now = end; free(k); mark(); wake(); if (S.mode !== mode) go(mode); }; d.append(b); }); s.append(d); } box.append(s); }
  const bar = el('div', '', 'play'), btn = el('button', 'Pause'), pos = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1000, value: 0 }); pos.setAttribute('aria-label', 'Position along the way'); if (last > 0) { bar.append(btn, pos); box.append(bar); } document.body.append(box);
  const mark = () => { box.querySelectorAll('.spots button').forEach((b, k) => b.setAttribute('aria-pressed', k === place)); btn.textContent = playing ? 'Pause' : now >= end ? 'Play again' : 'Play'; }; mark();
  btn.onclick = () => { wake(); place = 0; if (now >= end) now = 0; playing = !playing; if (S.mode !== mode) go(mode); mark(); }; pos.oninput = () => { wake(); place = 0; playing = false; now = (pos.value / 1000) * end; if (S.mode !== mode) go(mode); mark(); };
  { const b = document.createElement('button'); b.dataset.mode = mode; b.title = 'Carry it in'; b.innerHTML = '<svg viewBox="0 0 20 20"><path d="M3 13V9a2 2 0 012-2h10a2 2 0 012 2v4M3 13h14v2H3zM10 5V1M7.500 3L10 .8 12.500 3"/></svg><span>Carry</span>'; b.onclick = () => { wake(); go(mode); }; $('#bar').prepend(b); }
  { const d = $('#about div'), h = el('h2', 'How the answers were worked out'), u = el('ul'); for (const t of [`Moves checked: ${D.moves.covered.join('; ')}.`, `Not checked: ${D.moves.not.join('; ')}.`, D.moves.taken]) u.append(el('li', t)); d.prepend(h, u); }

  // ---- every frame ---------------------------------------------------------------------------------
  // the camera swings round so that the item is seen from its front at the end, never from behind a wall
  const face = (k) => { const p = D.places[k]; if (!p) return 0; let d = (Math.atan2(-Math.sin(p.angle), Math.cos(p.angle)) - data.orbit) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d - clamp(d, -0.45, 0.45); };
  // door leaves on the way are lifted off, as the answer assumes
  const off = floors.flatMap((q) => q.doors.filter((x) => D.gates.some((g) => g.id === x.o.id && g.floor === q.f.index && g.both === undefined)).flatMap((x) => x.leaf.parts.map((p) => p.piv)));
  // a double door stands wide open, both leaves, because that is what the answer is about
  const pair = floors.flatMap((q) => q.doors.filter((x) => D.gates.some((g) => g.id === x.o.id && g.floor === q.f.index && g.both !== undefined)).map((x) => x.leaf));
  // other doors that would open into the way are shut
  const shut = floors.flatMap((q) => q.doors.filter((x) => x.o.style === 'hinged' && x.o.swing && !D.gates.some((g) => g.id === x.o.id)).filter((x) => { const k = x.o.swing * (x.w.t / 2 + x.o.width / 2), m = [x.o.at[0] + x.w.n[0] * k, x.o.at[1] + x.w.n[1] * k]; return F.some((f) => Math.abs(f[9] - q.f.y - 0.8) < 1.4 && Math.hypot(f[8] - m[0], f[10] - m[1]) < it.w / 2 + 0.25); }).map((x) => x.leaf));
  put(0); shown.copy(C);
  return {
    mode, opens: true, get state() { return { now, end, playing, level }; }, seek: (k) => { playing = false; place = 0; now = k * end; put(now); shown.copy(C); pos.value = k * 1000; mark(); }, play: () => { now = 0; playing = true; mark(); }, zoom: (f) => { zoom = clamp(zoom * f, 0.5, 2.2); },
    pose() {
      const fov = 32, v = Math.tan((fov * Math.PI) / 360), r = (Math.max(7.4, 2.6 * it.w) / 2 / v / Math.min(1, aspect() / 1.25)) * 0.62 * zoom, th = orbit.th + turned, ph = clamp(orbit.ph - 0.17, 0.2, 1.2), s = Math.sin(ph), wide = innerWidth > 700 && innerHeight > 620 ? 0.13 * r * Math.min(1.6, aspect()) * v * 2 : 0;
      V.set(shown.x - Math.cos(th) * wide, shown.y, shown.z + Math.sin(th) * wide); const p = new THREE.Vector3(V.x + r * s * Math.sin(th), V.y + r * Math.cos(ph), V.z + r * s * Math.cos(th)); M.lookAt(p, V, UP); return { p, q: new THREE.Quaternion().setFromRotationMatrix(M), fov };
    },
    frame(dt) {
      const on = S.mode === mode; if (on && playing && !S.fly) { now = Math.min(end, now + dt); if (now >= end) { playing = false; mark(); } pos.value = (now / end) * 1000; }
      let i = last; if (place && now >= end) free(place); else i = put(on || S.mode !== 'walk' ? now : stop === last ? end : now); shown.lerp(C, first ? 1 : 1 - Math.exp(-3.2 * dt)); first = false;
      const want = place ? face(place) : stop === last ? face(0) * ease(clamp((now / end - 0.55) / 0.4, 0, 1)) : 0; turned += (want - turned) * (1 - Math.exp(-3 * dt)); for (const p of off) p.visible = !on; for (const l of pair) l.wide = on ? 3.2 : null; for (const l of shut) l.wide = on ? 0 : null;
      const stuck = D.stop !== null && now >= end && !place; if (stuck !== isRed) { isRed = stuck; item.geometry.setAttribute('color', stuck ? red : blue); } item.material.emissive.setHex(stuck ? HUE.no : BLUE); item.material.emissiveIntensity = stuck ? 0.25 + 0.2 * Math.sin(performance.now() / 260) : 0.12; ribbon.opacity = on ? 0.4 : 0; group.visible = S.intro >= 1 && (last > 0 || D.places.length > 0);
      // floors above the item would hide it
      if (S.apart === 0) floors.forEach((q, n) => { q.group.visible = !on || n <= level; }); else floors.forEach((q) => { q.group.visible = true; });
      if (floors.length > 1 && S.apart > 0) group.visible = false;
      // walls and tall furniture between the camera and the item are cut away, down to a low edge
      uniforms.uSee.value = [C.x, C.y, C.z, on && group.visible && !S.fly ? Math.max(it.w, it.h, it.d) / 2 + 0.35 : 0]; uniforms.uSeeY.value = floors[level].f.y;
      if (on && !S.inside) renderer.shadowMap.needsUpdate = true;
      for (const g of gates) { const lit = (i >= g.i - 5 && (D.stop === null || g.i <= stop)) || (stuck && g.worst), seen = on && !S.fly && (g.floor < 0 || g.floor === level); if (g.m) { g.G.visible = on && g.floor <= level; g.m.emissive.setHex(lit ? HUE[g.state] : HUE.wait); g.m.opacity = lit ? 0.92 : 0.45; } g.lit = lit && seen; }
    },
    after(camera) { const taken = [], edge = innerWidth > 700 && innerHeight > 620 ? 440 : 0; for (const g of [...gates].sort((a, b) => (b.worst ? 1 : 0) - (a.worst ? 1 : 0) || b.i - a.i)) { if (!g.lit) { g.e.style.opacity = 0; continue; } V.set(...g.top).project(camera); const x = (V.x * 0.5 + 0.5) * innerWidth, y = (0.5 - V.y * 0.5) * innerHeight, hit = x < edge || x > innerWidth + 60 || taken.some((t) => Math.abs(t[0] - x) < 190 && Math.abs(t[1] - y) < 56); g.e.style.left = `${clamp(x, 100, innerWidth - 100)}px`; g.e.style.top = `${Math.max(60, y)}px`; g.e.style.opacity = V.z < 1 && !hit ? 1 : 0; if (!hit) taken.push([x, y]); } },
  };
}
