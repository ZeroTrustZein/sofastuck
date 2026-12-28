#!/usr/bin/env node
// Floor plan tools. Needs Node 18 or newer and nothing else.
import fs from 'node:fs';
import path from 'node:path';
import { readPicture, writePicture, importPicture } from './lib/image.mjs';
import { resolve } from './lib/geometry.mjs';
import { checkPlan, checkShape } from './lib/check.mjs';
import { overlay, look } from './lib/overlay.mjs';
import { measureLine, snapPlan } from './lib/trace.mjs';

const HELP = `node walkable.mjs <command> ...

  import  plan.pdf plan.png [--page 1]     turn a PDF, WebP, HEIC, TIFF or SVG into PNG
  look    plan.png out.png [--crop x0,y0,x1,y1]   enlarge a part, with pixel numbers on the edges
  measure plan.png x0,y0 x1,y1 [--min px]  list the light and dark runs along a line, to the pixel
  snap    plan.json                        move walls and openings onto the lines in the picture
  check   plan.json                        list everything that is wrong
  overlay plan.json out.png [--floor id] [--crop x0,y0,x1,y1]   draw the plan over the picture
  build   plan.json out.html [--quick]     make the page`;

const args = process.argv.slice(2), flags = {}, pos = [];
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) { const k = args[i].slice(2); flags[k] = ['quick', 'no-labels'].includes(k) ? true : args[++i]; } else pos.push(args[i]); }
const nums = (s, n) => { const v = String(s || '').split(',').map(Number); if (v.length !== n || !v.every(Number.isFinite)) throw new Error(`expected ${n} numbers with commas, got "${s}"`); return v; };
const readPlan = (file) => { let t; try { t = fs.readFileSync(file, 'utf8'); } catch { throw new Error(`cannot read ${file}`); } try { return JSON.parse(t); } catch (e) { throw new Error(`${file} is not valid JSON: ${e.message}`); } };
const pictures = (plan, file) => { const cache = {}; return (plan.floors || []).map((f) => { const p = f.image || plan.image; if (!p || plan.units !== 'px') return null; const q = path.resolve(path.dirname(file), p); return (cache[q] = cache[q] || readPicture(q)); }); };

