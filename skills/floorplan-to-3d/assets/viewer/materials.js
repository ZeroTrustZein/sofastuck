// Surfaces of the page. Every texture is drawn here in code, at true size in metres.
import * as THREE from 'three';

const rng = (s) => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
function texture(c, metres, aniso, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / metres, 1 / metres); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function grain(ctx, x, y, w, h, R, dark, along = true, strength = 1) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const n = Math.round((along ? h : w) * 0.55);
  for (let i = 0; i < n; i++) {
    const p = R() * (along ? h : w), a = (0.03 + R() * 0.09) * strength; ctx.strokeStyle = R() < 0.72 ? rgb(...dark, a) : rgb(255, 235, 205, a * 0.7); ctx.lineWidth = 0.5 + R() * 1.6; ctx.beginPath();
    const L = along ? w : h, ph = R() * 6, am = 1 + R() * 3; for (let k = 0; k <= 8; k++) { const q = (k / 8) * L, o = Math.sin(ph + k * 0.7) * am; along ? ctx.lineTo(x + q, y + p + o) : ctx.lineTo(x + p + o, y + q); } ctx.stroke();
  }
  if (R() < 0.35) { const kx = x + R() * w, ky = y + R() * h; for (let r = 7; r > 1; r -= 1.6) { ctx.strokeStyle = rgb(...dark, 0.16); ctx.beginPath(); ctx.ellipse(kx, ky, along ? r * 2 : r, along ? r : r * 2, 0, 0, 7); ctx.stroke(); } }
  ctx.restore();
}
const TONES = { oak: [[193, 157, 115], [184, 147, 104], [201, 166, 125], [176, 139, 97], [189, 152, 108]], honey: [[176, 128, 82], [165, 117, 72], [184, 137, 91], [156, 109, 66], [171, 124, 77]], deck: [[158, 127, 98], [147, 117, 90], [168, 137, 107], [139, 110, 84]] };

