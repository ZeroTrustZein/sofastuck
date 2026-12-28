// Opens a page made by one of the other skills, and turns it into a page that draws a clip.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), viewer = path.resolve(here, '../../assets/viewer'), FILES = /(<script type="application\/json" id="files">)([\s\S]*?)(<\/script>)/;
const zip = (t) => zlib.gzipSync(t, { level: 9 }).toString('base64'), unzip = (t) => zlib.gunzipSync(Buffer.from(t, 'base64')).toString('utf8');
export const PARTS = ['mp4.mjs', 'motion.mjs', 'route.mjs', 'walk.mjs', 'carry.mjs', 'styles.mjs', 'shots.mjs'];

export function openPage(file) {
  if (!fs.existsSync(file)) throw new Error(`There is no file ${file}.`); const html = fs.readFileSync(file, 'utf8'), m = html.match(FILES);
  let files, data; try { files = JSON.parse(m[2]); data = JSON.parse(unzip(files.data)); } catch { throw new Error(`${file} is not a page from floorplan-to-3d, furnish or will-it-fit. Build one first; a picture or a plan.json is not enough.`); }
  if (data.clip) throw new Error(`${file} is already a clip page. Give the page it was made from.`); return { html, files, data, title: data.house.title };
}
/** The same page with the camera work in it. `ask` is what the person chose: shot, shape, rooms, title. */
export function clipPage({ html, files, data }, ask) {
  const flat = (t) => t.replace(/(from\s*['"])\.\.\/lib\//g, '$1./'), code = files.code.filter(([n]) => n !== 'plug.js'), old = files.code.find(([n]) => n === 'plug.js');
  code.push(['own.js', old ? old[1] : zip('export const none = true;')], ...PARTS.map((n) => [n, zip(flat(fs.readFileSync(path.join(here, n), 'utf8')))]), ['plug.js', zip(fs.readFileSync(path.join(viewer, 'director.js'), 'utf8'))]);
  const all = JSON.stringify({ code, data: zip(JSON.stringify({ ...data, clip: ask })) }); return html.replace(FILES, (_, a, b, c) => a + all + c);
}
