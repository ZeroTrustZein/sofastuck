#!/usr/bin/env node
// Will it fit? Reads a plan and an item, answers twice, and builds a page that shows it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPlan, checkShape } from './lib/check.mjs';
import { readPicture } from './lib/image.mjs';
import { furnish } from './lib/furnish.mjs';
import { tidy, parseLength } from './lib/geometry.mjs';
import { takeOut } from './lib/stand.mjs';
import { judge, openings, doorName } from './fit/judge.mjs';
import { film, words, keepClear, size, MOVES } from './fit/film.mjs';

const HELP = `Will it fit: does an item stand in a room, and can it be carried there?

  node fit.mjs rooms plan.json            rooms, doors and stairs of a plan, with their ids and how sure the sizes are
  node fit.mjs answer ask.json            both answers, in words
  node fit.mjs build ask.json page.html   the same, and a page that shows the item being carried in

ask.json is described in references/ask-format.md`;
const KEYS = { ask: ['plan', 'room', 'from', 'item', 'replaces', 'measured', 'note'], item: ['name', 'kind', 'width', 'depth', 'height', 'source', 'upright', 'free', 'variants', 'note'], variant: ['name', 'width', 'depth', 'height'], measured: ['doors', 'ceilings', 'stairs'] };
const KINDS = { sofa: 'sofa', armchair: 'armchair', bed: 'bed', mattress: 'plain', wardrobe: 'wardrobe', bookcase: 'shelf', desk: 'desk', table: 'desk', chest: 'block', sideboard: 'sideboard', fridge: 'fridge', washer: 'washer', piano: 'block', box: 'plain' };

