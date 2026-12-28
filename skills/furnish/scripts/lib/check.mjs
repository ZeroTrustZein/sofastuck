// Every rule that decides whether plan.json is fit to build. Errors stop the build.
import { readScale, resolve, WALL_KINDS, OUTDOOR, parseLength, parseArea, dist, dot, sub, add, len, lerp, segDistance, inPolygon, polygonArea, Walker, Nav } from './geometry.mjs';
import { mapper, traceFloor, missingWalls } from './trace.mjs';
import { ROOM_TYPES, FIXED_TYPES, KEYS, ADD, BUILT_IN } from './types.mjs';

const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

const HINT = { floor: { stairs: 'a stair goes inside "fixed" as {"type": "stairs", "path": [...], "width": ...}', stair: 'a stair goes inside "fixed" as {"type": "stairs", "path": [...], "width": ...}', doors: 'doors, windows and passages all go in "openings"', windows: 'doors, windows and passages all go in "openings"', furniture: 'things drawn on the plan go in "fixed"' }, room: { furniture: 'use "add" to say what may be added to a room' } };
/** How many letters must change to turn a into b. */
function edits(a, b) { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row[b.length]; }
/** A key nobody reads is a mistake that would otherwise go unnoticed. "note" is free for remarks. */
function unknownKeys(plan) {
  const E = [], see = (o, kind, where) => { if (!o || typeof o !== 'object' || Array.isArray(o)) return; for (const k of Object.keys(o)) { if (k === 'note' || KEYS[kind].includes(k)) continue; const flat = (s) => s.toLowerCase().replace(/[^a-z]/g, ''), near = [...KEYS[kind]].sort((a, b) => edits(flat(k), flat(a)) - edits(flat(k), flat(b)))[0], hint = HINT[kind]?.[k]; E.push(`${where}: "${k}" is not a known key. ${hint ? hint[0].toUpperCase() + hint.slice(1) : `Did you mean "${near}"? Known here: ${KEYS[kind].join(', ')}`}`); } };
  see(plan, 'plan', 'plan'); see(plan.scale, 'scale', 'scale'); see(plan.heights, 'heights', 'heights'); for (const r of plan.scale?.references || []) see(r, 'reference', `scale reference ${r?.label || ''}`.trim());
  for (const [i, f] of (Array.isArray(plan.floors) ? plan.floors : []).entries()) {
    const at = `floor ${f?.id || i + 1}`; see(f, 'floor', at); for (const [list, kind] of [['walls', 'wall'], ['openings', 'opening'], ['rooms', 'room'], ['fixed', 'fixed']]) for (const x of Array.isArray(f?.[list]) ? f[list] : []) { see(x, kind, `${at}, ${kind} ${x?.id || x?.type || ''}`.trim()); if (kind === 'room') { see(x?.printed, 'printed', `${at}, room ${x?.id}, printed`); for (const q of Array.isArray(x?.printed?.parts) ? x.printed.parts : []) see(q, 'part', `${at}, room ${x?.id}, printed part ${q?.name || ''}`.trim()); } }
  }
  return E;
}

