// plan.json -> one HTML file with everything inside.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Picture, encodePNG } from './image.mjs';
import { inPolygon, dist, add, Walker, Nav, dot, sub, facePoint, segDistance, OUTDOOR, tidy, lineHit } from './geometry.mjs';
import { entrance } from './check.mjs';
import { furnish, invented, sayItem } from './furnish.mjs';
import { bake, PROBE } from './bake.mjs';
import { mapper } from './trace.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), assets = path.resolve(here, '../../assets');
const TOP = 2.4;

/** Real light spans a far wider range than a screen. Bring rooms to a comfortable level, keep the shape of it. */
export function tone(mean, target, power, keep = 1) {
  return (r, g, b) => { const L = 0.25 * r + 0.5 * g + 0.25 * b; if (L <= 0) return [0, 0, 0]; let v = target * Math.pow(L / mean, power); v = TOP * (1 - Math.exp(-v / TOP)); const k = v / L; return [r, g, b].map((c) => (c * keep + L * (1 - keep)) * k).map((x) => Math.sqrt(Math.min(1, x / TOP))); };
}
const uri = (b, type = 'image/png') => `data:${type};base64,${Buffer.from(b).toString('base64')}`;

/** The drawing the home grows out of, cut to size and kept small. */
export function paper(pic, house, plan, floor, whole) {
  const m = mapper(house, plan, floor), s = m.s, b = whole; let k = 1; const pad = 1 / s;
  const q0 = m.toPx([b[0], b[1]]), q1 = m.toPx([b[2], b[3]]), x0 = Math.max(0, Math.floor(q0[0] - pad)), y0 = Math.max(0, Math.floor(q0[1] - pad)), x1 = Math.min(pic.w, Math.ceil(q1[0] + pad)), y1 = Math.min(pic.h, Math.ceil(q1[1] + pad)), cut = pic.crop(x0, y0, x1, y1);
  let png; for (let size = 1500; ; size *= 0.8) { k = Math.min(1, size / Math.max(cut.w, cut.h)); const o = k < 1 ? cut.resize(cut.w * k, cut.h * k) : new Picture(cut.w, cut.h, cut.data.slice()); for (let i = 0; i < o.data.length; i++) o.data[i] = Math.min(255, Math.round(o.data[i] / 12) * 12.75); png = encodePNG(o); if (png.length < 650e3 || size < 700) break; }
  const p = m.toM([x0, y0]); return { src: uri(png), x: p[0], z: p[1], w: (x1 - x0) * s, h: (y1 - y0) * s };
}

