#!/usr/bin/env node
// Gives a home from a plan another style, and changes single rooms. The plan file is only read, never written.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPlan, checkShape } from './lib/check.mjs';
import { readPicture } from './lib/image.mjs';
import { furnish } from './lib/furnish.mjs';
import { tidy } from './lib/geometry.mjs';
import { applyEdits, addExtras, PIECES, sizeText } from './style/edit.mjs';
import { readStyles, builtIn, apart, ALIKE } from './style/styles.mjs';

const HELP = `Furnish: other styles for a home, and changes to single rooms.

  node furnish.mjs styles                     the styles that come with it
  node furnish.mjs pieces                     pieces that can be added, with their real sizes
  node furnish.mjs rooms plan.json            rooms of a plan and what stands in them
  node furnish.mjs check style.json           tries every change: done, or refused with the reason and what does fit
  node furnish.mjs build style.json page.html the same, and one page that switches between the styles

style.json is described in references/style-format.md`;
const here = path.dirname(fileURLToPath(import.meta.url));

function readPlan(file) {
  const plan = JSON.parse(fs.readFileSync(file, 'utf8')), shape = checkShape(plan), dir = path.dirname(file), pics = shape.length ? [] : plan.floors.map((f) => { const i = f.image || plan.image; return i ? readPicture(path.resolve(dir, i)) : null; }), r = checkPlan(plan, pics);
  if (r.errors.length) throw new Error(`the plan has errors, fix them first:\n${r.errors.join('\n')}`); return { plan, pics, exact: r.house, house: tidy(r.house) };
}
function list(house, items) {
  for (const f of house.floors) for (const r of f.rooms) { const L = items.filter((i) => i.floor === f.index && i.room === r.id && i.solid && !i.high); console.log(`${r.id}: ${r.name}, ${r.area.toFixed(1)} m2`); for (const i of L) console.log(`  ${i.piece || i.type}, ${sizeText([i.w, i.d])}${i.fixed ? `, drawn on the plan${i.loose ? ' as loose furniture' : ''}` : ''}  (${i.id})`); }
}
/** Styles, changes and what came of them, for one style.json. */
export function prepare(file) {
  const q = readStyles(file); if (q.bad.length) return q; const p = readPlan(q.planFile), rooms = p.house.floors.flatMap((f) => f.rooms.map((r) => r.id));
  q.edits.forEach((e, i) => { if (!rooms.includes(e.room)) q.bad.push(`edit ${i + 1}: there is no room "${e.room}". There is: ${rooms.join(', ')}`); }); if (q.bad.length) return q;
  const base = furnish(p.house).items, { items, log } = applyEdits(p.house, base, q.edits); return { ...q, ...p, base, items, log };
}
const told = (log) => log.map((l) => (l.done ? `DONE     ${l.words}` : `REFUSED  ${l.words}.${l.near.length ? ` Nearest that works: ${l.near.join(', or ')}.` : ' Nothing close to it fits either.'}`));
async function run(file, out) {
  const q = prepare(file); if (q.bad.length) { console.log(q.bad.map((b) => 'ERROR ' + b).join('\n')); process.exitCode = 1; return; }
  for (const l of told(q.log)) console.log(l); console.log(`Styles: ${q.styles.map((s) => s.name).join(', ')}`);
  q.styles.forEach((a, i) => q.styles.slice(i + 1).forEach((b) => { const d = apart(a, b); if (d < ALIKE) console.log(`WARNING  "${a.name}" and "${b.name}" look nearly the same (${d.toFixed(0)}, wanted ${ALIKE} or more). Change the floors, walls or sofa of one.`); }));
  if (!out) return; const { buildPage } = await import('./lib/build.mjs'), read = (f) => fs.readFileSync(path.join(here, f), 'utf8');
  const looks = (items) => q.styles.map((s) => { const all = addExtras(q.house, items, s.extras), ids = new Set(all.map((i) => i.id)), had = new Map(items.map((i) => [i.id, i])); return { ...s, extras: undefined, gone: items.filter((i) => !ids.has(i.id)).map((i) => i.id), more: JSON.parse(JSON.stringify(all.filter((i) => had.get(i.id) !== i), (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))) }; });
  const { html } = await buildPage(q.plan, q.exact, q.pics, { quick: process.argv.includes('--quick'), keep: () => q.items, plug: { more: [['looks.mjs', read('style/looks.mjs').replace('../lib/', './')], ['style.js', read('../assets/viewer/style.js')]], code: read('../assets/viewer/switch.js'), data: ({ items }) => ({ styles: looks(items), changes: q.log.map((l) => ({ done: l.done, words: l.words, near: l.near || [] })) }) } });
  fs.writeFileSync(out, html); console.log(`${out}: ${(html.length / 1024).toFixed(0)} KB, one file, works offline. Open it with ?style=ID to start in one style: ${q.styles.map((s) => s.id).join(', ')}`);
}
const [cmd, a, b] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) (async () => {
  if (cmd === 'styles') for (const s of builtIn()) console.log(`${s.id}: ${s.name}. ${s.line}`);
  else if (cmd === 'pieces') for (const [k, p] of Object.entries(PIECES)) console.log(`${k}: ${sizeText(p.size)}, ${Math.round(p.size[2] * 100)} cm high; smallest ${sizeText(p.least)}`);
  else if (cmd === 'rooms' && a) { const p = readPlan(path.resolve(a)); list(p.house, furnish(p.house).items); }
  else if (cmd === 'check' && a) await run(a); else if (cmd === 'build' && a && b) await run(a, b); else { console.log(HELP); if (cmd && cmd !== 'help') process.exitCode = 1; }
})().catch((e) => { console.error('ERROR ' + e.message); if (process.env.DEBUG) console.error(e.stack); process.exitCode = 1; });