export function checkShape(plan) {
  const E = unknownKeys(plan);
  if (plan.version !== 1) E.push('version must be 1');
  if (!Array.isArray(plan.floors) || !plan.floors.length) return [...E, 'floors must list at least one floor'];
  const sc = readScale(plan); if (sc.error) E.push(sc.error);
  for (const [i, f] of plan.floors.entries()) {
    const tag = plan.floors.length > 1 ? `${f.id || 'floor ' + i}: ` : '', ids = new Set();
    const okPt = (p) => (typeof p === 'string' ? Array.isArray(f.points?.[p]) : Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
    const need = (what, p) => { if (!okPt(p)) E.push(`${tag}${what}: ${typeof p === 'string' ? `point "${p}" is not in points` : 'needs a point [x, y] or a point name'}`); };
    if (i && !f.align) E.push(`${tag}needs "align": a spot that lies directly above floor 1's "align" (a stair corner or outer corner)`);
    if (i && !plan.floors[0].align) E.push('the first floor needs "align" too when there are several floors');
    for (const k of ['walls', 'rooms']) if (!Array.isArray(f[k]) || !f[k].length) E.push(`${tag}${k} is empty`);
    for (const x of [...(f.walls || []), ...(f.openings || []), ...(f.rooms || [])]) { if (!x.id) E.push(`${tag}something has no id: ${JSON.stringify(x).slice(0, 80)}`); else if (ids.has(x.id)) E.push(`${tag}id "${x.id}" is used twice`); ids.add(x.id); }
    for (const w of f.walls || []) {
      need(`wall ${w.id} a`, w.a); need(`wall ${w.id} b`, w.b);
      if (!(w.thickness > 0)) E.push(`${tag}wall ${w.id}: thickness is missing`);
      if (w.kind && !WALL_KINDS.includes(w.kind)) E.push(`${tag}wall ${w.id}: kind must be one of ${WALL_KINDS.join(', ')}`);
    }
    for (const o of f.openings || []) {
      need(`opening ${o.id} at`, o.at);
      if (!['door', 'window', 'passage'].includes(o.type)) E.push(`${tag}opening ${o.id}: type must be door, window or passage`);
      if (!(o.width > 0)) E.push(`${tag}opening ${o.id}: width is missing`);
      if (!(f.walls || []).some((w) => w.id === o.wall)) E.push(`${tag}opening ${o.id}: there is no wall "${o.wall}"`);
      if (o.main_leaf !== undefined) {
        if (o.style !== 'double') E.push(`${tag}door ${o.id}: "main_leaf" belongs to a door with "style": "double"`);
        else if (!(o.main_leaf >= o.width / 2 && o.main_leaf < o.width)) E.push(`${tag}door ${o.id}: "main_leaf" is the width of the wider leaf, in the same units as "width": at least half of ${o.width} and less than all of it`);
        else if (!o.hinge) E.push(`${tag}door ${o.id}: with "main_leaf", say at which end that leaf hangs ("hinge": [x, y])`);
      }
      if (o.type === 'door' && (o.style || 'hinged') === 'hinged') {
        if (!o.hinge) E.push(`${tag}door ${o.id}: say where the hinge is ("hinge": [x, y], the end of the gap the leaf turns on)`); else need(`door ${o.id} hinge`, o.hinge);
        if (o.opens_into === undefined) E.push(`${tag}door ${o.id}: say which room the leaf swings into ("opens_into": room id or "outside")`);
        else if (o.opens_into !== 'outside' && !(f.rooms || []).some((r) => r.id === o.opens_into)) E.push(`${tag}door ${o.id}: opens_into "${o.opens_into}" is not a room`);
      }
    }
    for (const r of f.rooms || []) {
      if (!Array.isArray(r.polygon) || r.polygon.length < 3) E.push(`${tag}room ${r.id}: polygon needs at least 3 points`); else r.polygon.forEach((p) => need(`room ${r.id} polygon`, p));
      if (r.add && !ADD.includes(r.add)) E.push(`${tag}room ${r.id}: add must be one of ${ADD.join(', ')}`);
      if (r.type && !ROOM_TYPES.includes(r.type)) E.push(`${tag}room ${r.id}: type "${r.type}" is not known. Use one of ${ROOM_TYPES.join(', ')}`);
      for (const v of r.printed?.size || []) if (!parseLength(v)) E.push(`${tag}room ${r.id}: cannot read the printed size "${v}"`);
      for (const q of r.printed?.parts || []) { const at = `${tag}room ${r.id}, printed part ${q?.name || ''}`; if (!q?.name) E.push(`${at}: needs a "name"`); if (!Array.isArray(q?.box) || q.box.length !== 4 || !q.box.every(Number.isFinite)) E.push(`${at}: needs "box": [left, top, right, bottom], the piece of floor the printed size is about`); if (!Array.isArray(q?.size) || q.size.length !== 2 || !q.size.every((v) => parseLength(v))) E.push(`${at}: needs "size" as two lengths`); }
      if (r.printed?.area !== undefined && !parseArea(r.printed.area)) E.push(`${tag}room ${r.id}: cannot read the printed area "${r.printed.area}"`);
    }
    for (const x of f.fixed || []) {
      if (!FIXED_TYPES.includes(x.type)) E.push(`${tag}fixed "${x.type}" is not known. Use one of ${FIXED_TYPES.join(', ')}`);
      if (x.faces && !['up', 'down', 'left', 'right'].includes(x.faces)) E.push(`${tag}fixed ${x.type}: faces must be up, down, left or right (on the picture, before "angle" turns it)`);
      if (x.loose && BUILT_IN.includes(x.type)) E.push(`${tag}fixed ${x.type}: this is built in, so it cannot be "loose"`);
      if (x.turn && !['landing', 'winders'].includes(x.turn)) E.push(`${tag}stairs: turn must be landing or winders`);
      if (x.type === 'stairs') { if (!Array.isArray(x.path) || x.path.length < 2 || !(x.width > 0)) E.push(`${tag}stairs need "path" (from the bottom step to the top) and "width"`); else x.path.forEach((p) => need('stairs path', p)); if (x.to_floor && !plan.floors.some((g) => g.id === x.to_floor)) E.push(`${tag}stairs: to_floor "${x.to_floor}" is not a floor id`); }
      else if (!Array.isArray(x.box) || x.box.length !== 4) E.push(`${tag}fixed ${x.type}: needs "box": [left, top, right, bottom]`);
    }
  }
  if (!plan.floors.some((f) => (f.openings || []).some((o) => o.entrance))) E.push('mark the front door with "entrance": true (or the opening the visitor comes in by)');
  return E;
}

/** The two printed sizes of a room against the model, whichever way round they were written. */
function roomExtent(room) {
  const P = room.clear; let u = [1, 0], best = 0;
  for (let i = 0; i < P.length; i++) { const e = sub(P[(i + 1) % P.length], P[i]), l = len(e); if (l > best) { best = l; u = [e[0] / l, e[1] / l]; } }
  const v = [-u[1], u[0]], a = P.map((p) => dot(p, u)), b = P.map((p) => dot(p, v));
  return [Math.max(...a) - Math.min(...a), Math.max(...b) - Math.min(...b)];
}

export function checkPlan(plan, pictures = {}) {
  const errors = checkShape(plan), warnings = [], sizes = [], notes = [];
  if (errors.length) return { errors, warnings, sizes, notes };
  const house = resolve(plan), sc = house.scale;
  const many = house.floors.length > 1;
  // scale
  if (sc.refs.length) {
    const list = sc.refs.map((r) => `${r.label} is off by ${(r.off * 100).toFixed(1)}%`).join('; ');
    if (sc.spread > 0.05) errors.push(`scale: the references disagree. ${list}. One of them is read wrongly or its ends are in the wrong place.`);
    else if (sc.spread > 0.02 && sc.source !== 'door-width') warnings.push(`scale: references disagree by more than 2%. ${list}.`);
    if (sc.source !== 'door-width') {
      const dirs = plan.scale.references.map((r) => Math.abs(r.a[0] - r.b[0]) > Math.abs(r.a[1] - r.b[1]));
      if (new Set(dirs).size < 2) warnings.push('scale: all references run the same way. Add one across the other direction if the plan prints one, to catch a stretched picture.');
    } else if (!house.assumptions.length) errors.push('scale: it was guessed from door widths, so say so in "assumptions"');
    notes.push(`scale: 1 m = ${r1(1 / sc.value)} px, from ${sc.refs.length} reference${sc.refs.length > 1 ? 's' : ''} (${sc.source}), worst disagreement ${(sc.spread * 100).toFixed(1)}%`);
  }
  for (const f of house.floors) {
    const m = mapper(house, plan, f), at = (p) => { const q = m.toPx(p); return plan.units === 'px' ? `[${q.map((v) => Math.round(v))}]` : `[${q.map(r2)}]`; }, tag = many ? `${f.id}: ` : '';
    const e = (s) => errors.push(tag + s), w1 = (s) => warnings.push(tag + s);
    // walls
    for (const w of f.walls) {
      if (w.L < 0.03) { e(`wall ${w.id} has no length`); continue; }
      if (w.t < 0.03 || w.t > 0.9) w1(`wall ${w.id} is ${r2(w.t)} m thick`);
      for (const [p, end] of [[w.a, 'a'], [w.b, 'b']]) {
        let near = Infinity, who = null, touch = false;
        for (const o of f.walls) {
          if (o === w) continue;
          const q = segDistance(p, o.a, o.b), slack = o.t / 2 + Math.max(0.02, w.t * 0.25);
          if (q.d <= slack || dist(p, o.a) <= Math.max(o.t, w.t) * 0.55 + 0.01 || dist(p, o.b) <= Math.max(o.t, w.t) * 0.55 + 0.01) { touch = true; break; }
          if (q.d < near) { near = q.d; who = o; }
        }
        for (const x of f.fixed) if (x.c && dist(x.c, p) < Math.max(x.w, x.d) / 2 + w.t) touch = true;
        if (touch) continue;
        const src = plan.floors[f.index].walls.find((x) => x.id === w.id);
        if (near - who.t / 2 < 0.45) e(`gap: wall ${w.id} end ${end} at ${at(p)} stops ${r2(near - who.t / 2)} m short of wall ${who.id}. Move it onto that wall.`);
        else if (w.kind === 'outer' && !src.free_end) e(`gap: outer wall ${w.id} end ${end} at ${at(p)} joins nothing. If it really ends there, like the side wall of a porch, add "free_end": true.`);
        else if (!src.free_end) w1(`wall ${w.id} end ${end} at ${at(p)} stands free. If the picture shows that, add "free_end": true.`);
      }
    }
    // openings
    for (const w of f.walls) {
      let prev = null;
      for (const o of w.openings) {
        const name = `${o.type} ${o.id}`;
        if (o.off > w.t / 2 + 0.12) e(`${name} is not on its wall: it lies ${r2(o.off)} m away from wall ${w.id}`);
        if (o.t0 < -0.06 || o.t1 > w.L + 0.06) e(`${name} sticks out past the end of wall ${w.id} by ${r2(Math.max(-o.t0, o.t1 - w.L))} m`);
        if (prev && o.t0 < prev.t1 - 0.02) e(`${name} overlaps ${prev.type} ${prev.id} on wall ${w.id}`);
        prev = o;
        if (o.type === 'door') {
          const pair = o.style === 'double' || o.style === 'sliding' || o.style === 'folding';
          if (o.width < 0.5 || o.width > (pair ? 4.5 : 1.35)) w1(`${name} is ${r2(o.width)} m wide`);
          if (o.style === 'hinged' && !o.swing) e(`${name}: opens_into is not one of the rooms on its two sides (${o.sides.map((x) => x || 'outside').join(' and ')})`);
        }
        const kinds = o.sides.map((id) => f.rooms.find((r) => r.id === id)), out = kinds.some((r) => !r || OUTDOOR.has(r.type));
        if (o.type === 'window' && !out) w1(`window ${o.id} looks into another room (${o.sides.join(' and ')}). Is it a window?`);
        if (o.type === 'passage' && !kinds[0] && !kinds[1]) e(`${name} joins no rooms`);
        if (o.y1 <= o.y0 + 0.2) e(`${name}: its top is not above its bottom`);
      }
    }
    // fixed items that ended up nowhere, and stairs that lead nowhere
    for (const x of f.fixed) {
      if (x.c && x.type !== 'column' && !f.rooms.some((r) => inPolygon(x.c, r.polygon))) w1(`fixed ${x.id} at ${at(x.c)} lies in no room`);
      if (x.c && Math.min(x.w, x.d) < 0.06) w1(`fixed ${x.id} at ${at(x.c)} is only ${Math.round(Math.min(x.w, x.d) * 100)} cm wide`);
      if (x.path && x.toIndex < 0) { if (house.floors[f.index + 1]) e(`stairs ${x.id}: say which floor they lead to ("to_floor")`); else notes.push(`${tag}stairs ${x.id} lead to a floor that is not in the plan: drawn climbing out of view, ${x.treads.length} steps, not walkable`); }
    }
    // rooms closed: every edge runs along a wall or along another room (open plan)
    const mix = [];
    for (const r of f.rooms) {
      if (Math.abs(polygonArea(r.polygon)) < 0.3) { e(`room ${r.id} has almost no area`); continue; }
      const outdoor = OUTDOOR.has(r.type), P = r.polygon;
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length], n = Math.max(6, Math.ceil(dist(a, b) / 0.12)); let bad = 0, first = null, last = null;
        for (let k = 0; k <= n; k++) {
          const p = lerp(a, b, k / n);
          if (f.walls.some((w) => segDistance(p, w.a, w.b).d <= w.t / 2 + 0.08)) continue;
          if (f.rooms.some((q) => q !== r && q.polygon.some((c, j) => segDistance(p, c, q.polygon[(j + 1) % q.polygon.length]).d <= 0.08))) continue;
          bad++; first = first || p; last = p;
        }
        const L = (bad / (n + 1)) * dist(a, b);
        if (L > 0.25) { if (outdoor) mix.push(r.id); else e(`room ${r.id} is not closed: no wall and no neighbouring room along ${at(first)} to ${at(last)} (${r2(L)} m)`); }
      }
    }
    if (mix.length) w1(`${[...new Set(mix)].join(', ')}: an open edge without a railing. Fine at ground level, otherwise add a wall of kind "railing".`);
    // raster of the floor: overlaps, leaks and forgotten space
    const res = 0.05, b = house.bounds, mg = 0.6, nx = Math.ceil((b[2] - b[0] + 2 * mg) / res), nz = Math.ceil((b[3] - b[1] + 2 * mg) / res);
    const own = new Int16Array(nx * nz).fill(-1), over = {}, solid = new Uint8Array(nx * nz);
    const paint = (x0, x1, z0, z1, fn) => { for (let j = Math.max(0, Math.floor((z0 - b[1] + mg) / res)); j < Math.min(nz, (z1 - b[1] + mg) / res); j++) for (let i = Math.max(0, Math.floor((x0 - b[0] + mg) / res)); i < Math.min(nx, (x1 - b[0] + mg) / res); i++) fn(j * nx + i, [b[0] - mg + (i + 0.5) * res, b[1] - mg + (j + 0.5) * res]); };
    for (const w of f.walls) paint(Math.min(w.a[0], w.b[0]) - w.t, Math.max(w.a[0], w.b[0]) + w.t, Math.min(w.a[1], w.b[1]) - w.t, Math.max(w.a[1], w.b[1]) + w.t, (k, p) => { if (segDistance(p, w.a, w.b).d <= Math.max(w.t / 2, res * 0.75)) solid[k] = 1; });
    f.rooms.forEach((r, n) => { const X = r.polygon.map((p) => p[0]), Z = r.polygon.map((p) => p[1]); paint(Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z), (k, p) => { if (solid[k] || !inPolygon(p, r.polygon)) return; if (own[k] >= 0) { const id = f.rooms[own[k]].id + ' and ' + r.id; over[id] = (over[id] || 0) + res * res; } own[k] = n; }); });
    for (const [id, a] of Object.entries(over)) if (a > 0.12) e(`rooms ${id} overlap by ${r2(a)} m2`);
    const out = new Uint8Array(nx * nz), st = [0]; out[0] = 1;
    while (st.length) { const k = st.pop(), i = k % nx, j = (k - i) / nx; for (const [x, z] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { if (x < 0 || z < 0 || x >= nx || z >= nz) continue; const q = z * nx + x; if (!out[q] && !solid[q]) { out[q] = 1; st.push(q); } } }
    const leak = {}, lost = [];
    const seen = new Uint8Array(nx * nz);
    for (let k = 0; k < own.length; k++) {
      if (own[k] >= 0) { if (out[k]) leak[own[k]] = 1; continue; }
      if (out[k] || solid[k] || seen[k]) continue;
      const S = [k]; seen[k] = 1; let n = 0, sx = 0, sz = 0, touches = false;
      while (S.length) { const q = S.pop(), i = q % nx, j = (q - i) / nx; n++; sx += i; sz += j; for (const [x, z] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const c = z * nx + x; if (x < 0 || z < 0 || x >= nx || z >= nz || seen[c] || solid[c] || out[c]) continue; if (own[c] >= 0) { touches = true; continue; } seen[c] = 1; S.push(c); } }
      if (n * res * res > 0.35) lost.push(`${r1(n * res * res)} m2 around ${at([b[0] - mg + (sx / n + 0.5) * res, b[1] - mg + (sz / n + 0.5) * res])}`);
    }
    for (const n of Object.keys(leak)) { const r = f.rooms[n]; if (!OUTDOOR.has(r.type)) e(`room ${r.id} is open to the outside: somewhere its walls do not meet`); }
    if (lost.length) w1(`enclosed space that belongs to no room: ${lost.join('; ')}. Name it, or note it in "unsure".`);
    // printed sizes
    for (const r of f.rooms) {
      if (r.printed?.size?.length === 2) {
        const want = r.printed.size.map(parseLength), got = roomExtent(r), rev = Math.abs(got[0] - want[1]) + Math.abs(got[1] - want[0]) < Math.abs(got[0] - want[0]) + Math.abs(got[1] - want[1]);
        const g = rev ? [got[1], got[0]] : got;
        want.forEach((v, i) => sizes.push({ what: `${tag}${r.name} ${i ? 'side 2' : 'side 1'}`, printed: r.printed.size[i], metres: v, model: g[i], off: (g[i] - v) / v }));
      }
      // a printed size that is about one part of an open room, such as the dining end
      for (const q of r.printed?.parts || []) { const k = house.metresPerUnit, w = Math.abs(q.box[2] - q.box[0]) * k, d = Math.abs(q.box[3] - q.box[1]) * k, want = q.size.map(parseLength), g = Math.abs(w - want[1]) + Math.abs(d - want[0]) < Math.abs(w - want[0]) + Math.abs(d - want[1]) ? [d, w] : [w, d]; want.forEach((v, i) => sizes.push({ what: `${tag}${q.name} (part of ${r.name}) side ${i + 1}`, printed: q.size[i], metres: v, model: g[i], off: (g[i] - v) / v })); }
      if (r.printed?.area !== undefined) { const v = parseArea(r.printed.area); sizes.push({ what: `${tag}${r.name} area`, printed: String(r.printed.area), metres: v, model: r.area, off: (r.area - v) / v, area: true }); }
    }
    // the picture
    const pic = pictures[f.index];
    if (pic && plan.units === 'px') {
      const tr = traceFloor(pic, house, plan, f), kinds = {};
      for (const r of tr.walls) if (r.checked) { const k = (kinds[r.w.kind] = kinds[r.w.kind] || { n: 0, ok: 0, off: [] }); k.n++; if (r.ok) k.ok++; else k.off.push(r.w.id); }
      const far = tr.walls.filter((r) => r.ok && Math.abs(r.shift) * m.s > 0.06);
      for (const [k, v] of Object.entries(kinds)) notes.push(`${tag}${k} walls found in the picture: ${v.ok} of ${v.n}${v.off.length ? ` (not found: ${v.off.join(', ')})` : ''}`);
      for (const r of tr.walls) if (r.checked && !r.ok) w1(`wall ${r.w.id}: no wall line in the picture between ${at(r.w.a)} and ${at(r.w.b)}. Look there.`);
      if (far.length) w1(`${far.length} wall${far.length > 1 ? 's sit' : ' sits'} beside the line in the picture (${far.slice(0, 8).map((r) => `${r.w.id} ${r2(Math.abs(r.shift) * m.s)} m`).join(', ')}). Run "snap".`);
      const T = {};
      for (const o of tr.openings) { const k = (T[o.o.type] = T[o.o.type] || { n: 0, ok: 0 }); k.n++; if (o.covered > 0.5) w1(`${o.o.type} ${o.o.id}: the picture shows solid wall there`); else k.ok++; if (o.covered <= 0.5 && o.t0 !== null && o.t1 !== null) { const d = Math.max(Math.abs(o.t0 * m.s - o.o.t0), Math.abs(o.t1 * m.s - o.o.t1)); if (d > 0.12) w1(`${o.o.type} ${o.o.id}: the gap in the picture is ${r2((o.t1 - o.t0) * m.s)} m wide, the plan says ${r2(o.o.width)} m, edges ${r2(d)} m apart`); } }
      for (const [k, v] of Object.entries(T)) notes.push(`${tag}${k}s that sit on a gap in the picture: ${v.ok} of ${v.n}`);
      const miss = missingWalls(pic, f, tr);
      if (!tr.filled) notes.push(`${tag}walls are drawn hollow, so forgotten walls cannot be searched for. Compare the overlay by eye.`);
      for (const q of miss) w1(`the picture has something wall-coloured, ${r2(q.size)} m long, at [${q.box}] that the plan does not have`);
    }
  }
  for (const s of sizes) if (Math.abs(s.off) > 0.1) errors.push(`${s.what}: printed ${s.printed}, model ${r2(s.model)} ${s.area ? 'm2' : 'm'} (${(s.off * 100).toFixed(0)}%)`); else if (Math.abs(s.off) > 0.04) warnings.push(`${s.what}: printed ${s.printed}, model ${r2(s.model)} ${s.area ? 'm2' : 'm'} (${(s.off * 100).toFixed(1)}%)`);
  if (!errors.length) errors.push(...checkWalk(house).errors);
  return { errors, warnings, sizes, notes, house };
}

