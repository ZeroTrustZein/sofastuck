// Reads and checks style files. A built-in style and a person's own style have the same format.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOM_TYPES } from '../lib/types.mjs';
import { parseLength } from '../lib/geometry.mjs';
import { MAKES } from './looks.mjs';
import { PIECES, pieceOf } from './edit.mjs';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../styles');
export const FLOORS = ['boards', 'herringbone', 'parquet', 'tatami', 'carpet', 'tiles', 'checks', 'pebbles'], WALLS = ['plain', 'planks', 'posts', 'frames', 'stripes', 'rings', 'leaves', 'tiles'], RUGS = ['diamonds', 'stripes', 'lines', 'rings', 'border', 'persian', 'plain'], ARTS = ['shapes', 'ink', 'rings', 'portraits', 'lines', 'sea', 'plain'];
const KEYS = { style: ['id', 'name', 'line', 'from', 'base', 'colours', 'textiles', 'floors', 'walls', 'rugs', 'art', 'light', 'makes', 'extras'], surface: ['pattern', 'colour', 'second', 'third', 'size', 'joint', 'low'], low: ['pattern', 'colour', 'second', 'size', 'joint', 'height'], light: ['day', 'strength'], extra: ['piece', 'rooms', 'most', 'where'] };
const TWO = ['checks', 'stripes', 'rings', 'leaves', 'posts'], HEX = /^#[0-9a-f]{6}$/i;
const EDIT = { file: ['plan', 'styles', 'edits', 'note'], add: ['room', 'do', 'piece', 'size', 'where', 'replaces', 'note'], remove: ['room', 'do', 'item', 'note'], swap: ['room', 'do', 'item', 'piece', 'size', 'where', 'note'], move: ['room', 'do', 'item', 'to', 'by', 'note'] }, WHERE = ['window', 'corner', 'middle', 'free'];