/** A place to stand in each room that shows the most of it. */
export function viewpoints(house, items) {
  const walker = new Walker(house, items), nav = new Nav(house, walker), out = {};
  // open door leaves hide the view too
  const leaf = (w, o) => (o.style === 'double' ? [true, false] : [o.hingeAtStart]).map((s) => { const L = o.style === 'double' ? o.leaves[s ? 0 : 1] : o.width, h = facePoint(w, o.swing || 1, s ? o.t0 : o.t1), e = add(add(h, w.n, (o.swing || 1) * L), w.d, (s ? 1 : -1) * L * 0.09); return [h, e]; });
  const leaves = house.floors.map((f) => f.walls.flatMap((w) => w.openings.filter((o) => o.type === 'door' && (o.style === 'hinged' || o.style === 'double') && !o.entrance && o.swing).flatMap((o) => leaf(w, o)))), outer = house.floors.map((f) => f.walls.flatMap((w) => w.openings.filter((o) => o.type === 'door' && o.sides.some((id) => { const r = f.rooms.find((q) => q.id === id); return !r || OUTDOOR.has(r.type); })).map((o) => o.at)));
  const see = (f, p, yaw, tall) => { const d = [-Math.sin(yaw), -Math.cos(yaw)]; let t = 0.1; for (; t < 9; t += 0.1) { const q = add(p, d, t); if (f.walls.some((w) => { const r = sub(q, w.a), u = dot(r, w.d); return Math.abs(dot(r, w.n)) < w.t / 2 && u > 0 && u < w.L && !w.openings.some((o) => o.type !== 'window' && !o.entrance && u > o.t0 && u < o.t1); })) break; if (leaves[f.index].some(([a, b]) => segDistance(q, a, b).d < 0.07)) break; if (tall.some((i) => Math.abs(dot(sub(q, i.c), [Math.cos(i.angle), Math.sin(i.angle)])) < i.w / 2 && Math.abs(dot(sub(q, i.c), [-Math.sin(i.angle), Math.cos(i.angle)])) < i.d / 2)) break; } return t; };
  for (const f of house.floors) for (const r of f.rooms) {
    const tall = items.filter((i) => i.floor === f.index && i.h > 1.25 && i.solid && i.type !== 'plant' && i.type !== 'lamp'), low = items.filter((i) => i.floor === f.index && i.room === r.id && i.solid), cells = []; const g = nav.ok[f.index]; for (let k = 0; k < g.length; k++) if (g[k] && inPolygon(nav.cellPoint(k), r.clear)) cells.push(nav.cellPoint(k));
    const pick = cells.filter((_, i) => i % Math.max(1, Math.floor(cells.length / 90)) === 0); let best = null;
    const wins = f.walls.flatMap((w) => w.openings.filter((o) => o.type === 'window' && o.sides.includes(r.id)).map((o) => o.at)).concat(f.walls.filter((w) => w.kind === 'glass' && inPolygon(add(add(w.a, w.d, w.L / 2), w.n, 0.3), r.polygon) !== inPolygon(add(add(w.a, w.d, w.L / 2), w.n, -0.3), r.polygon)).map((w) => add(w.a, w.d, w.L / 2)));
    for (const p of pick) for (let a = 0; a < 16; a++) {
      const seen = rate(f, r, p, (a / 16) * Math.PI * 2, tall, low, wins); if (seen && (!best || seen.s > best.s)) best = seen;
    }
    if (best) out[f.index + '/' + r.id] = { p: best.p.map((v) => +v.toFixed(2)), yaw: +best.yaw.toFixed(3), pitch: +best.pitch.toFixed(2) };
  }
  function rate(f, r, p, yaw, tall, low, wins) {
      if (leaves[f.index].some(([h, e]) => segDistance(p, h, e).d < 0.3) || (r.area > 5 && outer[f.index].some((q) => dist(p, q) < 1.45))) return null;
      const d = [-Math.sin(yaw), -Math.cos(yaw)], v = [-0.42, -0.2, 0, 0.2, 0.42].map((z) => see(f, p, yaw + z, tall)); let s = Math.min(5, v[2]) * 0.7 + v.reduce((q, x) => q + Math.min(5.5, x), 0) / 5 - (Math.min(...v) < 0.7 ? 1.4 : 0);
      const ahead = (q) => { const e = sub(q, p), l = Math.hypot(...e); return l > (r.area < 5 ? 0.6 : 0.9) && dot(e, d) / l > (r.area < 5 ? 0.75 : 0.82); }; s += Math.min(3, low.filter((i) => ahead(i.c)).length) * (r.area < 5 ? 1.5 : 0.5) + (wins.some(ahead) ? 0.7 : 0) - low.filter((i) => dist(i.c, p) < 0.9 && dot(sub(i.c, p), d) > 0).length * 0.5 - (items.some((i) => ['plant', 'ledge', 'bottles'].includes(i.type) && i.floor === f.index && dist(i.c, p) < 1.25 && dot(sub(i.c, p), d) > -0.1) ? 2.5 : 0);
      let own = 0.4; while (own < 5 && inPolygon(add(p, d, own), r.polygon)) own += 0.3; if (own < v[2] - 0.6) s -= (Math.min(5, v[2]) - own) * 1.15; if (own < 1) s -= 1; s -= Math.max(0, 1.1 - Math.min(v[0], v[4])) * 0.8; for (const i of low) if (['bed', 'sofa', 'single', 'desk', 'kitchen'].includes(i.type)) { const e = sub(p, i.c), f0 = [-Math.sin(i.angle), Math.cos(i.angle)]; if (ahead(i.c)) s += dot(e, f0) / Math.hypot(...e) * 1.1; } return { s, p, yaw, pitch: -Math.min(0.42, Math.max(0.07, 0.62 - 0.17 * Math.min(own, v[2]))) };
  }
  /** The first view of a visit: a few steps inside the front door, looking where there is most to see,
   *  with nothing close by across the picture, the open front door least of all. */
  const first = (st) => {
    const f = house.floors[st.floor], cell = nav.near(st.p, st.floor, 1.2); if (cell < 0) return { p: st.p, yaw: Math.atan2(-st.dir[0], -st.dir[1]) };
    const { D } = nav.flood(st.floor, cell), own = leaf(st.wall, st.opening), solid = items.filter((i) => i.floor === f.index && i.solid && i.h > 1.25 && i.type !== 'plant'), low = items.filter((i) => i.floor === f.index && i.solid); let best = null;
    for (let k = 0; k < D[f.index].length; k++) {
      if (D[f.index][k] > 34 || k % 3) continue; const p = nav.cellPoint(k), door = dist(p, st.opening.at), r = f.rooms.find((q) => inPolygon(p, q.clear)); if (!r || OUTDOOR.has(r.type) || door < 0.5) continue;
      const open = door < 1.5 ? own : []; if ([...open, ...leaves[f.index]].some(([a, b]) => segDistance(p, a, b).d < 0.45)) continue;
      for (let a = 0; a < 24; a++) {
        const yaw = (a / 24) * Math.PI * 2, d = [-Math.sin(yaw), -Math.cos(yaw)], v = [-0.72, -0.54, -0.36, -0.18, 0, 0.18, 0.36, 0.54, 0.72].map((z) => { const e = [-Math.sin(yaw + z), -Math.cos(yaw + z)]; let t = see(f, p, yaw + z, solid); for (const [q, w] of open) { const c = lineHit(p, e, q, sub(w, q)); if (c && segDistance(c, q, w).d < 0.01 && dot(sub(c, p), e) > 0) t = Math.min(t, dist(c, p)); } return t; });
        const ahead = low.filter((i) => { const e = sub(i.c, p), l = Math.hypot(...e); return l > 1.3 && l < 7 && dot(e, d) / l > 0.8 && see(f, p, Math.atan2(-e[0], -e[1]), []) > l - 0.5; }).length;
        const s = v.reduce((q, x) => q + Math.min(6, x), 0) / 9 + Math.min(6, v[4]) * 0.35 - v.reduce((q, x) => q + Math.max(0, 1.7 - x), 0) * 0.55 + Math.min(4, ahead) * 0.3 + dot(d, st.dir) * 0.35 - door * 0.2 - low.filter((i) => { const e = sub(i.c, p); return Math.hypot(...e) < 1 && dot(e, d) > 0; }).length * 0.4;
        if (!best || s > best.s) best = { s, p, yaw, clear: Math.min(...v.slice(2, 7)) };
      }
    }
    return best || { p: nav.cellPoint(cell), yaw: Math.atan2(-st.dir[0], -st.dir[1]) };
  };
  return { spots: out, first };
}

