// A skill folder must work when it is copied alone, so the other skills carry their own copy of the shared files.
// Edit them in floorplan-to-3d, then run: node tools/sync-shared.mjs   (tests/fit.test.mjs fails while they differ)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), from = path.join(root, 'skills/floorplan-to-3d');
const PAGE = ['LICENSE', 'scripts/lib', 'assets/vendor', 'assets/viewer/materials.js', 'assets/viewer/mesh.js', 'assets/viewer/page.html', 'assets/viewer/viewer.js'];
// walkthrough-video works on finished pages, so it only needs the geometry
export const SHARED = { 'will-it-fit': PAGE, furnish: PAGE, 'walkthrough-video': ['LICENSE', 'scripts/lib/geometry.mjs'] }, COPIES = Object.keys(SHARED);
const files = (p, base) => (fs.statSync(path.join(base, p)).isDirectory() ? fs.readdirSync(path.join(base, p)).flatMap((q) => files(`${p}/${q}`, base)) : [p]);
export function differences(skill) {
  const to = path.join(root, 'skills', skill), shared = SHARED[skill], want = shared.flatMap((p) => files(p, from)), have = shared.flatMap((p) => (fs.existsSync(path.join(to, p)) ? files(p, to) : []));
  return [...want.filter((p) => !have.includes(p) || !fs.readFileSync(path.join(from, p)).equals(fs.readFileSync(path.join(to, p)))), ...have.filter((p) => !want.includes(p))];
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) for (const skill of COPIES) {
  const d = differences(skill); for (const p of d) { const a = path.join(from, p), b = path.join(root, 'skills', skill, p); if (fs.existsSync(a)) { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); console.log(`${skill}: copied ${p}`); } else { fs.unlinkSync(b); console.log(`${skill}: removed ${p}`); } }
  if (!d.length) console.log(`${skill}: already the same`);
}