export const builtIn = () => fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
const ORDER = ['warm-modern', 'japanese-calm', 'nineteen-seventies', 'dark-and-moody', 'bright-scandinavian'];
/** An own style only names what differs from its base. New floors or walls with a "default" replace the base's, except in bathrooms and kitchens. */
function over(base, own) {
  const surf = (k) => (!own[k] ? base[k] : own[k].default ? { ...(base[k].bath ? { bath: base[k].bath } : {}), ...(k === 'floors' && base[k].kitchen ? { kitchen: base[k].kitchen } : {}), ...own[k] } : { ...base[k], ...own[k] });
  return { ...base, ...own, colours: { ...base.colours, ...own.colours }, light: { ...base.light, ...own.light }, makes: { ...base.makes, ...own.makes }, floors: surf('floors'), walls: surf('walls') };
}
/** Style as written -> [style with every length in metres, list of mistakes]. */
export function readStyle(raw, all = builtIn()) {
  const bad = [], at = raw?.id || raw?.name || 'style', no = (t) => bad.push(`${at}: ${t}`); if (!raw || typeof raw !== 'object') return [null, ['a style is either the id of a built-in style or a description in { }']];
  const known = (o, list, where) => { for (const k of Object.keys(o || {})) if (!list.includes(k)) no(`${where}: "${k}" is not a known key. Known: ${list.join(', ')}`); };
  if (raw.base && !all.some((s) => s.id === raw.base)) { no(`base "${raw.base}" is not a built-in style. There is: ${all.map((s) => s.id).join(', ')}`); return [null, bad]; }
  known(raw, KEYS.style, 'style'); const base = all.find((s) => s.id === (raw.base || 'warm-modern')), built = all.some((s) => s.id === raw.id && s.name === raw.name) && !raw.base; known(raw.colours, [...Object.keys(all[0].colours), 'stairs', 'rail', 'tub'], 'colours'); known(raw.light, KEYS.light, 'light');
  if (!/^[a-z0-9-]{2,40}$/.test(raw.id || '')) no('id must be small letters, digits and "-"'); if (!raw.name) no('name is missing: plain words, shown on the button'); else if (raw.name.length > 28) no('name is too long for a button, use at most 28 letters'); if (!built && !raw.from) no('"from" is missing: the sentence or the photo the style was made from');
  const st = structuredClone(over(base, raw)), colour = (v, where) => { if (!HEX.test(v || '')) no(`${where}: "${v}" is not a colour like "#8c9486"`); }, len = (o, k, lo, hi, where) => { if (o[k] === undefined) return; const v = typeof o[k] === 'string' ? parseLength(o[k]) : NaN; if (!(v >= lo && v <= hi)) no(`${where}.${k}: "${o[k]}" must be a length with its unit, from ${lo * 100} to ${hi * 100} cm`); o[k] = v; };
  for (const [k, v] of Object.entries(st.colours)) k === 'books' ? (Array.isArray(v) && v.length === 5 ? v.forEach((c) => colour(c, 'colours.books')) : no('colours.books needs five colours')) : k !== 'tub' && colour(v, `colours.${k}`);
  if (!Array.isArray(st.textiles) || !st.textiles.length) no('textiles needs at least one set of main, accent and second'); else st.textiles.forEach((t, i) => { known(t, ['main', 'accent', 'second'], `textiles ${i + 1}`); for (const k of ['main', 'accent', 'second']) colour(t[k], `textiles ${i + 1}.${k}`); });
  const surface = (s, list, where, keys) => { known(s, keys, where); if (s.pattern && !list.includes(s.pattern)) no(`${where}: there is no pattern "${s.pattern}". There is: ${list.join(', ')}`); colour(s.colour, `${where}.colour`); if (TWO.includes(s.pattern)) colour(s.second, `${where}.second`); for (const k of ['third', 'joint']) if (s[k]) colour(s[k], `${where}.${k}`); len(s, 'size', 0.05, 1.2, where); };
  for (const [set, list] of [['floors', FLOORS], ['walls', WALLS]]) { if (!st[set]?.default) no(`${set} needs a "default"`); for (const [t, s] of Object.entries(st[set] || {})) { const where = `${set}.${t}`; if (t !== 'default' && !ROOM_TYPES.includes(t)) no(`${where}: "${t}" is not a room type. Types: ${ROOM_TYPES.join(', ')}`); surface(s, list, where, set === 'walls' ? KEYS.surface : KEYS.surface.filter((k) => k !== 'low')); if (set === 'floors' && !s.pattern) no(`${where} needs a pattern: ${list.join(', ')}`); if (s.low) { surface(s.low, list, `${where}.low`, KEYS.low); if (!s.low.height) no(`${where}.low needs a height, like "95 cm"`); len(s.low, 'height', 0.3, 2.2, `${where}.low`); } } }
  if (!Array.isArray(st.rugs) || !st.rugs.length) no('rugs needs at least one rug'); else st.rugs.forEach((r) => { if (!RUGS.includes(r.pattern)) no(`rugs: there is no pattern "${r.pattern}". There is: ${RUGS.join(', ')}`); if (r.colours?.length !== 3) no('each rug needs three colours'); else r.colours.forEach((c) => colour(c, 'rugs')); });
  if (!ARTS.includes(st.art?.pattern)) no(`art: there is no pattern "${st.art?.pattern}". There is: ${ARTS.join(', ')}`); if (st.art?.colours?.length !== 4) no('art needs four colours'); else st.art.colours.forEach((c) => colour(c, 'art'));
  colour(st.light.day, 'light.day'); if (!(st.light.strength >= 0.65 && st.light.strength <= 1.25)) no('light.strength must be from 0.65 (dim) to 1.25 (very bright)');
  for (const [k, v] of Object.entries(st.makes)) if (!MAKES[k]) no(`makes: "${k}" has no other makes. These have: ${Object.keys(MAKES).join(', ')}`); else if (v !== 'usual' && !MAKES[k].includes(v)) no(`makes.${k}: there is no "${v}". There is: usual, ${MAKES[k].join(', ')}`);
  for (const x of st.extras || []) { known(x, KEYS.extra, 'extras'); if (!pieceOf(x.piece)) no(`extras: I do not know a "${x.piece}". Known: ${Object.keys(PIECES).join(', ')}`); if (!Array.isArray(x.rooms) || x.rooms.some((r) => !ROOM_TYPES.includes(r))) no(`extras ${x.piece}: rooms must be a list of room types`); }
  return [st, bad];
}
/** style.json -> { plan, styles, edits } and the mistakes in it. The rooms are checked against the plan later. */
export function readStyles(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')), all = builtIn(), bad = []; for (const k of Object.keys(raw)) if (!EDIT.file.includes(k)) bad.push(`"${k}" is not a known key. Known: ${EDIT.file.join(', ')}`);
  if (!raw.plan) bad.push('plan is missing: the path of a plan.json'); const list = raw.styles ?? ['warm-modern']; if (!Array.isArray(list) || !list.length) return { bad: [...bad, 'styles must be a list with at least one style'] }; if (list.length > 8) bad.push('at most 8 styles in one page, or it gets too heavy to open');
  const styles = list.map((s) => { if (typeof s === 'string') { const f = all.find((q) => q.id === s || q.name.toLowerCase() === s.toLowerCase()); if (!f) { bad.push(`there is no style "${s}". There is: ${all.map((q) => q.id).join(', ')}. Or describe your own, see references/style-format.md`); return null; } s = f; } const [st, b] = readStyle(s, all); bad.push(...b); return st; });
  const ids = styles.map((s) => s?.id); ids.forEach((id, i) => { if (id && ids.indexOf(id) !== i) bad.push(`two styles have the id "${id}"`); });
  const edits = raw.edits || []; edits.forEach((e, i) => { const w = `edit ${i + 1}`; if (!['add', 'remove', 'swap', 'move'].includes(e.do)) { bad.push(`${w}: "do" must be add, remove, swap or move`); return; } for (const k of Object.keys(e)) if (!EDIT[e.do].includes(k)) bad.push(`${w}: "${k}" does not belong to "${e.do}". Known: ${EDIT[e.do].join(', ')}`);
    if (!e.room) bad.push(`${w}: room is missing`); if (e.do !== 'add' && !e.item) bad.push(`${w}: item is missing: which piece, for example "wardrobe"`); if (['add', 'swap'].includes(e.do) && !pieceOf(e.piece || '')) bad.push(`${w}: I do not know a "${e.piece}". Known: ${Object.keys(PIECES).join(', ')}`);
    for (const k of ['where', 'to']) if (e[k] && !WHERE.includes(e[k])) bad.push(`${w}: ${k} must be one of ${WHERE.join(', ')}`); if (e.do === 'move' && !e.to && !e.by) bad.push(`${w}: say where to: "to": "window", or "by": { "left": "40 cm" }`);
    if (e.replaces !== undefined && ![e.replaces].flat().every((x) => typeof x === 'string' && x)) bad.push(`${w}: replaces is a kind of furniture like "sofa", an id, a list of them, or "all furniture"`);
    if (e.by) for (const [k, v] of Object.entries(e.by)) { if (!['left', 'right', 'up', 'down'].includes(k)) bad.push(`${w}: by takes left, right, up and down, as seen on the drawing`); const m = typeof v === 'string' ? parseLength(v) : NaN; if (!(m > 0 && m < 10)) bad.push(`${w}: "${v}" is not a length with a unit`); else e.by[k] = m; }
    if (e.size) { const S = ['width', 'depth', 'height'], out = []; for (const [k, v] of Object.entries(e.size)) { const m = typeof v === 'string' ? parseLength(v) : NaN; if (!S.includes(k) || !(m >= 0.1 && m < 5)) bad.push(`${w}: size.${k}: "${v}" is not a length with a unit (keys: width, depth, height)`); else out[S.indexOf(k)] = m; } e.size = out; } });
  return { raw, bad, styles, edits, planFile: raw.plan && path.resolve(path.dirname(path.resolve(file)), raw.plan) };
}
/** How far apart two styles look, in steps the eye notices (CIE Lab), over the big surfaces of the dollhouse view. */
export function apart(a, b) {
  const lab = (h) => { const c = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; }), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), x = f((0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.9505), y = f(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]), z = f((0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  const pick = (s, set, t) => s[set][t] || s[set].default, parts = [[3, (s) => pick(s, 'floors', 'living').colour], [2, (s) => pick(s, 'floors', 'bedroom').colour], [2.5, (s) => pick(s, 'walls', 'living').colour], [2, (s) => pick(s, 'walls', 'bedroom').colour], [1, (s) => s.colours.wall_tops], [1.5, (s) => (s.makes.sofa === 'buttoned' ? s.colours.leather : s.textiles[0].main)], [1.5, (s) => s.colours.duvet], [1, (s) => s.textiles[0].accent], [1, (s) => s.colours.kitchen], [1, (s) => s.colours.wood]];
  let sum = 0, all = 0; for (const [w, f] of parts) { const p = lab(f(a)), q = lab(f(b)); sum += w * Math.min(60, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); all += w; } return sum / all;
}
export const ALIKE = 14;
