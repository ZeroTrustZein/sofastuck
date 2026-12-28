// Turns a page into a clip: draws every picture at a fixed time step, adds the captions, and saves an MP4 file.
// Loaded by the viewer as its plug-in. The page's own plug-in, if it has one, goes on working inside it.
import * as own from './own.js';
import { writeMp4 } from './mp4.mjs';
import { makeShot, SHAPES } from './shots.mjs';
import { clamp, project, out, soft } from './motion.mjs';

const TONE = { yes: '#1b8a4c', close: '#a86a00', no: '#c22f24' }, SERIF = 'ui-serif, Georgia, "Times New Roman", serif', SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const first = own.first;

export function start(ctx) {
  const inner = own.start ? own.start(ctx) : null, { data, S, me, scene, camera, renderer, uniforms, aspect } = ctx, set = data.clip, ask = new URLSearchParams(location.search), auto = ask.get('to'); let view = null, W = 1080, H = 1920, clock = 0, bare = false;
  // animations of the page that follow the wall clock follow the clip instead, and nothing is prepared behind its back
  const real = performance.now.bind(performance); performance.now = () => clock * 1000; Object.defineProperty(document, 'hidden', { get: () => true }); S.pause = true; S.touched = true;
  const home = { ...data, spots: data.spots }, stage = Object.assign(document.createElement('canvas'), { id: 'stage' }), g = stage.getContext('2d', { alpha: false, willReadFrequently: true });
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
#c,#head,#room,#bar,#map,#about,#hint,#stick,#labels,#fit,.gate,#styles,#styled{display:none!important}
#clip{position:fixed;inset:0;display:grid;grid-template-rows:1fr auto;gap:14px;padding:16px;justify-items:center;background:#e6dfd4}
#stage{min-height:0;max-width:100%;max-height:calc(100vh - 110px);align-self:center;border-radius:12px;box-shadow:0 10px 40px rgba(60,45,30,.25)}
#clip nav{display:flex;gap:8px;align-items:center;min-height:48px;flex-wrap:wrap;justify-content:center}#clip button{height:44px;padding:0 18px;border-radius:10px;background:#fcf9f4;border:1px solid var(--line)}#clip button.main{background:var(--ink);color:#fff}#clip button[aria-pressed=true]{outline:2px solid var(--ink)}#clip button:disabled{opacity:.45;cursor:default}` }));

  // ---- one picture ------------------------------------------------------------------
  const extra = Object.create(inner || {}, {
    after: { value: (cam) => { if (!view) return; const c = view.cam; cam.clearViewOffset(); cam.position.set(...c.p); cam.rotation.set(c.pitch, c.yaw, 0, 'YXZ'); cam.fov = c.fov; cam.aspect = W / H; cam.near = S.inside ? 0.05 : Math.max(0.05, Math.min(1, c.p[1] * 0.04)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      if (S.intro < 1) renderer.toneMappingExposure *= 1 + 0.75 * (1 - (S.rise ?? 1)); // the drawing is lit well before the sun comes up
      // only what stands well in front of the item is cut away, not the wall behind it
      if (uniforms.uSee.value[3] > 0) { const q = uniforms.uSee.value, l = Math.hypot(c.p[0] - q[0], c.p[1] - q[1], c.p[2] - q[2]), k = (view.clear || 0.5) / l; uniforms.uSee.value = [q[0] + (c.p[0] - q[0]) * k, q[1] + (c.p[1] - q[1]) * k, q[2] + (c.p[2] - q[2]) * k, q[3] * (1 - k)]; }
      if (!S.inside) { const b = data.house.bounds, r = Math.hypot(c.p[0] - (b[0] + b[2]) / 2, c.p[1], c.p[2] - (b[1] + b[3]) / 2); scene.fog.near = r * 1.12; scene.fog.far = r * 2.1; } } },
  });
  if (!inner) extra.mode = 'none';
  const fine = Number(ask.get('fine')) || 1.5;
  const sized = () => { const w = Math.round(W * fine), h = Math.round(H * fine); if (renderer.domElement.width !== w || renderer.domElement.height !== h) { renderer.setPixelRatio(1); renderer.setSize(w, h, false); } if (stage.width !== W || stage.height !== H) { stage.width = W; stage.height = H; } };
  function put(v, inside, dt) {
    view = v; S.mode = inside ? 'walk' : v.mode === 'walk' ? 'doll' : v.mode; S.fly = null; S.route = null; S.touched = true; S.apart = S.apartTo = inside ? 0 : v.apart ?? 0;
    if (v.rise === undefined) { if (!bare) { S.intro = 0.5; ctx.wake(); bare = true; } /* takes the sheet with the drawing off the floors */ S.intro = 1; uniforms.uGrow.value = 1; uniforms.uPop.value = 2; S.rise = 1; } else { S.intro = (v.rise - dt) / 6.4; bare = false; }
    if (v.me) Object.assign(me, v.me, { sy: v.me.y }); if (v.mode === 'carry') inner.seek(v.now / v.end);
    // the change between open house and closed rooms is done at once; the clip fades between the two itself
    S.flip = S.inside !== inside ? 0.999 : null;
    window.walkable.render(dt); S.flip = null; S.sun = 1;
  }
  const paint = (alpha) => { g.globalAlpha = alpha; g.imageSmoothingQuality = 'high'; g.drawImage(renderer.domElement, 0, 0, W, H); g.globalAlpha = 1; };
  function draw(shot, t, dt) {
    sized(); clock = t; const v = shot.at(t); v.end = shot.end; for (const s of shot.switches || []) if (!s.done && t >= s.t) { s.done = true; if (s.from) { S.mode = 'walk'; S.fly = null; [me.x, me.z] = s.from; } inner.show(s.id, s.time); }
    const k = clamp(v.inside || 0); if (k <= 0 || k >= 1) { put(v, k >= 1, dt); paint(1); } else { put(v, false, dt); paint(1); put(v, true, 0); paint(k); }
    words(shot, t, v);
  }

  // ---- words, in the page's own type ----------------------------------------------------
  const wrap = (text, font, width) => { g.font = font; const L = []; let line = ''; for (const w of text.split(' ')) { const q = line ? `${line} ${w}` : w; if (g.measureText(q).width > width && line) { L.push(line); line = w; } else line = q; } if (line) L.push(line); return L; };
  const u = () => (H > W ? W / 1080 : H / 1080);
  function card(big, small, { tone = null, size, x, y, align = 'middle', alpha = 1, scale = 1 }) {
    const k = u(), fb = `600 ${size * k}px ${SERIF}`, fs = `500 ${Math.max(36, size * 0.56) * k}px ${SANS}`, most = (H > W ? 0.8 : 0.5) * W, A = wrap(big, fb, most), B = small ? wrap(small, fs, most) : [], width = (L, f) => { g.font = f; return Math.max(0, ...L.map((l) => g.measureText(l).width)); }, w = Math.max(width(A, fb), width(B, fs)) + size * 1.05 * k, lb = size * 1.14 * k, ls = Math.max(48, size * 0.76) * k, h = A.length * lb + B.length * ls + size * 0.62 * k;
    const left = clamp(x - w / 2, W * 0.055, W * 0.945 - w), top = align === 'above' ? y - h : align === 'below' ? y : y - h / 2; g.save(); g.globalAlpha = alpha; g.translate(left + w / 2, top + h / 2); g.scale(scale, scale); g.translate(-w / 2, -h / 2);
    g.shadowColor = 'rgba(40,28,16,.28)'; g.shadowBlur = 26 * k; g.shadowOffsetY = 6 * k; g.fillStyle = tone ? TONE[tone] : 'rgba(252,249,244,.95)'; g.beginPath(); g.roundRect(0, 0, w, h, size * 0.3 * k); g.fill(); g.shadowColor = 'transparent';
    g.textAlign = 'center'; g.textBaseline = 'middle'; let q = size * 0.31 * k; g.fillStyle = tone ? '#fff' : '#2b2723'; g.font = fb; for (const l of A) { g.fillText(l, w / 2, q + lb / 2); q += lb; } g.fillStyle = tone ? 'rgba(255,255,255,.92)' : '#6b6258'; g.font = fs; for (const l of B) { g.fillText(l, w / 2, q + ls / 2); q += ls; } g.restore(); return [left, top, w, h];
  }
  const pop = (t, a, b, last) => { const i = clamp((t - a) / 0.22), o = b >= last ? 1 : clamp((b - t) / 0.18); return { alpha: Math.min(a <= 0 ? 1 : soft(i), soft(o)), scale: a <= 0 ? 1 : 0.86 + 0.14 * out(i) }; };
  function words(shot, t, v) {
    const T = H > W, taken = [];
    for (const c of shot.captions) if (t >= c.from && t < c.to) taken.push(card(c.big, c.small, { ...pop(t, c.from, c.to, shot.seconds), tone: c.tone, size: T ? 74 : 62, x: T ? W / 2 : 0, y: T ? H * 0.145 : H * 0.93, align: T ? 'below' : 'above' }));
    for (const p of shot.pins || []) if (t >= p.from && t < p.to) { const s = project(v.cam, W / H, p.at); if (s.z > 0) card(p.big, p.small, { ...pop(t, p.from, p.to, shot.seconds), tone: p.tone, size: T ? 56 : 44, x: s.x * W, y: clamp(s.y * H, H * (T ? 0.36 : 0.2), H * 0.8), align: 'above' }); }
  }

  // ---- the file ------------------------------------------------------------------------------
  const breathe = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  // The picture is turned into the plain video colours (BT.709, 16 to 235) here, so that every browser and phone shows the same.
  let yuv = null; const plain = () => { const px = g.getImageData(0, 0, W, H).data, n = W * H; yuv = yuv?.length === n * 1.5 ? yuv : new Uint8Array(n * 1.5); const q = W * 4; let c = n, d = n + n / 4;
    for (let i = 0, j = 0; i < n; i++, j += 4) yuv[i] = (11966 * px[j] + 40254 * px[j + 1] + 4064 * px[j + 2] + 1081344) >> 16;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const j = (y * W + x) * 4, r = px[j] + px[j + 4] + px[j + q] + px[j + q + 4], G = px[j + 1] + px[j + 5] + px[j + q + 1] + px[j + q + 5], b = px[j + 2] + px[j + 6] + px[j + q + 2] + px[j + q + 6]; yuv[c++] = (-6596 * r - 22189 * G + 28784 * b + 33685504) >> 18; yuv[d++] = (28784 * r - 26145 * G - 2639 * b + 33685504) >> 18; } return yuv; };
  const COLOUR = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false };
  async function film({ shape = 'tall', fps = 60, rate = 9e6, onStep = () => {}, only = null }) {
    ({ width: W, height: H } = SHAPES[shape]); const shot = makeShot(home, { ...set, shape }), n = Math.round(shot.seconds * fps);
    if (only) { for (const t of only) { for (let q = Math.max(0, t - 0.5); q < t; q += 1 / 30) draw(shot, q, 1 / 30); draw(shot, t, 1 / 30); await onStep(t, await new Promise((r) => stage.toBlob(r, 'image/jpeg', 0.9))); } return null; }
    if (typeof VideoEncoder === 'undefined') throw new Error('This browser cannot write video. Open this page in a recent Chrome or Edge.');
    let config = null; for (const codec of ['avc1.64002a', 'avc1.4d002a', 'avc1.42002a']) { for (const hardwareAcceleration of ['prefer-software', 'no-preference']) { const c = { codec, width: W, height: H, framerate: fps, bitrate: rate, bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' }, hardwareAcceleration }; if ((await VideoEncoder.isConfigSupported(c).catch(() => null))?.supported) { config = c; break; } } if (config) break; }
    if (!config) throw new Error('This browser cannot write H.264 video. Open this page in a recent Chrome or Edge.');
    const samples = []; let setup = null, broken = null; const enc = new VideoEncoder({ error: (e) => { broken = e; }, output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); samples.push({ data: d, key: c.type === 'key', at: Math.round((c.timestamp * fps) / 1e6) }); if (m?.decoderConfig?.description) setup = setup || new Uint8Array(m.decoderConfig.description).slice(); } }); enc.configure(config);
    const t0 = real(); draw(shot, 0, 0); // the first picture also loads everything onto the graphics card
    for (let i = 0; i < n; i++) {
      draw(shot, i / fps, i ? 1 / fps : 0); const f = new VideoFrame(plain(), { format: 'I420', codedWidth: W, codedHeight: H, timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps), colorSpace: COLOUR }); enc.encode(f, { keyFrame: i % fps === 0 }); f.close(); if (broken) throw broken;
      if (i % 5 === 0) { onStep(i / n); await breathe(); } while (enc.encodeQueueSize > 6) await breathe();
    }
    await enc.flush(); if (broken) throw broken; enc.close(); onStep(1); return { bytes: writeMp4({ width: W, height: H, fps, setup, samples, colour: COLOUR }), seconds: shot.seconds, took: (real() - t0) / 1000 };
  }

  // ---- driven by the command line, or by the buttons -----------------------------------------------
  const post = (what, body) => fetch(`/${auto}/${what}`, { method: 'POST', body });
  async function byCommand() { try { const only = ask.get('only')?.split(',').map(Number), shape = ask.get('shape') || 'tall'; let told = real(); const res = await film({ shape, fps: Number(ask.get('fps')) || 60, rate: Number(ask.get('rate')) || 9e6, only, onStep: async (k, blob) => { if (blob) return post(`picture-${k}`, blob); if (real() - told > 1000) { told = real(); post('step', String(k)); } } }); await post(only ? 'done' : 'file', only ? '' : res.bytes); } catch (e) { await post('fail', String(e?.message || e)); } }
  function byHand() {
    const box = Object.assign(document.createElement('div'), { id: 'clip' }), nav = document.createElement('nav'), say = document.createElement('span'), make = (t, f, cls = '') => { const b = Object.assign(document.createElement('button'), { textContent: t, className: cls, onclick: f }); nav.append(b); return b; }; box.append(stage, nav); document.body.append(box);
    let shape = matchMedia('(orientation: portrait)').matches || !set.shape ? 'tall' : set.shape, shot, t = 0, was = 0, busy = false; const pick = (s) => { shape = s; ({ width: W, height: H } = SHAPES[s]); shot = makeShot(home, { ...set, shape }); t = 0; for (const [k, b] of kinds) b.setAttribute('aria-pressed', k === s); }, kinds = Object.entries(SHAPES).map(([k, s]) => [k, make(s.name[0].toUpperCase() + s.name.slice(1), () => pick(k))]);
    const save = make('Save clip', async () => { busy = true; nav.querySelectorAll('button').forEach((b) => { b.disabled = true; }); try { const r = await film({ shape, onStep: (k) => { say.textContent = `Drawing the clip: ${Math.round(k * 100)}%`; } }), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.bytes], { type: 'video/mp4' })); a.download = `${(set.name || 'clip')}-${SHAPES[shape].name}.mp4`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); say.textContent = `Saved, ${r.seconds.toFixed(1)} seconds long.`; } catch (e) { say.textContent = e.message; } nav.querySelectorAll('button').forEach((b) => { b.disabled = false; }); pick(shape); busy = false; }, 'main'); save.title = 'Draws every picture and saves an MP4 file'; nav.append(say); pick(shape);
    const loop = (now) => { const dt = Math.min(0.1, (now - was) / 1000); was = now; if (!busy) { t += dt; if (t > shot.seconds + 0.8) pick(shape); draw(shot, Math.min(t, shot.seconds - 0.001), dt); } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  setTimeout(function wait() { if (!window.walkable) return setTimeout(wait, 20); document.getElementById('wait')?.remove(); if (auto) byCommand(); else byHand(); }, 0);
  return extra;
}