function planks(tone, wide = 0.18, size = 1024, metres = 2.16, gap = 1.4) {
  const [c, x] = canvas(size), R = rng(7 + tone.length), S = size / metres, rows = Math.round(metres / wide), h = size / rows; const [rc, rx] = canvas(size);
  rx.fillStyle = 'rgb(255,150,0)'; rx.fillRect(0, 0, size, size);
  for (let r = 0; r < rows; r++) {
    const cut = [0]; let p = R() * 0.7 + 0.5; while (p < metres - 0.45) { cut.push(p * S); p += 0.8 + R() * 0.7; } const shift = R() * size;
    for (let k = 0; k < cut.length; k++) {
      const a = cut[k] + shift, w = (cut[k + 1] ?? size) - cut[k], t = TONES[tone][Math.floor(R() * TONES[tone].length)], j = (R() - 0.5) * 16, rough = 125 + R() * 45;
      for (const o of [0, -size]) { x.fillStyle = rgb(t[0] + j, t[1] + j, t[2] + j); x.fillRect(a + o, r * h, w, h); const R2 = rng(r * 100 + k + 3); grain(x, a + o, r * h, w, h, R2, [92, 58, 30]); x.fillStyle = 'rgba(48,28,14,.62)'; x.fillRect(a + o, r * h, gap, h); rx.fillStyle = `rgb(255,${rough | 0},0)`; rx.fillRect(a + o, r * h, w, h); }
    }
    x.fillStyle = 'rgba(48,28,14,.6)'; x.fillRect(0, r * h, size, gap);
  }
  return { map: [c, metres], rough: [rc, metres] };
}
function herringbone(tone) {
  const W = 0.1, K = 6, L = W * K, rep = 3, per = Math.SQRT2 * L, metres = per * rep, size = 1536, S = size / metres, [c, x] = canvas(size), [rc, rx] = canvas(size), T = TONES[tone];
  const plank = (u, v, w, h, id) => {
    const R = rng(id * 97 + 11), t = T[Math.floor(R() * T.length)], j = (R() - 0.5) * 18, ro = 115 + R() * 55;
    for (const [q, col] of [[x, rgb(t[0] + j, t[1] + j, t[2] + j)], [rx, `rgb(255,${ro | 0},0)`]]) { q.fillStyle = col; q.fillRect(u, v, w, h); }
    grain(x, u, v, w, h, R, [92, 58, 30], w > h); x.strokeStyle = 'rgba(48,28,14,.6)'; x.lineWidth = 1.5; x.strokeRect(u, v, w, h);
  };
  for (const q of [x, rx]) { q.translate(size / 2, size / 2); q.rotate(Math.PI / 4); q.scale(S, S); q.scale(1 / S, 1 / S); }
  const w = W * S, l = L * S, nA = rep * K, nB = rep, mod = (a, n) => ((a % n) + n) % n;
  for (let i = -nA * 2; i < nA * 2; i++) for (let j = -nB * 2; j < nB * 2; j++) { const u = i * w + j * l, v = i * w - j * l, id = mod(i, nA) * 31 + mod(j, nB) * 7; plank(u, v, l, w, id * 2 + 1); plank(u + l, v + w - l, w, l, id * 2 + 2); }
  return { map: [c, metres], rough: [rc, metres] };
}
function tiles(base, vary, w, h, metres, size = 1024, joint = 'rgba(150,143,132,.9)', jw = 3, brick = false) {
  const [c, x] = canvas(size), [rc, rx] = canvas(size), R = rng(31), S = size / metres, nx = Math.round(metres / w), ny = Math.round(metres / h), a = size / nx, b = size / ny; rx.fillStyle = 'rgb(255,215,0)'; rx.fillRect(0, 0, size, size); x.fillStyle = joint; x.fillRect(0, 0, size, size);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = (R() - 0.5) * vary, u = i * a + (brick && j % 2 ? a / 2 : 0), ro = 75 + R() * 40; for (const o of [0, -size]) { const g = x.createLinearGradient(u + o, j * b, u + o + a, j * b + b); g.addColorStop(0, rgb(base[0] + k + 4, base[1] + k + 4, base[2] + k + 4)); g.addColorStop(1, rgb(base[0] + k - 4, base[1] + k - 4, base[2] + k - 4)); x.fillStyle = g; x.fillRect(u + o + jw / 2, j * b + jw / 2, a - jw, b - jw); rx.fillStyle = `rgb(255,${ro | 0},0)`; rx.fillRect(u + o + jw / 2, j * b + jw / 2, a - jw, b - jw); }
    for (let q = 0; q < 26; q++) { x.fillStyle = rgb(base[0] - 30, base[1] - 30, base[2] - 32, 0.05 + R() * 0.05); x.beginPath(); x.ellipse(u + jw + R() * (a - 2 * jw), j * b + jw + R() * (b - 2 * jw), 2 + R() * a * 0.09, 1 + R() * b * 0.05, R() * 3, 0, 7); x.fill(); }
  }
  return { map: [c, metres], rough: [rc, metres] };
}
function speckle(base, dots, metres, size = 512, amount = 2600, r = [0.6, 2.2]) {
  const [c, x] = canvas(size), R = rng(5); x.fillStyle = rgb(...base); x.fillRect(0, 0, size, size);
  for (let i = 0; i < amount; i++) { const d = dots[Math.floor(R() * dots.length)]; x.fillStyle = rgb(...d); const px = R() * size, py = R() * size, q = r[0] + R() * (r[1] - r[0]); for (const ox of [0, -size]) for (const oy of [0, -size]) { x.beginPath(); x.ellipse(px + ox, py + oy, q, q * (0.5 + R() * 0.5), R() * 3, 0, 7); x.fill(); } }
  return { map: [c, metres] };
}
function weave(metres = 0.12, size = 256, depth = 26) {
  const [c, x] = canvas(size), R = rng(9), n = 32, a = size / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = 236 + ((i + j) % 2 ? -depth : 0) + (R() - 0.5) * 20; x.fillStyle = rgb(v, v, v); x.fillRect(i * a, j * a, a + 1, a + 1); }
  return { map: [c, metres] };
}
function rug(kind) {
  const [c, x] = canvas(512), R = rng(kind + 3), pal = [[[222, 211, 193], [176, 104, 72], [70, 84, 88]], [[229, 222, 209], [120, 132, 112], [178, 160, 134]]][kind];
  x.fillStyle = rgb(...pal[0]); x.fillRect(0, 0, 512, 512);
  if (kind === 0) { for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { x.strokeStyle = rgb(...pal[(i + j) % 2 ? 1 : 2], 0.75); x.lineWidth = 3; const u = 28 + i * 57, v = 28 + j * 57; x.beginPath(); x.moveTo(u, v - 20); x.lineTo(u + 20, v); x.lineTo(u, v + 20); x.lineTo(u - 20, v); x.closePath(); x.stroke(); if ((i * j) % 3 === 0) { x.fillStyle = rgb(...pal[1], 0.7); x.fillRect(u - 5, v - 5, 10, 10); } } }
  else for (let i = 0; i < 16; i++) { x.fillStyle = rgb(...pal[i % 3 === 0 ? 1 : 2], i % 2 ? 0.35 : 0.12); x.fillRect(0, i * 32, 512, 14); }
  x.strokeStyle = rgb(...pal[2], 0.7); x.lineWidth = 9; x.strokeRect(12, 12, 488, 488);
  for (let i = 0; i < 26000; i++) { const v = R() < 0.5 ? 0 : 255; x.fillStyle = rgb(v, v, v, 0.05); x.fillRect(R() * 512, R() * 512, 2, 2); }
  return c;
}
function art(kind) {
  const [c, x] = canvas(384, 512), R = rng(kind * 17 + 5), P = [['#efe6d8', '#c26a45', '#2f4a4f', '#e0b27a'], ['#e9e4da', '#7d8c74', '#3d4b45', '#d6b48c'], ['#f1ead9', '#d98c5f', '#8aa5a8', '#33434f'], ['#ece3d3', '#9c4f38', '#c9a36b', '#454b3f']][kind];
  x.fillStyle = P[0]; x.fillRect(0, 0, 384, 512);
  if (kind % 2) { for (let i = 0; i < 5; i++) { x.fillStyle = P[1 + (i % 3)]; x.globalAlpha = 0.85; x.beginPath(); const y = 200 + i * 62; x.moveTo(0, y + R() * 40); x.bezierCurveTo(120, y - 70 * R(), 250, y + 70 * R(), 384, y - 30 * R()); x.lineTo(384, 512); x.lineTo(0, 512); x.fill(); } x.globalAlpha = 1; x.fillStyle = P[3]; x.beginPath(); x.arc(260, 130, 48, 0, 7); x.fill(); }
  else { x.globalAlpha = 0.92; x.fillStyle = P[1]; x.beginPath(); x.arc(190, 190, 105, Math.PI, 0); x.fill(); x.fillStyle = P[2]; x.fillRect(85, 200, 105, 190); x.fillStyle = P[3]; x.beginPath(); x.arc(242, 330, 62, 0, 7); x.fill(); x.strokeStyle = P[2]; x.lineWidth = 5; x.beginPath(); x.moveTo(60, 440); x.lineTo(330, 425); x.stroke(); x.globalAlpha = 1; }
  for (let i = 0; i < 9000; i++) { x.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.05)'; x.fillRect(R() * 384, R() * 512, 2, 2); }
  return c;
}
function grass() { return speckle([112, 124, 78], [[96, 110, 62, 0.5], [130, 140, 92, 0.5], [148, 146, 104, 0.35], [84, 98, 56, 0.5]], 3.2, 512, 9000, [1, 5]); }