/** Can a visitor walk from the front door into every room? */
export function checkWalk(house, items = []) {
  const errors = [], walker = new Walker(house, items), nav = new Nav(house, walker);
  const start = entrance(house); if (!start) return { errors: ['no entrance'], nav };
  const cell = nav.near(start.p, start.floor, 0.9);
  if (cell < 0) return { errors: ['the entrance is blocked'], nav, start };
  const { D } = nav.flood(start.floor, cell), reach = {};
  for (const f of house.floors) for (const r of f.rooms) {
    let ok = false;
    for (let k = 0; k < D[f.index].length && !ok; k++) if (D[f.index][k] < Infinity && inPolygon(nav.cellPoint(k), r.polygon) && inPolygon(nav.cellPoint(k), r.clear)) ok = true;
    reach[f.index + '/' + r.id] = ok;
    if (!ok) errors.push(`room ${r.id}${house.floors.length > 1 ? ` (${f.id})` : ''} cannot be reached on foot from the entrance. Is a door or passage missing?`);
  }
  return { errors, nav, reach, start };
}
/** Where a visit starts: just inside the front door, looking in. */
export function entrance(house) {
  for (const f of house.floors) for (const w of f.walls) for (const o of w.openings) if (o.entrance) {
    const inside = (id) => { const r = f.rooms.find((x) => x.id === id); return r && !OUTDOOR.has(r.type); };
    const k = inside(o.sides[0]) ? 1 : -1;
    return { p: add(o.at, w.n, k * (w.t / 2 + 0.45)), floor: f.index, dir: [w.n[0] * k, w.n[1] * k], opening: o, wall: w, side: k };
  }
  return null;
}
