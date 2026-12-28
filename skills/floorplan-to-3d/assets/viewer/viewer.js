// The page: camera, walking, day and evening, map and buttons.
import * as THREE from 'three';
import { Walker, Nav, BODY, inPolygon, wallOutline, wallPieces, facePoint, add, sub, dist, segDistance, OUTDOOR } from './geometry.mjs';
import { lightLayout, flatUV, GROUND_MARGIN } from './surfaces.mjs';
import { makeMaterials, bakeShader, sharedUniforms } from './materials.js';
import { buildHome, lightProbe } from './mesh.js';

const $ = (s) => document.querySelector(s), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), out3 = (t) => 1 - Math.pow(1 - t, 3);

/** A loose ring of trees and shrubs, so the windows look out on something. Crowns are many small sprays of leaves. */
function trees(b) {
  let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, col = new THREE.Color(), group = new THREE.Group();
  const set = () => ({ P: [], N: [], C: [], U: [], I: [] }), wood = set(), leaf = set(), tint = (o, h, sat, l) => { col.setHSL(h, sat, l, THREE.SRGBColorSpace); o.C.push(col.r, col.g, col.b); };
  const limb = (p, q, r0, r1) => { const d = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).normalize(), u = new THREE.Vector3(d.y > 0.9 ? 1 : 0, d.y > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = u.clone().cross(d), k0 = wood.P.length / 3, n = 7; for (const [e, r] of [[p, r0], [q, r1]]) for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832, c = Math.cos(a), z = Math.sin(a), m = [u.x * c + v.x * z, u.y * c + v.y * z, u.z * c + v.z * z]; wood.P.push(...e.map((x, j) => x + m[j] * r)); wood.N.push(...m); wood.U.push(0, 0); tint(wood, 0.075, 0.2, 0.24 + 0.06 * c); } for (let i = 0; i < n; i++) wood.I.push(k0 + i, k0 + i + n + 1, k0 + i + n + 2, k0 + i, k0 + i + n + 2, k0 + i + 1); };
  const crown = (c, rx, ry, n, size, hue, light) => { for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + R(), q = Math.sqrt(1 - y * y), out = 0.62 + 0.38 * Math.sqrt(R()), m = [Math.cos(a) * q, y, Math.sin(a) * q], p = [c[0] + m[0] * rx * out, c[1] + m[1] * ry * out, c[2] + m[2] * rx * out], w = size * (0.7 + R() * 0.6), t1 = R() * 6.28, t2 = (R() - 0.5) * 2.2, X = [Math.cos(t1) * w, Math.sin(t2) * w * 0.5, Math.sin(t1) * w], Y = [-Math.sin(t1) * Math.sin(t2) * w, Math.cos(t2) * w, Math.cos(t1) * Math.sin(t2) * w], k = leaf.P.length / 3, h = hue + (R() - 0.5) * 0.035, l = light * (0.72 + 0.34 * (m[1] * 0.5 + 0.5) + R() * 0.16) * (0.75 + 0.25 * out);
      for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { leaf.P.push(p[0] + X[0] * e + Y[0] * f, p[1] + X[1] * e + Y[1] * f, p[2] + X[2] * e + Y[2] * f); leaf.N.push(m[0] * 0.8, m[1] * 0.8 + 0.35, m[2] * 0.8); leaf.U.push((e + 1) / 2, (f + 1) / 2); tint(leaf, h, 0.34, l); } leaf.I.push(k, k + 1, k + 2, k, k + 2, k + 3); } };
  const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, w = (b[2] - b[0]) / 2, d = (b[3] - b[1]) / 2;
  for (let i = 0; i < 44; i++) {
    const a = i * 2.399 + R() * 0.5, far = 8 + 34 * ((i + R()) / 44), x = cx + Math.cos(a) * (w + far), z = cz + Math.sin(a) * (d + far), kind = i % 5, hue = 0.21 + R() * 0.07, light = 0.27 + R() * 0.07;
    if (kind === 4) { const h = 5.5 + R() * 3; limb([x, 0, z], [x, h * 0.9, z], 0.13, 0.03); for (let k = 0; k < 7; k++) { const u = k / 6; crown([x, h * (0.18 + 0.78 * u), z], 1.55 * (1 - u * 0.86), 0.5, 15, 0.42, 0.3, 0.2); } continue; } // a fir
    const h = 4 + R() * 2.6, lean = (R() - 0.5) * 0.5, top = [x + lean, h * 0.5, z + lean * 0.5]; limb([x, 0, z], top, 0.15 + h * 0.012, 0.1); const n = 5;
    for (let k = 0; k < n; k++) { const e = (k / n) * 6.28 + R(), g = 0.8 + R() * 0.7, tip = [top[0] + Math.cos(e) * g, h * (0.66 + R() * 0.24), top[2] + Math.sin(e) * g]; limb(top, tip, 0.075, 0.025); crown(tip, 0.95 + R() * 0.4, 0.8 + R() * 0.3, 34, 0.36, hue, light); }
    crown([top[0], h * 0.86, top[2]], 1.25, 1, 44, 0.38, hue, light * 1.06);
  }
  for (let i = 0; i < 30; i++) { const a = i * 2.1 + R(), far = 4.6 + R() * 5, x = cx + Math.cos(a) * (w + far), z = cz + Math.sin(a) * (d + far), g = 0.4 + R() * 0.45; crown([x, g * 0.75, z], g * 1.25, g, 26, 0.24, 0.23 + R() * 0.08, 0.3); } // shrubs
  // one spray of leaves, drawn once
  const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'); for (let i = 0; i < 46; i++) { const e = R() * 6.28, g = 50 * Math.sqrt(R()), v = 170 + R() * 85; q.save(); q.translate(64 + Math.cos(e) * g, 64 + Math.sin(e) * g); q.rotate(R() * 6.28); q.fillStyle = `rgb(${v | 0},${v | 0},${(v * 0.92) | 0})`; q.beginPath(); q.ellipse(0, 0, 11, 4.6, 0, 0, 7); q.fill(); q.restore(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  for (const [o, m] of [[wood, { roughness: 0.95 }], [leaf, { map, alphaTest: 0.4, roughness: 0.9, side: THREE.DoubleSide }]]) { const g = new THREE.BufferGeometry(), F = (z1, n) => new THREE.Float32BufferAttribute(z1, n); g.setAttribute('position', F(o.P, 3)); g.setAttribute('normal', F(o.N, 3)); g.setAttribute('color', F(o.C, 3)); g.setAttribute('uv', F(o.U, 2)); g.setIndex(o.I); group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, ...m }))); }
  return group;
}