// One line per point and per element keeps the file short and easy to edit.
export function formatPlan(plan) {
  return JSON.stringify(plan, (k, v) => v, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)(?:,\s+(-?[\d.]+),\s+(-?[\d.]+))?\s+\]/g, (m, a, b, c, d) => (c === undefined ? `[${a}, ${b}]` : `[${a}, ${b}, ${c}, ${d}]`))
    .replace(/\{\n\s+"(id|type|label|length)"[^{}]*\}/g, (m) => m.replace(/\n\s+/g, ' ').replace(/ \}$/, ' }')).replace(/"polygon": \[([^\]"]*(?:"[^"]*"[^\]"]*)*)\]/g, (m) => m.replace(/\s*\n\s*/g, ' '));
}

export function report(r) {
  const out = [...r.notes.map((n) => '  ' + n)];
  if (r.sizes.length) out.push('printed sizes against the model:', ...r.sizes.map((s) => `  ${s.what}: ${s.printed} = ${s.metres.toFixed(2)}, model ${s.model.toFixed(2)} (${s.off >= 0 ? '+' : ''}${(s.off * 100).toFixed(1)}%)`));
  if (r.house) out.push('rooms: ' + r.house.floors.flatMap((f) => f.rooms.map((q) => `${q.id} ${q.area.toFixed(1)}`)).join(', ') + ' (m2)');
  out.push(...r.errors.map((e) => 'ERROR ' + e), ...r.warnings.map((e) => 'look  ' + e), `${r.errors.length} errors, ${r.warnings.length} to look at`);
  return out.join('\n');
}

async function main() {
  const [cmd, a, b, c] = pos;
  if (cmd === 'import') {
    if (!a || !b) throw new Error('import needs a source and an output .png');
    const by = importPicture(a, b, +(flags.page || 1));
    if (!by) throw new Error('nothing on this computer could convert it. Open the plan, take a screenshot, save it as PNG and use that.');
    const p = readPicture(b); console.log(`${b} written with ${by}: ${p.w} x ${p.h} px`);
  } else if (cmd === 'look') {
    const p = readPicture(a), o = look(p, flags.crop && nums(flags.crop, 4)); writePicture(b, o); console.log(`picture is ${p.w} x ${p.h} px; ${b} shows ${flags.crop || 'all of it'}`);
  } else if (cmd === 'measure') {
    for (const r of measureLine(readPicture(a), nums(b, 2), nums(c, 2))) if (r.to - r.from >= +(flags.min || 0)) console.log(`${r.p.map((v) => v.toFixed(1))} -> ${r.q.map((v) => v.toFixed(1))}  ${(r.to - r.from).toFixed(1)} px  rgb ${r.colour.map(Math.round)}`);
  } else if (cmd === 'snap') {
    const plan = readPlan(a), bad = checkShape(plan); if (bad.length) { console.log(bad.map((e) => 'ERROR ' + e).join('\n')); process.exitCode = 1; return; }
    const pics = pictures(plan, a);
    for (const [i, f] of plan.floors.entries()) { if (!pics[i]) { console.log('no picture to snap to'); continue; } const r = snapPlan(pics[i], resolve(plan), plan, i); console.log(`${f.id || i}: ${r.found} of ${r.checked} walls found in the picture`); r.log.forEach((l) => console.log('  ' + l)); }
    fs.writeFileSync(a, formatPlan(plan) + '\n');
  } else if (cmd === 'check') {
    const plan = readPlan(a), r = checkPlan(plan, checkShape(plan).length ? {} : pictures(plan, a)); console.log(report(r)); if (r.errors.length) process.exitCode = 1;
  } else if (cmd === 'overlay') {
    const plan = readPlan(a), bad = checkShape(plan); if (bad.length) { console.log(bad.map((e) => 'ERROR ' + e).join('\n')); process.exitCode = 1; return; }
    const pics = pictures(plan, a), house = resolve(plan);
    for (const f of house.floors) {
      if (flags.floor && f.id !== flags.floor) continue; if (!pics[f.index]) { console.log(`${f.id}: no picture`); continue; }
      const out = house.floors.length > 1 && !flags.floor ? b.replace(/(\.png)?$/i, `-${f.id}.png`) : b, o = overlay(pics[f.index], house, plan, f.index, { crop: flags.crop && nums(flags.crop, 4), labels: !flags['no-labels'] });
      writePicture(out, o.pic); console.log(`${out}: outer walls red, inner orange, glass cyan, doors green with their swing, windows blue, passages purple, fixed items teal, a red ring round the entrance${o.missing.length ? `, ${o.missing.length} possible forgotten walls in pink boxes` : ''}`);
    }
  } else if (cmd === 'build') {
    const { buildPage } = await import('./lib/build.mjs'); const plan = readPlan(a), pics = checkShape(plan).length ? [] : pictures(plan, a), r = checkPlan(plan, pics);
    if (r.errors.length) { console.log(report(r)); console.log('not built: fix the errors first'); process.exitCode = 1; return; }
    const t = Date.now(), q = await buildPage(plan, r.house, pics, { quick: !!flags.quick }); fs.writeFileSync(b, q.html);
    console.log(`${b}: ${(q.html.length / 1024).toFixed(0)} KB, one file, works offline (${((Date.now() - t) / 1000).toFixed(0)} s)`); q.notes.forEach((n) => console.log('  ' + n));
  } else { console.log(HELP); if (cmd && cmd !== 'help') process.exitCode = 1; }
}
main().catch((e) => { console.error('ERROR ' + e.message); if (process.env.DEBUG) console.error(e.stack); process.exitCode = 1; });
