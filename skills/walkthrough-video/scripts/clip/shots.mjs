// Chooses the camera work for a clip. Everything here is plain numbers, so it can be tested without a browser.
// A shot is { seconds, at(t), captions, pins, beats }: at(t) says where the camera is and what the home is doing.
import { carryShot } from './carry.mjs';
import { walkShot } from './walk.mjs';
import { stylesShot } from './styles.mjs';

export const SHAPES = { tall: { width: 1080, height: 1920, tall: true, name: 'vertical' }, wide: { width: 1920, height: 1080, tall: false, name: 'wide' } };
export const SHOTS = { walk: 'the drawing appears, walls rise, and the camera walks through 2 to 4 rooms', carry: 'the item is carried in, up to the answer (pages from will-it-fit)', styles: 'the home changes its style, from above and inside one room (pages from furnish)', tour: 'the rooms you name with --rooms, in that order' };
export const kindOf = (home) => (home.plug?.frames ? 'carry' : home.plug?.styles ? 'styles' : 'home');
// The furniture that stands there: that of the first style, or of all styles at once, so that the camera keeps clear in each of them.
const worn = new WeakMap();
export function dressed(home, all) { const L = home.plug?.styles; if (!L) return home; const had = worn.get(home) || {}, key = all ? 'all' : 'first'; worn.set(home, had); if (had[key]) return had[key]; const use = all ? L : L.slice(0, 1), gone = new Set(all ? [] : [...use[0].gone, ...use[0].more.map((i) => i.id)]); return (had[key] = { ...home, items: [...home.items.filter((i) => !gone.has(i.id)), ...use.flatMap((s) => s.more)] }); }
export function makeShot(home, ask = {}) {
  const tall = (ask.shape || 'tall') === 'tall', shot = ask.shot || { carry: 'carry', styles: 'styles', home: 'walk' }[kindOf(home)];
  if (shot === 'carry') return carryShot(home, { ...ask, tall });
  if (shot === 'walk' || shot === 'tour') return walkShot(dressed(home, false), { ...ask, shot, tall });
  if (shot === 'styles') return stylesShot(dressed(home, true), { ...ask, tall });
  throw new Error(`There is no shot called "${shot}".`);
}