/** Settings every surface shares. uSee: a spot to keep in sight (x, y, z, radius); what stands before it, higher than uSeeY, is cut away. */
export const sharedUniforms = () => ({ uSee: { value: [0, 0, 0, 0] }, uSeeY: { value: 0 }, uWave: { value: [0, 0, 0] }, uSide: { value: 0 }, uTint: { value: [1, 1, 1] } });
// While one look gives way to another, both are there: the new one (uSide -1) inside a growing circle, the old one (+1) outside.
// Furniture is not sliced, it shrinks and grows as the edge passes.
const EDGE = 'float edgeAt(vec3 at) { float a = atan(at.z - uWave.y, at.x - uWave.x); return length(at.xz - uWave.xy) - uWave.z + 0.05 * sin(a * 23.0) + 0.04 * sin(at.y * 5.0 + a * 9.0); }';
const SCALE = `if (uSide != 0.0) { float e = uWave.z - length((modelMatrix * vec4(pop.xyz, 1.0)).xz - uWave.xy); float q = uSide < 0.0 ? clamp((e - 0.1) / 1.5, 0.0, 1.0) : clamp((0.1 - e) / 0.7, 0.0, 1.0); q = uSide < 0.0 ? (q <= 0.0 ? 0.0 : 1.0 + 2.2 * pow(q - 1.0, 3.0) + 1.2 * pow(q - 1.0, 2.0)) : q * q; transformed = pop.xyz + (transformed - pop.xyz) * q; }`;
/** Shadows of furniture follow its size while it shrinks and grows. */
export const shadowOf = (uniforms) => new THREE.ShaderMaterial({ uniforms, side: THREE.DoubleSide, vertexShader: `attribute vec4 pop; uniform vec3 uWave; uniform float uSide; void main() { vec3 transformed = position; if (pop.w > 0.0) { ${SCALE} } gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0); }`, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' });
// The cut runs straight up and down, like the section in an architect's drawing: everything between the item and the
// viewer, as wide as the spot and as deep as a wall can hide it, down to a low edge. Furniture lower than half a metre hides nothing, so it stays whole.
const CUT = `if (uSee.w > 0.0) { vec2 way = cameraPosition.xz - uSee.xz, q = vAt.xz - uSee.xz; float l = max(length(way), 0.01), along = dot(q, way) / l, across = abs(q.x * way.y - q.y * way.x) / l;
  if (vAt.y > uSeeY + (vPop > 0.0 ? 0.52 : 0.1) && along > 0.0 && across < uSee.w && along < 0.3 + 2.8 * l / max(cameraPosition.y - uSeeY, 0.5)) discard; }
  #ifdef CUTAWAY
  if (!gl_FrontFacing && (uSee.w <= 0.0 || abs(normalize(cross(dFdx(vAt), dFdy(vAt))).y) > 0.5)) discard;
  #endif`;
/** Lets the cut faces of walls and furniture show as solid: the inside is drawn in the colour of the wall tops. */
export function cutaway(mats) { for (const m of Object.values(mats)) if (m.isMaterial && m.userData.mapped !== undefined && m.side === THREE.FrontSide && !m.transparent) { m.shadowSide = m.shadowSide ?? THREE.BackSide; m.side = THREE.DoubleSide; m.defines = { ...m.defines, CUTAWAY: '' }; m.needsUpdate = true; } }

/** The soft light map is added where three.js would add its own lighting from the surroundings. */
export function bakeShader(m, uniforms, mapped) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    const head = mapped ? 'attribute vec2 bakeUv; varying vec2 vBakeUv;' : 'attribute vec3 bakeDay; attribute vec3 bakeEve; varying vec3 vBakeDay; varying vec3 vBakeEve;';
    const pop = 'attribute vec4 pop; uniform float uPop; uniform float uGrow; varying vec3 vAt; varying float vPop; uniform vec3 uWave; uniform float uSide;';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${head}\n${pop}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${mapped ? 'vBakeUv = bakeUv;' : 'vBakeDay = bakeDay; vBakeEve = bakeEve;'}
        vPop = pop.w; if (pop.w > 0.0) { ${SCALE} float k = clamp((uPop * 1.6 - pop.w) * 2.6, 0.0, 1.0); k = k >= 1.0 ? 1.0 : 1.0 + 2.2 * pow(k - 1.0, 3.0) + 1.2 * pow(k - 1.0, 2.0); transformed = pop.xyz + (transformed - pop.xyz) * k; } else { transformed.y = pop.y + (transformed.y - pop.y) * uGrow; }`).replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    const look = mapped
      ? `vec3 bk(sampler2D t) { vec3 c = texture2D(t, vBakeUv).rgb; return c * c * uTop; }
         vec3 bakeLight() { return mix(mix(bk(tDay), bk(tDayBare), uBare), mix(bk(tEve), bk(tEveBare), uBare), uEve); }`
      : 'vec3 bakeLight() { return mix(vBakeDay * vBakeDay, vBakeEve * vBakeEve, uEve) * uTop; }';
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${mapped ? 'varying vec2 vBakeUv; uniform sampler2D tDay, tEve, tDayBare, tEveBare;' : 'varying vec3 vBakeDay; varying vec3 vBakeEve;'} uniform float uEve, uBare, uTop, uLift, uSeeY; uniform vec4 uSee; varying vec3 vAt; varying float vPop; uniform vec3 uWave, uTint; uniform float uSide;\n${EDGE}\n${look}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${CUT}\nif (uSide != 0.0 && vPop <= 0.0 && edgeAt(vAt) * uSide < 0.0) discard;`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef CUTAWAY\nif (!gl_FrontFacing) gl_FragColor = vec4(0.235, 0.2, 0.165, 1.0);\n#endif')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (uSide != 0.0 && vPop <= 0.0) totalEmissiveRadiance += vec3(1.0, 0.72, 0.36) * (1.6 * exp(-26.0 * abs(edgeAt(vAt))) + 0.35 * exp(-5.0 * abs(edgeAt(vAt))));')
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', 'vec3 soft = bakeLight() * uLift * uTint; irradiance += soft * PI;') + '\n#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )\n radiance *= clamp(dot(soft, vec3(0.4)), 0.0, 1.2);\n#endif\n');
  };
  m.customProgramCacheKey = () => 'bake' + mapped; m.userData.mapped = mapped;
  return m;
}