export function readAsk(file) {
  const ask = JSON.parse(fs.readFileSync(file, 'utf8')), bad = [], known = (o, list, where) => { for (const k of Object.keys(o || {})) if (!list.includes(k)) bad.push(`${where}: "${k}" is not a known key. Known: ${list.join(', ')}`); };
  known(ask, KEYS.ask, 'ask'); const it = ask.item || {}; known(it, KEYS.item, 'item'); known(ask.measured, KEYS.measured, 'measured');
  const len = (o, k, where) => { if (o[k] === undefined) return; const v = typeof o[k] === 'number' ? NaN : parseLength(o[k]); if (!(v > 0.02 && v < 6)) bad.push(`${where}.${k}: "${o[k]}" is not a length. Write it with its unit, like "240 cm" or "94 in"`); else o[k] = v; };
  for (const k of ['width', 'depth', 'height']) { if (it[k] === undefined) bad.push(`item.${k} is missing. Ask the person or read it from the page they gave you, never guess it`); len(it, k, 'item'); }
  if (!it.source) bad.push('item.source is missing: say where the sizes come from, for example "typed by the person" or the address of the shop page');
  if (!KINDS[it.kind]) bad.push(`item.kind must be one of: ${Object.keys(KINDS).join(', ')}`); it.model = KINDS[it.kind]; it.name = it.name || it.kind;
  for (const v of it.variants || []) { known(v, KEYS.variant, 'variant'); if (!v.name) bad.push('each variant needs a name, like "legs off"'); for (const k of ['width', 'depth', 'height']) len(v, k, `variant ${v.name}`); }
  const M = { doors: {}, ceilings: {}, stairs: {}, ...ask.measured }; for (const g of ['doors', 'stairs']) for (const [id, o] of Object.entries(M[g])) for (const k of Object.keys(o)) { if (!['width', 'height', ...(g === 'doors' ? ['one_leaf'] : [])].includes(k)) bad.push(`measured.${g}.${id}: only width and height${g === 'doors' ? ', and one_leaf for a double door' : ''}`); else len(o, k, `measured.${g}.${id}`); } for (const id of Object.keys(M.ceilings)) len(M.ceilings, id, 'measured.ceilings'); ask.measured = M;
  if (!ask.plan) bad.push('plan is missing: the path of a plan.json'); else ask.planFile = path.resolve(path.dirname(path.resolve(file)), ask.plan);
  return { ask, bad };
}
function readPlan(file) {
  const plan = JSON.parse(fs.readFileSync(file, 'utf8')), shape = checkShape(plan), dir = path.dirname(file), pics = shape.length ? [] : plan.floors.map((f) => { const i = f.image || plan.image; return i ? readPicture(path.resolve(dir, i)) : null; }), r = checkPlan(plan, pics);
  return { plan, pics, r };
}
function rooms(file) {
  const { r } = readPlan(path.resolve(file)); if (r.errors.length) throw new Error(`the plan has errors, fix them first:\n${r.errors.join('\n')}`); const h = tidy(r.house), s = h.scale;
  console.log(s.source === 'door-width' ? 'Scale taken from doors only: every size can be off by about 5%.' : s.source === 'units' ? 'The plan is in real units.' : `Scale from printed sizes, which agree within ${(s.spread * 100).toFixed(1)}%.`);
  for (const f of h.floors) { console.log(`${f.id}, ceiling ${f.ceiling} m`); for (const q of f.rooms) console.log(`  room ${q.id}: ${q.name}, ${q.area.toFixed(1)} m2`); for (const { o } of openings(h).filter((q) => q.f === f)) console.log(`  ${o.type} ${o.id}: ${doorName(h, o.id, f.index)}, ${(o.width * 100).toFixed(0)} cm in the wall`); for (const x of f.fixed) if (x.type === 'stairs') console.log(`  stairs ${x.id}: ${(x.width * 100).toFixed(0)} cm wide`); }
}
async function answer(file, out) {
  const { ask, bad } = readAsk(file); if (bad.length) { console.log(bad.map((b) => 'ERROR ' + b).join('\n')); process.exitCode = 1; return; }
  const { plan, pics, r } = readPlan(ask.planFile); if (r.errors.length) throw new Error(`the plan has errors, fix them first:\n${r.errors.join('\n')}`);
  const house = tidy(r.house), all = house.floors.flatMap((f) => f.rooms), doors = openings(house).map((q) => q.o.id); if (!all.some((q) => q.id === ask.room)) throw new Error(`room must be one of: ${all.map((q) => q.id).join(', ')}`);
  if (ask.from && !doors.includes(ask.from)) throw new Error(`from must be one of: ${doors.join(', ')}`);
  for (const [g, ids] of [['doors', doors], ['ceilings', house.floors.map((f) => f.id)], ['stairs', house.floors.flatMap((f) => f.fixed.filter((x) => x.type === 'stairs').map((x) => x.id))]]) for (const id of Object.keys(ask.measured[g])) if (!ids.includes(id)) throw new Error(`measured.${g}: "${id}" is not in the plan. There is: ${ids.join(', ')}`);
  { const all2 = furnish(house).items, r2 = all.find((q) => q.id === ask.room), t2 = takeOut(all2, r2, ask.replaces); if (t2.missing.length) throw new Error(`replaces: there is no ${t2.missing.join(', ')} in ${r2.name}. There is: ${t2.there.join(', ') || 'no furniture that can go'}`); }
  const t = Date.now(), j = judge(house, furnish(house).items, ask), W = words(j, ask);
  console.log(`${W.title} (sizes: ${ask.item.source})`);
  console.log(`\nDOES IT STAND IN ${j.room.name.toUpperCase()}? ${W.stand.word.toUpperCase()}\n  ${W.stand.lines.join('\n  ')}`);
  j.stand.places.forEach((p, i) => console.log(`  place ${i + 1}: ${p.wall ? 'at the wall' : 'free'}, ${(p.ahead * 100).toFixed(0)} cm free in front, ${(p.left * 100).toFixed(0)} cm left, ${(p.right * 100).toFixed(0)} cm right`));
  console.log(`\nCAN IT BE CARRIED THERE? ${W.carry.word.toUpperCase()}\n  ${W.carry.lines.join('\n  ')}`); if (j.door && j.door !== j.first) console.log(`  Not through the front door. This is the way through ${doorName(house, j.door.o.id)}.`);
  if (j.report?.passes.length) console.log('  On the best way found:');
  for (const p of j.report?.passes || []) console.log(`    ${p.name}: ${Math.abs((p.up ? 1 : 2) * p.c * 100).toFixed(1)} cm${p.up ? ' of height' : ''} ${p.c < 0 ? 'missing' : 'to spare'}, ${{ yes: 'passes', no: 'does not pass', close: 'too close to call' }[p.state]}`);
  if (W.tape) console.log(`  MEASURE: ${W.tape}`); console.log(`\nMoves checked: ${MOVES.covered.join('; ')}.\nNot checked: ${MOVES.not.join('; ')}.\n${MOVES.taken}\n(${((Date.now() - t) / 1000).toFixed(0)} s)`);
  if (!out) return;
  const { buildPage } = await import('./lib/build.mjs'), here = path.dirname(fileURLToPath(import.meta.url));
  const q = await buildPage(plan, r.house, pics, { quick: process.argv.includes('--quick'), keep: keepClear(j), plug: { code: fs.readFileSync(path.join(here, '../assets/viewer/carry.js'), 'utf8'), data: film(j, ask) } });
  fs.writeFileSync(out, q.html); console.log(`${out}: ${(q.html.length / 1024).toFixed(0)} KB, one file, works offline`);
}
const [cmd, a, b] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) (async () => { if (cmd === 'rooms' && a) rooms(a); else if (cmd === 'answer' && a) await answer(a); else if (cmd === 'build' && a && b) await answer(a, b); else { console.log(HELP); if (cmd && cmd !== 'help') process.exitCode = 1; } })().catch((e) => { console.error('ERROR ' + e.message); if (process.env.DEBUG) console.error(e.stack); process.exitCode = 1; });