const SCALE_SAID = { 'printed-dimensions': 'Worked out from the dimensions printed on the plan', 'scale-bar': 'Worked out from the scale bar on the plan', 'given-by-user': 'Worked out from a length you gave', 'door-width': 'The plan prints no usable dimensions. Sizes are approximate: they come from an assumed door width', units: 'The plan was given in real sizes' };

export async function buildPage(plan, exact, pics, { quick = false, keep = null, plug = null } = {}) {
  // `keep` picks which furniture stays; `plug` adds a module and data to the page (used by other skills)
  // The page gets millimetres. Work with the same rounded home here, or its light map would be laid out differently there.
  const rnd = (v) => Math.round(v * 1000) / 1000, house = tidy(exact);
  const { items: all, dropped } = furnish(house), items = keep ? keep(all, house) : all, light = await bake(house, items, { quick }), notes = [];
  const day = tone(light.mean.day, 0.56, 0.7, 0.6), eve = tone(light.mean.evening, 0.42, 0.72, 0.7), { lay } = light;
  const map = (name) => { const p = new Picture(lay.w, lay.h), m = light.maps[name], f = name.endsWith('day') ? day : eve; for (let i = 0; i < lay.w * lay.h; i++) { const c = f(m[i * 3], m[i * 3 + 1], m[i * 3 + 2]); for (let k = 0; k < 3; k++) p.data[i * 3 + k] = Math.round(c[k] * 255); } return uri(encodePNG(p)); };
  const maps = Object.fromEntries(Object.keys(light.maps).map((k) => [k, map(k)]));
  const g = light.grid, w = 512, n = g.count * 6, h = Math.ceil(n / w) , P = new Picture(w, h * 2); P.data.fill(0);
  light.probes.forEach(({ a, ok }, e) => { const f = e ? eve : day; for (let i = 0; i < n; i++) if (ok[Math.floor(i / 6)]) { const c = f(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); for (let k = 0; k < 3; k++) P.data[(e * h * w + i) * 3 + k] = Math.max(1, Math.round(c[k] * 255)); } });
  // where each storey lies on the drawing, before the storeys are stacked
  const b = house.bounds, papers = [], extent = (f) => { const all = [...f.walls.flatMap((q) => [q.a, q.b]), ...f.rooms.flatMap((r) => r.polygon)]; return [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))]; }; let shift = 0; const one = house.floors.every((f) => f.image === house.floors[0].image);
  for (const f of house.floors) {
    const fb = extent(f);
    let away = f.index === 0 ? [0, 0] : one && Math.hypot(...f.paper) > 2 ? f.paper : [b[2] + 2.5 + shift - fb[0], 0]; if (f.index && !(one && Math.hypot(...f.paper) > 2)) shift += fb[2] - fb[0] + 2.5;
    // storeys drawn on one sheet share one piece of paper
    const together = one && house.floors.slice(1).every((g) => Math.hypot(...g.paper) > 2);
    if (together && f.index === 0) for (const g of house.floors.slice(1)) { const e = extent(g); fb[0] = Math.min(fb[0], e[0] + g.paper[0]); fb[1] = Math.min(fb[1], e[1] + g.paper[1]); fb[2] = Math.max(fb[2], e[2] + g.paper[0]); fb[3] = Math.max(fb[3], e[3] + g.paper[1]); }
    let sheet = null; if (pics[f.index] && plan.units === 'px' && !(together && f.index)) { const near = paper(pics[f.index], house, plan, f, fb); near.x += away[0]; near.z += away[1]; sheet = near; }
    papers.push({ away, ...(sheet || {}) });
  }
  const view = viewpoints(house, items), st = entrance(house), { p: p0, yaw: bestYaw } = view.first(st), made = invented(house, items);
  const sc = house.scale, approximate = sc.source === 'door-width', sunAz = Math.atan2(light.sun[0], light.sun[2]), wide = papers.reduce((m, p, i) => Math.max(m, b[2] + p.away[0]), b[2]) - b[0] > 1.7 * (b[3] - b[1]), orbit = (wide ? [-0.3, 0.3] : [-0.6, 0.6]).sort((x, y) => Math.cos(x - sunAz) - Math.cos(y - sunAz))[0];
  const data = { house: { ...house, scale: undefined }, items: JSON.parse(JSON.stringify(items, (k, v) => (typeof v === 'number' ? rnd(v) : v))), maps, grid: g, probes: { src: uri(encodePNG(P)) }, probeHeights: PROBE.ys, look: { top: TOP, outside: [0.4, 0.41, 0.43, 0.13, 0.13, 0.16], cut: [0.5, 0.48, 0.45, 0.34, 0.31, 0.29] }, sun: light.sun, papers, start: { p: p0, floor: st.floor, dir: [Math.sin(bestYaw) * -1, Math.cos(bestYaw) * -1] }, spots: view.spots, orbit, approximate, made: made.map((q) => `${q.room}: ${q.what.join(', ')}`), scaleText: `${SCALE_SAID[sc.source] || SCALE_SAID['printed-dimensions']}.${sc.refs.length > 1 && !approximate ? ` ${sc.refs.length} of them agree within ${(sc.spread * 100).toFixed(1)}%.` : ''}` };
  const gz = (t) => zlib.gzipSync(t, { level: 9 }).toString('base64'), read = (f) => fs.readFileSync(f, 'utf8');
  const code = [['three', 'vendor/three.min.js'], ['geometry.mjs'], ['models.mjs'], ['surfaces.mjs'], ['materials.js', 'viewer/materials.js'], ['mesh.js', 'viewer/mesh.js'], ['viewer.js', 'viewer/viewer.js']].map(([n, f]) => [n, gz(read(f ? path.join(assets, f) : path.join(here, n)))]);
  if (plug) { for (const [n, c] of plug.more || []) code.push([n, gz(c)]); code.push(['plug.js', gz(plug.code)]); data.plug = typeof plug.data === 'function' ? plug.data({ house, items }) : plug.data; }
  const files = JSON.stringify({ code, data: gz(JSON.stringify(data)) }), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const notice = 'Contains three.js, MIT License, Copyright 2010-2026 three.js authors, https://threejs.org';
  const html = read(path.join(assets, 'viewer/page.html')).replace('{{TITLE}}', () => esc(house.title)).replace('{{NOTICE}}', () => notice).replace('{{FILES}}', () => files);
  notes.push(`${items.filter((i) => i.solid && !i.fixed).length} pieces of furniture placed, for show only`);
  if (made.length) notes.push(`NOT ON THE PLAN, added by the tool: ${made.map((q) => `${q.room} (${q.what.join(', ')})`).join('; ')}. Set "add" on a room to change that.`);
  if (dropped.length) notes.push(`left out because the way would be blocked: ${dropped.map((i) => `${sayItem(i.type)} (${house.floors[i.floor].rooms.find((r) => r.id === i.room)?.name})`).join(', ')}`);
  notes.push(`one room: add ?room=ID to the address, for example ${'?room=' + house.floors[st.floor].rooms[0].id}. Also ?view=plan, ?view=doll, &evening, &bare`);
  return { html, notes, items };
}