/** What drawing code of other looks builds on. */
export const draw = { rng, canvas, rgb, texture, grain, speckle, weave };
/** The same surfaces with settings of their own, sharing their pictures. */
export function copyMaterials(mats, uniforms) {
  const out = {}; for (const [k, m] of Object.entries(mats)) { if (!m.isMaterial) continue; const c = m.clone(); c.shadowSide = m.shadowSide; if (k !== 'glass') { bakeShader(c, uniforms, m.userData.mapped); if (k === 'glow') lampShader(c); } out[k] = c; } return out;
}
function lampShader(g) { const was = g.onBeforeCompile; g.onBeforeCompile = (s) => { was(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor.rgb * mix(0.55, 2.6, uEve);'); }; g.customProgramCacheKey = () => 'glow'; }

export function makeMaterials(aniso, uniforms) {
  const T = (o) => { const p = {}; if (o.map) p.map = texture(o.map[0], o.map[1], aniso); if (o.rough) { p.roughnessMap = texture(o.rough[0], o.rough[1], aniso, false); p.roughness = 1; } return p; };
  const oak = T(planks('oak')), herring = T(herringbone('honey')), stone = T(tiles([205, 198, 186], 9, 0.6, 0.6, 2.4, 1024, 'rgba(168,160,148,1)', 3)), bathFloor = T(tiles([188, 190, 182], 12, 0.2, 0.2, 1.6, 1024, 'rgba(214,211,203,1)', 4)), wallTile = T(tiles([222, 226, 217], 11, 0.2, 0.066, 1.2, 1024, 'rgba(238,236,229,1)', 4, true)), deck = T(planks('deck', 0.144, 1024, 2.16, 5)), paver = T(tiles([176, 168, 154], 16, 0.6, 0.6, 2.4, 1024, 'rgba(120,113,100,1)', 5));
  const cloth = T(weave()), plaster = T(speckle([250, 250, 250], [[255, 255, 255, 0.3], [243, 243, 243, 0.3]], 1.1, 512, 5000, [1, 4])), wood = T(planks('oak', 0.72, 1024, 1.44, 0));
  const std = (p) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, vertexColors: true, ...p });
  const M = {
    // light-mapped
    oak: std({ ...oak }), herring: std({ ...herring }), stone: std({ ...stone }), bathFloor: std({ ...bathFloor }), deck: std({ ...deck }), paver: std({ ...paver }), concrete: std({ ...T(speckle([170, 168, 163], [[150, 148, 143, 0.2], [190, 188, 183, 0.2]], 2, 512, 3000, [2, 10])), roughness: 0.8 }), lawn: std({ ...T(grass()), roughness: 1 }),
    wall: std({ ...plaster, roughness: 0.92 }), wallTile: std({ ...wallTile }), ceiling: std({ roughness: 0.95 }),
  };
  for (const k in M) bakeShader(M[k], uniforms, true);
  const V = {
    matte: std({ roughness: 0.88 }), satin: std({ roughness: 0.42 }), gloss: std({ roughness: 0.12 }), metal: std({ roughness: 0.3, metalness: 0.9 }), wood: std({ ...wood, roughness: 0.55, roughnessMap: null }), cloth: std({ ...cloth, roughness: 0.95 }),
    leaf: std({ roughness: 0.6, side: THREE.DoubleSide }), curtain: std({ ...cloth, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.93 }),
    rug0: std({ map: Object.assign(new THREE.CanvasTexture(rug(0)), { colorSpace: THREE.SRGBColorSpace, anisotropy: aniso }), roughness: 1 }), rug1: std({ map: Object.assign(new THREE.CanvasTexture(rug(1)), { colorSpace: THREE.SRGBColorSpace, anisotropy: aniso }), roughness: 1 }),
    glow: std({ roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0 }), mirror: std({ roughness: 0.03, metalness: 1 }),
  };
  for (let i = 0; i < 4; i++) V['art' + i] = std({ map: Object.assign(new THREE.CanvasTexture(art(i)), { colorSpace: THREE.SRGBColorSpace, anisotropy: aniso }), roughness: 0.8 });
  for (const k in V) bakeShader(V[k], uniforms, false);
  // lamps glow in their own colour, set per corner
  lampShader(V.glow);
  V.glass = new THREE.MeshStandardMaterial({ color: 0xdfeaea, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  // both faces of a wall stop the sun, or light seeps in along the edges
  for (const m of [...Object.values(M), ...Object.values(V)]) m.shadowSide = THREE.DoubleSide;
  return { ...M, ...V };
}

/** What each named furniture material looks like: which surface, and its colour. */
const FAB = [[0x8c9486, 0xb4623c, 0xc9b48f], [0xb9ae9c, 0x5f7469, 0xc98f5a], [0x6d7f88, 0xc78a4d, 0xd9c9ad], [0xa79a88, 0x7b4b3a, 0xb7a26f]];
export function paint(name, tone = 0) {
  const f = FAB[tone % 4];
  return {
    fabric: ['cloth', f[0]], accent: ['cloth', f[1]], accent2: ['cloth', f[2]], linen: ['cloth', 0xe9e2d4], duvet: ['cloth', 0xeeeae2], headboard: ['cloth', f[0]], seat: ['cloth', 0xcdbfa6], basket: ['cloth', 0xb58f5f], towel: ['cloth', 0xf0ebe0], towel2: ['cloth', 0xb8694a], glass1: ['gloss', 0x6d7f5c],
    wood: ['wood', 0xffffff], wooddark: ['wood', 0x8a6a50], bark: ['matte', 0x4a3525], cabinet: ['satin', 0xe6dfd2], kitchen: ['satin', 0x7f8b7c], vanity: ['wood', 0xe2cdb2], worktop: ['satin', 0xeee9e0], splash: ['gloss', 0xdfe3da], white: ['satin', 0xf1f0ec], ceramic: ['gloss', 0xf6f5f1],
    metal: ['metal', 0x8d8a84], steel: ['metal', 0xc3c5c6], brass: ['metal', 0xc2995a], black: ['satin', 0x262422], screen: ['gloss', 0x101214], soot: ['matte', 0x191614], pot: ['matte', 0xd8cbb8], soil: ['matte', 0x3c2d20], stone: ['satin', 0xbdb4a5], brick: ['matte', 0xb9684a], wall: ['matte', 0xf1ece2],
    leaf: ['leaf', 0x54703f], leaf2: ['leaf', 0x6f8a4c], fruit: ['satin', 0xd9772f], fruit2: ['satin', 0xc4462e], water: ['gloss', 0xc9dcdc],
    book1: ['matte', 0xb4532f], book2: ['matte', 0xe6dcc6], book3: ['matte', 0x3f5a63], book4: ['matte', 0xc9a14f], book5: ['matte', 0x7c8a70],
    shade: ['glow', 0xf6dcae], bulb: ['glow', 0xffd593], pendant: ['satin', 0x2d3331], strip: ['glow', 0xffe2b4], fire: ['glow', 0xff8a3a], mirror: ['mirror', 0xe8ecec], pane: ['glass', 0xffffff], curtain: ['curtain', 0xefe8da], rug: ['rug' + (tone % 2), 0xffffff], rug2: ['rug1', 0xffffff],
    art0: ['art0', 0xffffff], art1: ['art1', 0xffffff], art2: ['art2', 0xffffff], art3: ['art3', 0xffffff],
  }[name] || ['matte', 0xcccccc];
}
export const FLOOR_OF = { living: 'herring', dining: 'herring', 'living-kitchen': 'herring', bedroom: 'oak', child: 'oak', office: 'oak', hall: 'herring', room: 'oak', kitchen: 'stone', laundry: 'stone', storage: 'oak', closet: 'oak', bath: 'bathFloor', wc: 'bathFloor', garage: 'concrete', terrace: 'paver', patio: 'paver', balcony: 'deck', deck: 'deck', porch: 'deck', garden: 'lawn' };
export const WALL_OF = { living: 0xf2ece1, dining: 0xe7ddcc, 'living-kitchen': 0xf2ece1, bedroom: 0xdfe0d5, child: 0xf0e2cf, office: 0xdcdfdd, hall: 0xf2ede3, room: 0xf0ebe1, kitchen: 0xf1ece2, bath: 0xffffff, wc: 0xffffff, laundry: 0xf0eee8, storage: 0xeeeae2, closet: 0xeeeae2, garage: 0xe6e3dd };

/** How a home is dressed: which surface and colour everything gets. Another look replaces any of these. */
export const PLAIN = {
  paint, floor: (type) => FLOOR_OF[type] || 'oak', trim: 0xf7f4ed, skirting: 0xf8f5ee, door: 0xf4f1ea, frontDoor: 0x3d5550, handle: 0xb8935a, ceiling: 0xf7f4ee, top: 0x2e2b28, outside: 0xbfb09b, stair: 0xd8b48c, riser: 0xf4f0e8, rail: 0x37352f, handrail: 0xb98f66,
  /** low: a different covering up to a height, like tiles in a bathroom. */
  wall: (type) => (type === 'bath' || type === 'wc' ? { mat: 'wall', hex: 0xdde3da, low: { mat: 'wallTile', hex: 0xffffff, h: type === 'bath' ? 1.32 : 1.12 } } : { mat: 'wall', hex: WALL_OF[type] || 0xf2ece1 }),
};
