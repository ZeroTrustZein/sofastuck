// Adds the row of styles to the page. Picking one sends a line of light across the home, and the new style stands behind it.
import { dressing, drop } from './style.js';
import { paint } from './materials.js';

const itemsOf = (data, st) => { const gone = new Set([...st.gone, ...st.more.map((i) => i.id)]); return [...data.items.filter((i) => !gone.has(i.id)), ...st.more]; };
const sets = new Map(), small = matchMedia('(pointer: coarse)').matches; let gl = null, now = null;
const prepare = (data, st) => { if (!sets.has(st.id)) sets.set(st.id, { ...dressing(st, gl, small, paint), items: itemsOf(data, st) }); return sets.get(st.id); };

/** The look of the first view. */
export function first({ data, aniso, uniforms }) {
  gl = { aniso, uniforms }; const want = new URLSearchParams(location.search || location.hash.slice(1)).get('style'), L = data.plug.styles; now = L.find((s) => s.id === want) || L[0]; return prepare(data, now);
}
export function start(ctx) {
  const { data, build, dress, S, wake, calm, ask, $ } = ctx, L = data.plug.styles, el = (tag, set, ...kids) => { const e = Object.assign(document.createElement(tag), set); e.append(...kids); return e; };
  sets.get(now.id).floors = ctx.floors.map((F) => ({ ...F }));
  document.head.append(el('style', { textContent: `
#styles{position:fixed;left:50%;bottom:calc(max(18px,env(safe-area-inset-bottom)) + 62px);transform:translateX(-50%);display:flex;gap:4px;padding:5px;max-width:calc(100vw - 20px);overflow-x:auto;scrollbar-width:none}
#styles button{display:flex;align-items:center;gap:8px;padding:5px 12px 5px 6px;border-radius:8px;white-space:nowrap;transition:background .15s}#styles button:hover{background:rgba(140,115,85,.15)}#styles button[aria-pressed=true]{background:var(--ink);color:#fff}body.eve #styles button[aria-pressed=true]{color:#201d1a}
#styles i{display:grid;grid-template-columns:1fr 1fr;width:30px;height:30px;border-radius:7px;overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.18);flex:none}
#styled{position:fixed;left:50%;top:max(16px,env(safe-area-inset-top));transform:translateX(-50%);text-align:center;pointer-events:none;opacity:0;transition:opacity .45s;padding:9px 24px 11px;white-space:nowrap}#styled b{display:block;font:600 30px/1.15 ui-serif,Georgia,serif;letter-spacing:-.01em}#styled span{color:var(--soft);font-size:14px}
body.walk #styled{top:70px}#hint{bottom:146px}#stick{bottom:154px}
@media(max-width:760px){#styles button{flex-direction:column;gap:3px;padding:5px 6px;font-size:11px;width:76px;white-space:normal;line-height:1.15;text-align:center;flex:none}#styles i{width:44px;height:26px}#styles{left:10px;right:10px;transform:none;max-width:none;justify-content:safe center}#styled{top:74px}#styled b{font-size:23px}#styled span{font-size:12px}#room{bottom:152px}#hint{bottom:262px}#stick{bottom:166px}#about{top:auto;bottom:calc(max(18px,env(safe-area-inset-bottom)) + 142px)}}` }));
  const bar = el('nav', { id: 'styles', className: 'card', ariaLabel: 'Styles' }), big = el('div', { id: 'styled', className: 'card', role: 'status' }); document.body.append(big); if (L.length > 1) document.body.append(bar);
  const of = (s, set, t) => (s[set][t] || s[set].default).colour, buttons = L.map((s) => { const i = el('i', {}); for (const c of [of(s, 'walls', 'living'), s.textiles[0].accent, of(s, 'floors', 'living'), s.makes.sofa === 'buttoned' ? s.colours.leather : s.textiles[0].main]) { const q = el('span', {}); q.style.background = c; i.append(q); } const b = el('button', { title: s.line || s.name }, i, s.name); b.onclick = () => { stop(); show(s.id); }; bar.append(b); return b; });
  const mark = () => { L.forEach((s, i) => { buttons[i].setAttribute('aria-pressed', s === now); if (s === now && L.length > 1 && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: buttons[i].offsetLeft - bar.clientWidth / 2 + 40, behavior: calm ? 'auto' : 'smooth' }); }); };
  let fade = 0; const title = (s, time = 2600) => { big.replaceChildren(el('b', { textContent: s.name }), el('span', { textContent: s.line || '' })); big.style.opacity = 1; clearTimeout(fade); fade = setTimeout(() => { big.style.opacity = 0; }, time); };
  const ready = (s) => { const q = prepare(data, s); q.floors = q.floors || build(q.mats, q.items); return q; };
  const next = () => L[(L.indexOf(now) + 1) % L.length];
  // The next style is handed to the graphics card a few pieces at a time, drawn but not yet let through, so that switching does not stall.
  let load = null; const unload = () => { if (!load) return; clearTimeout(load.timer); for (const F of load.q.floors) ctx.home.remove(F.group); for (const m of load.all) m.visible = true; load = null; };
  const hand = (q) => { const all = []; q.floors.forEach((F, i) => { F.group.position.copy(ctx.floors[i].group.position); F.group.traverse((o) => { if (o.isMesh && o.visible) all.push(o); }); }); all.forEach((m) => { m.visible = false; }); q.side.value = -1; ctx.uniforms.uWave.value = [0, 0, -0.3]; for (const F of q.floors) ctx.home.add(F.group); load = { q, all, timer: 0 }; let k = 0; const step = () => { if (k >= all.length) return unload(); for (const m of all.slice(k, k + 5)) m.visible = true; k += 5; load.timer = setTimeout(step, 45); }; step(); };
  let ahead = 0; const warm = () => { clearTimeout(ahead); ahead = setTimeout(() => { if (S.wave || document.hidden) return warm(); const n = next(); if (small) for (const [id, q] of sets) if (id !== now.id && id !== n.id) { drop(q); sets.delete(id); } if (!sets.has(n.id)) { prepare(data, n); return warm(); } if (!sets.get(n.id).floors) hand(ready(n)); }, 350); };
  function show(id, time = calm ? 0.01 : S.mode === 'walk' ? 1.9 : 2.7) { const s = L.find((q) => q.id === id); if (!s || s === now) return; unload(); const q = ready(s); now = s; dress(q, { time }); title(s); mark(); warm(); }
  // the first time round the page shows its styles by itself, until somebody touches it
  let tour = L.length > 1 && !calm && !ask.has('still') && !ask.get('style') && !ask.get('room') && !ask.get('view'), t = 0, turns = 0; S.hold = L.length > 1; const stop = () => { tour = false; };
  let was = performance.now(); const tick = () => { const n = performance.now(), dt = Math.min(0.1, (n - was) / 1000); was = n; if (S.touched) stop(); if (!tour) return; if (S.intro >= 1 && !S.wave && !S.pause) t += dt; if (t > (turns ? 2.2 : 2)) { t = 0; if (++turns > L.length * 2) return stop(); show(next().id); } requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const about = $('#about div'), C = data.plug.changes; if (about && C.length) about.prepend(el('h2', { textContent: 'Changes you asked for' }), el('ul', {}, ...C.map((c) => el('li', { textContent: c.done ? `Done: ${c.words}.` : `Not done: ${c.words}.${c.near.length ? ` What works: ${c.near.join(', or ')}.` : ''}` }))));
  mark(); warm(); return { styles: L.map((s) => s.id), show: (id, time) => { stop(); S.touched = true; show(id, time); }, get style() { return now.id; }, tour: () => { tour = true; t = 0; turns = 0; S.touched = false; requestAnimationFrame(tick); } };
}