/** `plug` is an optional second module that adds to the page: see the end of this function. */
export async function start(data, plug = null) {
  const { house, look } = data, canvas = $('#c'), touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, ask = new URLSearchParams(location.search || location.hash.slice(1));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 0.05, 400), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const image = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('a picture in the page is damaged')); i.src = src; });

  // soft light worked out when the page was built
  const uniforms = { ...sharedUniforms(), uEve: { value: 0 }, uBare: { value: 0 }, uTop: { value: look.top }, uLift: { value: 1 }, uPop: { value: 2 }, uGrow: { value: 1 } };
  for (const [u, k] of [['tDay', 'furnished-day'], ['tEve', 'furnished-evening'], ['tDayBare', 'empty-day'], ['tEveBare', 'empty-evening']]) { const t = new THREE.Texture(await image(data.maps[k])); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; uniforms[u] = { value: t }; }
  const pi = await image(data.probes.src), pc = document.createElement('canvas'); pc.width = pi.width; pc.height = pi.height; const px = pc.getContext('2d', { willReadFrequently: true }); px.drawImage(pi, 0, 0); const pd = px.getImageData(0, 0, pi.width, pi.height).data, half = pd.length / 8, day = new Float32Array(half * 3), eve = new Float32Array(half * 3);
  for (let i = 0; i < half; i++) for (let k = 0; k < 3; k++) { day[i * 3 + k] = pd[i * 4 + k] / 255; eve[i * 3 + k] = pd[(half + i) * 4 + k] / 255; }
  const okProbes = new Uint8Array(half / 6); for (let i = 0; i < okProbes.length; i++) okProbes[i] = day[i * 18] + eve[i * 18] + day[i * 18 + 6] + eve[i * 18 + 9] + day[i * 18 + 12] > 0 ? 1 : 0;
  const lay = lightLayout(house), probe = lightProbe(house, data.grid, { day, eve, ok: okProbes, outside: look.outside }, data.probeHeights); probe.outside = look.outside; probe.top = look.cut;
  // a plug-in may bring a look of its own for the first view
  const own = plug?.first?.({ data, aniso, uniforms }); let mats = own?.mats || makeMaterials(aniso, uniforms), items = own?.items || data.items;
  const together = (F) => { F.group = new THREE.Group(); F.group.add(F.solid, F.decor, F.roof, F.lamps, F.lid); return F; }, build = (m, list) => buildHome(house, list, lay, probe, m).map(together);
  const floors = build(mats, items).map((F) => ({ ...F })), many = floors.length > 1;
  const home = new THREE.Group(); scene.add(home); for (const F of floors) home.add(F.group);

  // reflections: a plain bright room, used for shine only
  const envScene = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec3 d; void main(){ float w = smoothstep(.12,.0,abs(d.y-.22)) * step(.35, fract(atan(d.z,d.x)*.955)); vec3 c = mix(vec3(.42,.35,.28), vec3(.85,.84,.8), smoothstep(-.5,.7,d.y)); gl_FragColor = vec4(c + w*3.2, 1.); }' })); envScene.add(dome);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(envScene, 0.02).texture; scene.environmentIntensity = 0.55; pm.dispose(); const shine = (m) => { m.mirror.envMap = scene.environment; m.mirror.envMapIntensity = 1; }; shine(mats);

  // where the storeys lie on the paper, and the paper itself
  const B = house.bounds, W = B[2] - B[0], D = B[3] - B[1], centre = [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2];
  floors.forEach((F, i) => { F.away = data.papers[F.f.index]?.away || [0, 0]; });
  const box2 = [B[0], B[1], B[2], B[3]]; for (const F of floors) { const b = [...F.f.walls.flatMap((w) => [w.a, w.b]), ...F.f.rooms.flatMap((r) => r.polygon)]; for (const p of b) { box2[0] = Math.min(box2[0], p[0] + F.away[0]); box2[1] = Math.min(box2[1], p[1] + F.away[1]); box2[2] = Math.max(box2[2], p[0] + F.away[0]); box2[3] = Math.max(box2[3], p[1] + F.away[1]); } }
  const studio = new THREE.Group(), outdoors = new THREE.Group(); scene.add(studio, outdoors); outdoors.visible = false;
  const groundMesh = (mat, y, far) => { const c = lay.ground, X = [c.x0 - far, c.x0, c.x0 + c.lw, c.x0 + c.lw + far], Z = [c.z0 - far, c.z0, c.z0 + c.lh, c.z0 + c.lh + far], g = new THREE.BufferGeometry(), p = [], u = [], b = [], n = [], q = [], col = [], I = []; for (const z of Z) for (const x of X) { p.push(x, y, z); n.push(0, 1, 0); u.push(x, -z); col.push(1, 1, 1); q.push(0, y, 0, 0); b.push(...flatUV(lay, c, [clamp(x, c.x0 + 0.1, c.x0 + c.lw - 0.1), clamp(z, c.z0 + 0.1, c.z0 + c.lh - 0.1)])); } for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const k = j * 4 + i; I.push(k, k + 4, k + 5, k, k + 5, k + 1); } const f = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', f(p, 3)); g.setAttribute('normal', f(n, 3)); g.setAttribute('uv', f(u, 2)); g.setAttribute('bakeUv', f(b, 2)); g.setAttribute('pop', f(q, 4)); g.setAttribute('color', f(col, 3)); g.setIndex(I); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; };
  const tableMat = bakeShader(new THREE.MeshStandardMaterial({ color: 0x9c8b76, roughness: 0.95, vertexColors: true }), uniforms, true); studio.add(groundMesh(tableMat, -0.05, 160)); outdoors.add(groundMesh(mats.lawn, -0.04, 160));
  const covers = [];
  for (const p of data.papers) if (p?.src) { const t = new THREE.Texture(await image(p.src)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.needsUpdate = true; const m = bakeShader(new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, vertexColors: true }), uniforms, true), n = 24, c = lay.ground, P = [], UV = [], BU = [], N = [], C = [], O = [], I = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = p.x + (p.w * i) / n, z = p.z + (p.h * j) / n; P.push(x, -0.03, z); UV.push(i / n, 1 - j / n); N.push(0, 1, 0); C.push(0.66, 0.63, 0.58); O.push(0, -0.03, 0, 0); BU.push(...flatUV(lay, c, [clamp(x, c.x0 + 0.1, c.x0 + c.lw - 0.1), clamp(z, c.z0 + 0.1, c.z0 + c.lh - 0.1)])); if (i < n && j < n) { const k = j * (n + 1) + i; I.push(k, k + n + 1, k + n + 2, k, k + n + 2, k + 1); } }
    const g = new THREE.BufferGeometry(), f = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', f(P, 3)); g.setAttribute('uv', f(UV, 2)); g.setAttribute('bakeUv', f(BU, 2)); g.setAttribute('normal', f(N, 3)); g.setAttribute('color', f(C, 3)); g.setAttribute('pop', f(O, 4)); g.setIndex(I); const s = new THREE.Mesh(g, m); s.receiveShadow = true; studio.add(s);
    // a second sheet on top at the start: the drawing comes first, then fades and the floors show
    const cm = bakeShader(new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, vertexColors: true, transparent: true, depthWrite: false }), uniforms, false), over = new THREE.Mesh(g.clone(), cm), flat3 = (k) => new THREE.BufferAttribute(new Float32Array(P.length).map((_, i) => look.outside[k + (i % 3)] * 1.15), 3); over.geometry.setAttribute('bakeDay', flat3(0)); over.geometry.setAttribute('bakeEve', flat3(3)); over.position.y = 0.055; over.renderOrder = 2; covers.push(over); studio.add(over); }

  // sky seen through the windows
  const skyU = { eve: uniforms.uEve, sun: { value: new THREE.Vector3(...data.sun) } }, sky = new THREE.Mesh(new THREE.SphereGeometry(180, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: skyU, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float eve; uniform vec3 sun; float h(float x){ return fract(sin(x)*4375.5); } float n(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
    void main(){ vec3 v = normalize(d); float a = atan(v.z,v.x)*6.366; float s = max(dot(v,sun),0.);
      vec3 day = mix(vec3(.93,.92,.87), vec3(.36,.58,.86), pow(clamp(v.y*1.5,0.,1.),.6)); day += vec3(1.,.85,.6)*(pow(s,30.)*.35 + pow(s,900.)*2.);
      vec3 dusk = mix(vec3(.95,.52,.3), vec3(.06,.09,.22), pow(clamp(v.y*2.4+.05,0.,1.),.5)); vec3 c = mix(day, dusk*.55, eve);
      for(int i=0;i<3;i++){ float k=float(i); float w = 4.+k*3.; float x = a + k*17.; float top = .085 - k*.03 + (mix(n(x*w*.16), n(x*w*.45), .3)-.4)*(.09-k*.02); float m = smoothstep(top+.004, top-.002, v.y); vec3 hill = mix(mix(vec3(.72,.77,.78), vec3(.42,.5,.37), k*.5), mix(vec3(.2,.17,.24), vec3(.03,.04,.06), k*.5), eve); c = mix(c, hill, m); }
      gl_FragColor = vec4(c,1.); #include <tonemapping_fragment>
      #include <colorspace_fragment> }`.replace('gl_FragColor = vec4(c,1.); #include', 'gl_FragColor = vec4(c,1.);\n#include') })); sky.renderOrder = -10; sky.frustumCulled = false; outdoors.add(sky);

  outdoors.add(trees(house.bounds));
  const sun = new THREE.DirectionalLight(0xffe6c4, 3.4), mid = new THREE.Vector3((box2[0] + box2[2]) / 2, 0, (box2[1] + box2[3]) / 2), reach = Math.hypot(box2[2] - box2[0], box2[3] - box2[1]) / 2 + 2.5;
  sun.castShadow = true; sun.shadow.mapSize.set(touch ? 2048 : 4096, touch ? 2048 : 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2.2; scene.add(sun, sun.target);
  const aimSun = (inside) => { const c = inside ? new THREE.Vector3(centre[0], 1, centre[1]) : mid, r = inside ? Math.hypot(W, D) / 2 + 3 : reach, h = data.sun, up = inside ? h[1] : 0.92, k = Math.sqrt(1 - Math.min(0.99, up * up)) / Math.hypot(h[0], h[2]) || 0; const dir = inside ? new THREE.Vector3(...h) : new THREE.Vector3(h[0] * k * 1.5, up, h[2] * k * 1.5).normalize(); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(dir, 60); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 20, far: 110 }); sun.shadow.camera.updateProjectionMatrix(); renderer.shadowMap.needsUpdate = true; };

  // ---- state ------------------------------------------------------------------
  const walker = new Walker(house, items); let nav = null, extra = null; const S = { mode: 'doll', eve: 0, eveTo: 0, bare: 0, bareTo: 0, apart: many ? 1 : 0, apartTo: many ? 1 : 0, inside: false, sun: 1, flip: null, intro: 0, touched: false, fly: null, route: null };
  const start0 = data.start, me = { x: start0.p[0], y: house.floors[start0.floor].y, z: start0.p[1], yaw: Math.atan2(start0.dir[0], start0.dir[1]) + Math.PI, pitch: -0.06, bob: 0 };
  const orbit = { th: data.orbit, ph: 0.64, r: 20, t: mid.clone(), vth: 0 }, flat = { t: mid.clone(), z: 1 };
  const aspect = () => innerWidth / innerHeight, tall = () => aspect() < 0.8 && box2[2] - box2[0] > 1.25 * (box2[3] - box2[1]), // on a phone held upright a wide home is turned to fit
    base = () => data.orbit + (tall() ? Math.PI / 2 : 0), fitR = (fov, w, h, pad) => { const v = Math.tan((fov * Math.PI) / 360); return Math.max(h / 2 / v, w / 2 / (v * aspect())) * pad; };
  const corners = floors.flatMap((F) => F.f.walls.flatMap((w) => [w.a, w.b].flatMap((p) => [0, w.h].map((y) => [p[0] + F.away[0], y, p[1] + F.away[1]]))));
  // far enough back that every corner of the home is in the picture
  const homeR = () => { const th = orbit.th, ph = 0.64, s = Math.sin(ph), c = Math.cos(ph), v = Math.tan((32 * Math.PI) / 360), h = v * aspect(); let r = 4; for (const [x, y, z] of corners) { const X = x - mid.x, Z = z - mid.z, a = X * Math.cos(th) - Z * Math.sin(th), q = X * Math.sin(th) + Z * Math.cos(th), up = y * s - q * c, near = y * c + q * s; r = Math.max(r, near + Math.abs(a) / (h * 0.93), near + (up > 0 ? up / (v * 0.86) : -up / (v * 0.72))); } return r; }; orbit.r = homeR();
  const Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), M4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  const pose = (mode) => {
    if (extra?.pose && mode === extra.mode) return extra.pose();
    if (mode === 'walk') { E.set(me.pitch, me.yaw, 0); return { p: new THREE.Vector3(me.x, me.y + BODY.eye + Math.sin(me.bob) * 0.018, me.z), q: new THREE.Quaternion().setFromEuler(E), fov: aspect() < 0.8 ? 80 : aspect() < 1.3 ? 68 : 56 }; }
    if (mode === 'plan') { const u = tall(), bw = box2[2] - box2[0] + 1, bd = box2[3] - box2[1] + 1, r = fitR(14, u ? bd : bw, u ? bw : bd, u ? 1.3 : aspect() < 0.8 ? 1.04 : 1.22) * flat.z; return { p: flat.t.clone().setY(r), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, u ? Math.PI / 2 : 0)), fov: 14 }; }
    const s = Math.sin(orbit.ph), p = new THREE.Vector3(orbit.t.x + orbit.r * s * Math.sin(orbit.th), orbit.t.y + orbit.r * Math.cos(orbit.ph), orbit.t.z + orbit.r * s * Math.cos(orbit.th)); M4.lookAt(p, orbit.t, UP); return { p, q: new THREE.Quaternion().setFromRotationMatrix(M4), fov: 32 };
  };
  function go(mode, time = calm ? 0.01 : 2.6) {
    if (mode === S.mode && !S.fly) return; const from = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov }; S.route = null; S.fly = { from, t: 0, time, mode }; S.mode = mode; S.apartTo = many && mode !== 'walk' && mode !== extra?.mode ? 1 : 0; S.apartFrom = S.apart;
    document.body.classList.toggle('walk', mode === 'walk'); document.body.classList.toggle('plan', mode === 'plan'); buttons(); if (mode === 'walk') hint(touch ? 'Drag to look, use the stick to walk, or tap the floor' : 'Drag to look. Walk with W A S D or the arrow keys, or click the floor');
  }
  let hintT; function hint(t) { const h = $('#hint'); h.textContent = t; h.style.opacity = 1; clearTimeout(hintT); hintT = setTimeout(() => { h.style.opacity = 0; }, 5200); }
  const shown = () => (S.wave ? [...floors, ...S.wave.old] : floors);
  function setInside(on) { S.inside = on; studio.visible = !on; outdoors.visible = on; for (const F of shown()) { F.roof.children.forEach((m) => { m.castShadow = on; }); F.lamps.visible = F.lid.visible = on; } uniforms.uLift.value = on ? 1 : 1.18; aimSun(on); }
  function buttons() { document.querySelectorAll('#bar [data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === S.mode)); $('#eve').setAttribute('aria-pressed', !!S.eveTo); $('#furn').setAttribute('aria-pressed', !S.bareTo); document.body.classList.toggle('eve', !!S.eveTo); }
  setInside(false);
  /** Another look for the whole home. `next` is { mats, items, floors: build(mats, items), side: its own uSide }. The edge between the two grows out from `from`. */
  function dress(next, { from = null, time = 2.6 } = {}) {
    if (S.wave) settle(); const old = floors.map((F) => ({ ...F })); if (next.floors[0].group === old[0].group) return;
    next.floors.forEach((N, i) => { const F = floors[i]; N.doors.forEach((d, k) => { d.leaf.now = F.doors[k]?.leaf.now ?? d.leaf.now; }); for (const k of ['solid', 'decor', 'roof', 'lamps', 'lid', 'doors', 'group']) F[k] = N[k]; home.add(F.group); });
    const walk = S.mode === 'walk' && !S.fly, o = from || (walk ? [me.x, me.z] : [box2[0], box2[3]]), b = walk ? B : box2, far = Math.max(...[[0, 1], [2, 1], [2, 3], [0, 3]].map(([i, j]) => dist(o, [b[i], b[j]]))) + 2;
    S.wave = { t: 0, time, o, far, old, was: side, next }; side.value = 1; next.side.value = -1; side = next.side; mats = next.mats; items = next.items; shine(mats); uniforms.uWave.value = [o[0], o[1], -0.3];
    walker.setItems(S.bareTo ? items.filter((i) => i.fixed) : items); nav = null; S.route = null; const q = walker.free([me.x, me.z], me.y); if (q) [me.x, me.z] = q; setInside(S.inside); if (time <= 0.02) settle();
  }
  function settle() { const w = S.wave; if (!w) return; for (const F of w.old) home.remove(F.group); w.was.value = 0; side.value = 0; S.wave = null; renderer.shadowMap.needsUpdate = true; }
  let side = own?.side || uniforms.uSide;

  // ---- map, labels and text -----------------------------------------------------
  const area = (a) => `${a.toFixed(a < 10 ? 1 : 0)} m\u00b2`, total = house.floors.reduce((s, f) => s + f.rooms.reduce((q, r) => q + (OUTDOOR.has(r.type) ? 0 : r.area), 0), 0), about = data.approximate ? 'about ' : '';
  $('#head h1').textContent = house.title; $('#head p').textContent = `${about}${Math.round(total)} m\u00b2 (${Math.round(total * 10.764)} sq ft)${data.approximate ? ', approximate sizes' : ''}`;
  { const d = $('#about div'), sec = (h, L) => { if (!L.length) return; const e = document.createElement('h2'); e.textContent = h; d.append(e); const u = document.createElement('ul'); for (const x of L) { const i = document.createElement('li'); i.textContent = x; u.append(i); } d.append(u); }; sec('Scale', [data.scaleText]); sec('Assumed', house.assumptions); sec('Not sure', house.unsure); sec('Not on the plan, added by this tool', data.made || []); sec('Only for show', ['Furniture, colours and materials. The sun is placed where it looks best, not by compass.']); }
  let mapFloor = -1, dot; const NS = 'http://www.w3.org/2000/svg';
  function drawMap(k) {
    mapFloor = k; const f = house.floors[k], svg = $('#map svg'); svg.setAttribute('viewBox', `${B[0] - 0.3} ${B[1] - 0.3} ${W + 0.6} ${D + 0.6}`); svg.textContent = ''; const el = (n, a, t) => { const e = document.createElementNS(NS, n); for (const q in a) e.setAttribute(q, a[q]); if (t) e.textContent = t; svg.append(e); return e; }, P = (L) => 'M' + L.map((p) => p.map((v) => v.toFixed(2)).join(' ')).join('L') + 'Z';
    for (const r of f.rooms) { const e = el('path', { d: P(r.clear), class: 'r', tabindex: 0, role: 'button', 'aria-label': `Go to ${r.name}` }); e.dataset.id = r.id; const t = document.createElementNS(NS, 'title'); t.textContent = r.name; e.append(t); const f2 = () => visit(k, r.id); e.onclick = f2; e.onkeydown = (q) => { if (q.key === 'Enter') f2(); }; }
    el('path', { class: 'w', d: f.walls.filter((w) => w.kind !== 'railing').flatMap((w) => wallPieces(w).filter((p) => !p.of).map((p) => P([[p.t0, 1], [p.t1, 1], [p.t1, -1], [p.t0, -1]].map(([t, s]) => facePoint(w, s, t))))).join('') });
    dot = el('g', {}); dot.innerHTML = `<path d="M0 0L-.75 -1.6A1.8 1.8 0 01.75 -1.6Z" fill="#b4552f" opacity=".35"/><circle r=".26" fill="#b4552f" stroke="#fff" stroke-width=".07"/>`;
    const fl = $('#floors'); fl.style.display = many ? '' : 'none'; fl.textContent = ''; for (const g of house.floors) { const b = document.createElement('button'); b.textContent = g.name; b.setAttribute('aria-pressed', g.index === k); b.onclick = () => drawMap(g.index); fl.append(b); }
  }
  drawMap(start0.floor);
  const labels = house.floors.flatMap((f) => f.rooms.filter((r) => r.area > 1).map((r) => { const e = document.createElement('div'); e.textContent = r.name; const s = document.createElement('small'); s.textContent = area(r.area); e.append(s); $('#labels').append(e); return { e, r, f }; })).sort((a, b) => b.r.area - a.r.area);
  const standing = (f, r) => { nav = nav || new Nav(house, walker); const doors = f.walls.flatMap((w) => w.openings.filter((o) => o.y0 < 0.3).map((o) => o.at)); let best = -1, bs = -1e9; const g = nav.ok[f.index]; for (let k = 0; k < g.length; k++) if (g[k]) { const p = nav.cellPoint(k); if (!inPolygon(p, r.clear)) continue; const s = data.spots[f.index + '/' + r.id]; const v = s ? -dist(p, s.p) : -dist(p, r.spot); if (v > bs) { bs = v; best = k; } } return best < 0 ? r.spot : nav.cellPoint(best); };
  function visit(k, id) { const f = house.floors[k], r = f.rooms.find((q) => q.id === id), p = standing(f, r), s = data.spots[k + '/' + id]; S.touched = true; const from = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov }; me.x = p[0]; me.z = p[1]; me.y = f.y; me.yaw = s ? s.yaw : me.yaw; me.pitch = s?.pitch ?? -0.07; S.route = null; S.fly = { from, t: 0, time: calm ? 0.01 : S.mode === 'walk' ? 1.5 : 2.6, mode: 'walk', hop: S.mode === 'walk' }; if (S.mode !== 'walk') { S.mode = 'walk'; S.apartTo = 0; S.apartFrom = S.apart; document.body.classList.add('walk'); document.body.classList.remove('plan'); buttons(); } }

  // ---- input --------------------------------------------------------------------
  const keys = {}, ptr = new Map(); let pinch = 0, moved = 0; const stick = { x: 0, y: 0, id: null };
  const wake = () => { if (S.intro < 1) { for (const q of covers) q.visible = false; S.intro = Math.max(S.intro, 0.999); } S.touched = true; };
  addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; keys[k] = true; if (/^(Arrow|Key[WASD])/.test(k)) { if (e.target === document.body || e.target === canvas) e.preventDefault(); wake(); if (S.mode !== 'walk') go('walk'); S.route = null; } });
  addEventListener('keyup', (e) => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY, e.button]); moved = 0; wake(); if (e.pointerType === 'touch') document.body.classList.add('touch'); });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); p[0] = e.clientX; p[1] = e.clientY; const d1 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom(d0 / d1); pan(dx / 2, dy / 2); return; }
    p[0] = e.clientX; p[1] = e.clientY; if (moved < 4) return;
    if (S.mode === 'walk') { const k = (camera.fov / innerHeight) * (Math.PI / 180) * (e.pointerType === 'touch' ? 1.9 : 1.6); me.yaw += dx * k; me.pitch = clamp(me.pitch + dy * k, -1.2, 1.2); } else if (S.mode === 'plan' || p[2] === 2 || e.shiftKey) pan(dx, dy); else { orbit.th -= dx * 0.006; orbit.ph = clamp(orbit.ph - dy * 0.005, 0.08, 1.42); orbit.vth = -dx * 0.3; S.moved = true; }
  });
  const pan = (dx, dy) => { if (S.mode === 'plan') { const k = (2 * camera.position.y * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight; if (tall()) { flat.t.z += dx * k; flat.t.x -= dy * k; } else { flat.t.x -= dx * k; flat.t.z -= dy * k; } } else if (S.mode === 'doll') { const k = orbit.r * 0.0008, c = Math.cos(orbit.th), s = Math.sin(orbit.th); orbit.t.x = clamp(orbit.t.x - (dx * c + dy * s) * k, box2[0], box2[2]); orbit.t.z = clamp(orbit.t.z + (dx * s - dy * c) * k, box2[1], box2[3]); } };
  const zoom = (f) => { if (extra && S.mode === extra.mode) extra.zoom?.(f); else if (S.mode === 'plan') flat.z = clamp(flat.z * f, 0.25, 1.6); else if (S.mode === 'doll') S.moved = true, orbit.r = clamp(orbit.r * f, 5, homeR() * 1.7); };
  const ray = new THREE.Raycaster();
  const up = (e) => { const p = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (!p || moved > 6 || S.fly || e.type === 'pointercancel') return; tap(e.clientX, e.clientY); }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); wake(); if (S.mode === 'walk') { if (e.deltaY > 0 && e.deltaY > 60 && !S.fly) step(-0.35); else if (!S.fly) step(0.35); } else zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0012)); }, { passive: false });
  function step(d) { const q = walker.move(me, -Math.sin(me.yaw) * d, -Math.cos(me.yaw) * d); Object.assign(me, q); }
  function tap(x, y) {
    ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera); const o = ray.ray.origin, d = ray.ray.direction;
    if (S.mode === 'walk') { const hits = ray.intersectObjects(floors.flatMap((F) => [F.solid, S.bareTo ? null : F.decor].filter(Boolean)), true).filter((h) => h.object.material !== mats.glass), h = hits[0]; if (!h) return; const fl = walker.floorAt(h.point.y + 0.3); nav = nav || new Nav(house, walker); const p = nav.path([me.x, me.z], walker.floorAt(me.y + 0.1), [h.point.x, h.point.z], fl); if (p) S.route = p; return; }
    for (const F of [...floors].reverse()) { const t = (S.apart * 0 + (1 - S.apart) * F.f.y + 1 - o.y) / d.y, p = [o.x + d.x * t - F.away[0] * S.apart, o.z + d.z * t - F.away[1] * S.apart], r = F.f.rooms.find((q) => inPolygon(p, q.polygon)); if (r) { visit(F.f.index, r.id); return; } }
  }
  { const st = $('#stick'), nob = st.firstElementChild, set = (e) => { const b = st.getBoundingClientRect(); let x = (e.clientX - b.left - 56) / 42, y = (e.clientY - b.top - 56) / 42; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; nob.style.transform = `translate(${x * 33}px,${y * 33}px)`; }; st.onpointerdown = (e) => { st.setPointerCapture(e.pointerId); stick.id = e.pointerId; S.route = null; set(e); }; st.onpointermove = (e) => { if (e.pointerId === stick.id) set(e); }; st.onpointerup = st.onpointercancel = () => { stick.x = stick.y = 0; stick.id = null; nob.style.transform = ''; }; if (touch) document.body.classList.add('touch'); }
  document.querySelectorAll('#bar [data-mode]').forEach((b) => { b.onclick = () => { wake(); go(b.dataset.mode); canvas.focus({ preventScroll: true }); }; });
  const setEvening = (v) => { S.eveTo = v ? 1 : 0; buttons(); }, setFurniture = (v) => { S.bareTo = v ? 0 : 1; walker.setItems(v ? items : items.filter((i) => i.fixed)); nav = null; const q = walker.free([me.x, me.z], me.y); if (q) [me.x, me.z] = q; S.route = null; buttons(); };
  $('#eve').onclick = () => { S.touched = true; setEvening(!S.eveTo); }; $('#furn').onclick = () => { S.touched = true; setFurniture(!!S.bareTo); };
  $('#shot').onclick = () => { frame(0, true); canvas.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${house.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'home'}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png'); };
  function size() { renderer.setPixelRatio(Math.min(devicePixelRatio, S.slow ? 1 : 2)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = aspect(); camera.updateProjectionMatrix(); if (!S.moved) { orbit.th = base(); orbit.r = homeR(); } } addEventListener('resize', size); size();

  // ---- every frame ------------------------------------------------------------------
  const BG = { day: new THREE.Color(0xd9d0c3), eve: new THREE.Color(0x15171d), fogDay: new THREE.Color(0xdfe0da), fogEve: new THREE.Color(0x241f28) }, bg = new THREE.Color(); scene.background = bg; scene.fog = new THREE.Fog(0xffffff, 10, 100);
  const HOLD = 2.4, INTRO = 6.4; let lastMap = '';
  function frame(dt, still) {
    // opening: walls grow out of the drawing, furniture lands, then down to the front door
    if (S.intro < 1) { S.intro = Math.min(1, S.intro + dt / INTRO); const t = S.intro * INTRO; uniforms.uGrow.value = Math.max(0.002, out3(clamp((t - 1.1) / 1.9, 0, 1))); uniforms.uPop.value = clamp((t - 2.7) / 2.4, 0, 1); S.rise = clamp((t - 2.6) / 1.4, 0, 1); for (const q of covers) { q.material.opacity = 1 - clamp((t - 1.3) / 1.1, 0, 1); q.visible = q.material.opacity > 0; } orbit.ph = mix(0.16, 0.66, ease(clamp((t - 0.5) / 4.2, 0, 1))); orbit.th = base() - 0.75 * (1 - ease(clamp(t / 5.8, 0, 1))); orbit.r = homeR() * mix(0.98, 0.94, S.intro); if (S.intro >= 1) { uniforms.uGrow.value = 1; uniforms.uPop.value = 2; S.rise = 1; S.wait = 0; } }
    else if (!S.touched && S.mode === 'doll' && !S.fly && !calm && !S.hold) { orbit.th += dt * 0.09; S.wait += dt; if (S.wait > HOLD) { S.touched = true; go(extra?.mode || 'walk', extra ? 2.2 : 3.6); } }
    if (S.wave) { const w = S.wave; w.t = Math.min(1, w.t + dt / w.time); const k = w.t; uniforms.uWave.value = [w.o[0], w.o[1], -0.3 + (w.far + 0.3) * (0.55 * k + 0.45 * ease(k))]; renderer.shadowMap.needsUpdate = true; if (w.t >= 1) settle(); }
    if (S.mode === 'doll' && S.touched && !ptr.size) { orbit.th += orbit.vth * dt; orbit.vth *= Math.exp(-4 * dt); }
    S.eve += clamp(S.eveTo - S.eve, -dt / 0.9, dt / 0.9); S.bare += clamp(S.bareTo - S.bare, -dt / 0.5, dt / 0.5); uniforms.uEve.value = S.eve; uniforms.uBare.value = S.bare; if (S.intro >= 1) { uniforms.uPop.value = 2 - 1.99 * S.bare; for (const F of shown()) if (F.decor.visible !== S.bare < 0.99) { F.decor.visible = S.bare < 0.99; renderer.shadowMap.needsUpdate = true; } }
    // walking
    if (S.mode === 'walk' && !S.fly) {
      let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y, s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.x; const turn = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0); me.yaw += turn * dt * 1.9; let l = Math.hypot(f, s), sp = (keys.ShiftLeft || keys.ShiftRight ? 3.4 : 1.75) * dt, dx = 0, dz = 0;
      if (l > 0.08) { S.route = null; if (l > 1) { f /= l; s /= l; } const a = Math.sin(me.yaw), c = Math.cos(me.yaw); dx = (-a * f + c * s) * sp; dz = (-c * f - a * s) * sp; }
      else if (S.route?.length) { const q = S.route[0].p, d = dist(q, [me.x, me.z]); if (d < 0.1) S.route.shift(); else { const k = Math.min(1, (2.1 * dt) / d); dx = (q[0] - me.x) * k; dz = (q[1] - me.z) * k; const ahead = S.route[Math.min(1, S.route.length - 1)].p; if (d > 0.3 || S.route.length > 1) { let w = Math.atan2(-(ahead[0] - me.x), -(ahead[1] - me.z)) - me.yaw; while (w > Math.PI) w -= 2 * Math.PI; while (w < -Math.PI) w += 2 * Math.PI; me.yaw += w * (1 - Math.exp(-3.2 * dt)); } S.stuck = (S.stuck || 0) + dt; } }
      if (dx || dz) { const was = { x: me.x, z: me.z }, q = walker.move(me, dx, dz); me.x = q.x; me.z = q.z; me.yy = q.y; const went = dist([was.x, was.z], [me.x, me.z]); me.bob += went * 5.2; if (went > 0.002) S.stuck = 0; else if (S.route && S.stuck > 0.6) { S.route = null; S.stuck = 0; } me.y = q.y; }
    }
    me.sy = me.sy === undefined || S.fly ? me.y : me.sy + (me.y - me.sy) * (1 - Math.exp(-14 * dt));
    // camera
    extra?.frame?.(dt);
    const goal = pose(S.mode); if (S.mode === 'walk') goal.p.y += me.sy - me.y;
    if (S.fly) {
      const F = S.fly; F.t = Math.min(1, F.t + dt / F.time); const k = ease(F.t); camera.position.lerpVectors(F.from.p, goal.p, k); if (F.mode === 'walk' && !F.hop) { const a = out3(clamp(F.t * 1.25, 0, 1)), b = Math.pow(clamp((F.t - 0.12) / 0.88, 0, 1), 1.7); camera.position.x = mix(F.from.p.x, goal.p.x, ease(a)); camera.position.z = mix(F.from.p.z, goal.p.z, ease(a)); camera.position.y = mix(F.from.p.y, goal.p.y, ease(b)); } if (F.hop) camera.position.y += Math.sin(Math.PI * k) * Math.min(4.5, F.from.p.distanceTo(goal.p) * 0.55);
      if (F.mode === 'walk' && !F.hop) { // keep the landing spot in view on the way down, then lift the eyes
        const s = Math.sin(me.yaw), c = Math.cos(me.yaw); V.set(goal.p.x - s * 2.6, me.y + 0.9, goal.p.z - c * 2.6); M4.lookAt(camera.position, V, UP); Q.setFromRotationMatrix(M4); camera.quaternion.slerpQuaternions(F.from.q, Q, ease(clamp(F.t / 0.4, 0, 1))); camera.quaternion.slerp(goal.q, ease(clamp((F.t - 0.62) / 0.38, 0, 1)));
      } else camera.quaternion.slerpQuaternions(F.from.q, goal.q, k); camera.fov = mix(F.from.fov, goal.fov, k); S.apart = many ? mix(S.apartFrom ?? S.apartTo, S.apartTo, ease(clamp(F.t * 1.5, 0, 1))) : 0; if (F.t >= 1) { S.fly = null; S.apart = S.apartTo; renderer.shadowMap.needsUpdate = true; }
    } else { camera.position.copy(goal.p); camera.quaternion.copy(goal.q); camera.fov = goal.fov; }
    if (many) for (const F of shown()) { const a = S.apart, moving = a > 0 && a < 1; F.group.position.set(F.away[0] * a, -F.f.y * a + Math.sin(Math.PI * a) * F.f.index * 2.4, F.away[1] * a); if (moving) renderer.shadowMap.needsUpdate = true; }
    // keep the home clear of the buttons at the bottom
    { const k = S.mode === 'walk' ? (S.fly ? 1 - ease(S.fly.t) : 0) : S.fly && S.fly.from.fov > 45 ? ease(S.fly.t) : 1, o = Math.round(innerHeight * 0.035 * k); if (o) camera.setViewOffset(innerWidth, innerHeight, 0, o, innerWidth, innerHeight); else camera.clearViewOffset(); }
    camera.near = S.inside ? 0.05 : Math.max(0.05, camera.position.y * 0.04); camera.updateProjectionMatrix();
    // below the ceiling line the home has its roof, outside light and sky
    // a page that opens in a room starts there, without a change of light
    const nowIn = S.mode === 'walk' && camera.position.y < me.y + house.floors[walker.floorAt(me.y + 0.1)].ceiling - 0.12 || (S.mode === 'walk' && !S.fly) || (S.fly?.hop ?? false); if (nowIn !== S.inside && S.flip === null) { if (S.straight) setInside(nowIn); else S.flip = 0; } if (!S.fly) S.straight = false;
    if (S.flip !== null) { S.flip += dt / 0.7; if (S.flip >= 0.5 && S.inside !== nowIn) setInside(nowIn); S.sun = Math.abs(1 - 2 * Math.min(1, S.flip)); if (S.flip >= 1) { S.flip = null; S.sun = 1; } }
    sun.intensity = (S.inside ? 5 : 2.9) * (1 - S.eve) * S.sun * (S.intro < 1 ? S.rise ?? 0 : 1); renderer.toneMappingExposure = mix(S.inside ? 1.22 : 0.98, S.inside ? 1.12 : 1.05, S.eve); scene.environmentIntensity = mix(0.55, 0.22, S.eve);
    if (S.inside) { scene.fog.color.lerpColors(BG.fogDay, BG.fogEve, S.eve); scene.fog.near = 8; scene.fog.far = 85; } else { bg.lerpColors(BG.day, BG.eve, S.eve); scene.fog.color.copy(bg); const r = Math.max(camera.position.distanceTo(mid), 14); scene.fog.near = r * 1.12; scene.fog.far = r * 2.1; }
    // doors to the outside open as you come near; inner doors stand open
    for (const F of shown()) for (const { leaf: L, o } of F.doors) { const near = S.mode === 'walk' && Math.abs(me.y - L.y) < 1 && dist([me.x, me.z], L.at) < 1.25, want = S.intro < 1 || S.mode !== 'walk' ? (L.outside && !o.entrance ? 0.5 : 0.92) : L.outside ? (near ? 1 : 0) : 1; if (L.now < 0) L.now = want; L.now += (want - L.now) * (1 - Math.exp(-6 * Math.max(dt, still ? 1 : 0))); for (const p of L.parts) if (p.slide) { const k = p.slide.by * L.now; p.piv.position.x = p.slide.from[0] + p.slide.d[0] * -k * 0; p.piv.position.z = p.slide.from[1]; p.piv.scale.x = 1; p.piv.position.x += p.slide.d[0] * k; p.piv.position.z += p.slide.d[1] * k; } else p.piv.rotation.y = -(p.base + p.turn * L.now * (L.wide ?? 1.48)); F.solid.scale.y = 1; }
    for (const F of shown()) for (const { leaf: L } of F.doors) for (const p of L.parts) p.piv.scale.y = S.intro < 1 ? uniforms.uGrow.value : 1;
    // room name, map
    if (S.mode === 'walk') { const k = walker.floorAt(me.y + 0.1), r = walker.roomAt([me.x, me.z], me.y + 0.1), id = k + '/' + (r?.id || ''); if (id !== lastMap) { lastMap = id; if (mapFloor !== k) drawMap(k); const el = $('#room'); el.textContent = r ? r.name : 'Outside'; if (r) { const s = document.createElement('span'); s.textContent = about + area(r.area); el.append(s); } document.querySelectorAll('#map path.r').forEach((p) => p.classList.toggle('on', p.dataset.id === r?.id)); } if (dot) { dot.style.display = mapFloor === k ? '' : 'none'; dot.setAttribute('transform', `translate(${me.x.toFixed(3)} ${me.z.toFixed(3)}) rotate(${((-me.yaw * 180) / Math.PI).toFixed(1)})`); } }
    $('#room').style.opacity = S.mode === 'walk' && !S.fly ? 1 : 0;
    camera.updateMatrixWorld(); if (S.mode === 'plan') { const taken = []; for (const { e, r, f } of labels) { const F = floors[f.index]; V.set(r.spot[0] + F.group.position.x, 0, r.spot[1] + F.group.position.z).project(camera); e.style.left = `${(V.x * 0.5 + 0.5) * innerWidth}px`; e.style.top = `${(0.5 - V.y * 0.5) * innerHeight}px`; const x = (V.x * 0.5 + 0.5) * innerWidth, y = (0.5 - V.y * 0.5) * innerHeight, w = (e.w = e.w || e.offsetWidth) / 2 + 1, h = (e.h = e.h || e.offsetHeight) / 2 + 1, hit = taken.some((q) => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < q[3] + h); e.style.visibility = hit ? 'hidden' : ''; if (!hit) taken.push([x, y, w, h]); } }
    extra?.after?.(camera); renderer.render(scene, camera);
  }
  let last = 0, slow = 0, count = 0; const loop = (t) => { const raw = (t - last) / 1000, dt = Math.min(0.05, last ? raw : 0.016); last = t; if (!S.pause) { frame(dt); count++; if (raw > 0.034 && raw < 0.5 && !S.slow) { if (++slow > 50) { S.slow = true; size(); } } else slow = Math.max(0, slow - 1); } requestAnimationFrame(loop); };
  // a plug-in may add things to the scene, a view of its own and a panel
  if (plug) extra = plug.start({ uniforms, aniso, build, dress, get wave() { return S.wave; }, get mats() { return mats; }, data, house, floors, scene, home, camera, renderer, sun, S, me, orbit, go, buttons, aspect, wake, ask, calm, $ });
  { // links that open at one place: ?room=ID, ?view=plan, &evening, &bare
    S.straight = true; const id = ask.get('room'), f = id && house.floors.find((g) => g.rooms.some((r) => r.id === id)), view = ask.get('view') || (extra?.opens && !id ? extra.mode : null), T = 0.01;
    if (calm || ask.has('still') || f || view) { S.intro = 0.9999; S.touched = true; } if (ask.has('bare')) setFurniture(false); if (ask.has('evening')) { setEvening(true); S.eve = 1; }
    if (f) { visit(f.index, id); S.fly.time = T; } else if (['walk', 'plan', 'doll', extra?.mode].includes(view)) go(view, T);
  } buttons(); frame(0); if (S.fly && S.fly.time <= 0.01) frame(0.02); const w = $('#wait'); w.style.opacity = 0; if (ask.has('still')) w.remove(); else setTimeout(() => w.remove(), 600); requestAnimationFrame(loop);

  // for tests, embedding and making clips: window.walkable
  window.walkable = {
    house, get items() { return items; }, extra, go: (m, t) => { wake(); go(m, t); }, visit, evening: setEvening, furniture: setFurniture, walker, get nav() { return (nav = nav || new Nav(house, walker)); },
    get state() { return { mode: S.mode, x: me.x, y: me.y, z: me.z, yaw: me.yaw, pitch: me.pitch, flying: !!S.fly, intro: S.intro, inside: S.inside, room: walker.roomAt([me.x, me.z], me.y + 0.1)?.id || null, info: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } }; },
    place: (x, z, yaw, floor = 0, pitch = -0.06) => { S.touched = true; Object.assign(me, { x, z, yaw, y: house.floors[floor].y, pitch }); S.route = null; }, orbit: (th, ph, r) => { S.touched = true; Object.assign(orbit, { th, ph, vth: 0 }); if (r) orbit.r = homeR() * r; },
    pause: (v) => { S.pause = v; }, render: (dt = 0) => frame(dt), replay: () => { S.intro = 0; S.wait = 0; S.touched = false; S.fly = null; S.mode = 'doll'; S.apart = S.apartTo = many ? 1 : 0; setInside(false); document.body.classList.remove('walk', 'plan'); buttons(); },
  };
}
