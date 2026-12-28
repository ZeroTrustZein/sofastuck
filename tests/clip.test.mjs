// The camera work of walkthrough-video: is the way free, the timing right, and the subject in the picture?
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './helpers.mjs';
import { dist } from '../skills/walkthrough-video/scripts/lib/geometry.mjs';
import { openPage } from '../skills/walkthrough-video/scripts/clip/page.mjs';
import { makeShot, dressed } from '../skills/walkthrough-video/scripts/clip/shots.mjs';
import { surroundings, air, chooseRooms } from '../skills/walkthrough-video/scripts/clip/route.mjs';
import { project } from '../skills/walkthrough-video/scripts/clip/motion.mjs';
import { clock, corners } from '../skills/walkthrough-video/scripts/clip/carry.mjs';

const homes = new Map(), page = (name) => { if (!homes.has(name)) homes.set(name, openPage(path.join(root, 'examples', name)).data); return homes.get(name); }, made = new Map();
const shot = (name, shape, ask = {}) => { const k = JSON.stringify([name, shape, ask]); if (!made.has(k)) made.set(k, makeShot(page(name), { ...ask, shape })); return made.get(k); };
const HOUSE = 'blueprint-house/home.html', FLAT = 'modern-flat/home.html', CABIN = 'round-cabin/home.html', STUCK = 'will-it-fit/door-too-narrow.html', SOFA = 'will-it-fit/sofa.html', STAIRS = 'will-it-fit/up-the-stairs.html', STYLES = 'furnish/styles.html', TOUR = { shot: 'tour', rooms: ['living', 'kitchen', 'bednw', 'bath'] };
const WALKS = [[HOUSE], [FLAT], [CABIN], [HOUSE, TOUR], [STYLES]], ALL = [...WALKS, [STUCK], [SOFA], [STAIRS]], ASPECT = { tall: 9 / 16, wide: 16 / 9 }, each = (list, f) => { for (const [name, ask] of list) for (const shape of ['tall', 'wide']) f(shot(name, shape, ask), `${name} ${ask?.shot || ''} ${shape}`, shape, name); };

test('the camera keeps clear of walls, furniture and open doors, on the way down too', () => {
  each(WALKS, (s, name) => {
    const { house } = s.place, top = (f) => f.y + Math.max(...f.walls.map((w) => w.h));
    for (let t = 0; t < s.seconds; t += 1 / 30) {
      const { cam, inside } = s.at(t), leg = [...s.legs].reverse().find((l) => t >= l.from) || s.legs[0], f = house.floors[leg.floor], p = [cam.p[0], cam.p[2]]; if (cam.p[1] > top(f) + 0.1) continue;
      assert.ok(air(s.place, p, cam.p[1]) > 0.17, `${name}: ${air(s.place, p, cam.p[1]).toFixed(2)} m of air at ${t.toFixed(2)} s`);
      if (inside >= 1 && t >= (s.land ?? 0)) { const q = s.place.walker.free(p, f.y, 0.17); assert.ok(q && dist(q, p) < 0.01, `${name}: somebody walking there would bump into something at ${t.toFixed(2)} s`); assert.ok(Math.abs(cam.p[1] - f.y - 1.6) < 0.2, `${name}: not at eye height`); }
    }
  });
});
test('in the style clip the camera keeps clear of the furniture of every style', () => {
  const home = page(STYLES), worn = home.plug.styles.map((st) => surroundings(dressed({ ...home, plug: { styles: [st] } }, false)));
  for (const shape of ['tall', 'wide']) {
    const s = shot(STYLES, shape); home.plug.styles.forEach((st, k) => { for (let t = s.land; t < s.seconds; t += 0.1) { const c = s.at(t).cam; assert.ok(air(worn[k], [c.p[0], c.p[2]], 0.7) > 0.17, `${st.name} ${shape}: too close at ${t.toFixed(1)} s`); } });
    // this way may be clear by luck, so also: was it planned with all of that furniture in the room?
    const known = s.place.items.length, all = home.items.length + home.plug.styles.reduce((n, st) => n + st.more.length, 0); assert.equal(known, all, `${shape}: planned with ${known} of ${all} pieces`);
  }
});
test('the camera moves smoothly: no jumps, no shaking, no wild turns', () => {
  each(ALL, (s, name) => {
    const cuts = (s.legs || []).slice(1).map((l) => l.from), h = 1 / 60; let a = s.at(0).cam, b = s.at(h).cam, turned = -9, was = 0;
    for (let t = 2 * h; t < s.seconds; t += h) {
      const c = s.at(t).cam; if (cuts.some((x) => t > x - 3 * h && t < x + 3 * h)) { a = b; b = c; was = 0; continue; }
      const jerk = Math.hypot(...c.p.map((v, i) => v - 2 * b.p[i] + a.p[i])) / h, spin = (c.yaw - b.yaw) / h, pace = Math.hypot(...c.p.map((v, i) => v - b.p[i])) / h; assert.ok(jerk < 0.6 + 0.12 * pace + 0.04 * Math.max(0, c.p[1] - 5), `${name}: the speed jumps by ${jerk.toFixed(2)} m/s (of ${pace.toFixed(1)}) at ${t.toFixed(2)} s`);
      assert.ok(Math.abs(spin) < 4.2, `${name}: turns ${(spin * 57.3).toFixed(0)} degrees a second at ${t.toFixed(2)} s`); assert.ok(Math.abs(spin - (b.yaw - a.yaw) / h) < 0.75, `${name}: the turn starts or stops at once at ${t.toFixed(2)} s`);
      if (Math.abs(spin) > 0.15) { if (was && Math.sign(spin) !== was) { assert.ok(t - turned > 0.6, `${name}: the view shakes at ${t.toFixed(2)} s`); turned = t; } was = Math.sign(spin); } a = b; b = c;
    }
  });
});
test('8 to 20 seconds, something in the first second, and something new at least every 2 seconds', () => {
  each(ALL, (s, name) => {
    assert.ok(s.seconds >= 8 && s.seconds <= 20, `${name}: ${s.seconds.toFixed(1)} s`); const events = [...(s.switches || []).map((q) => q.t), ...s.captions.map((c) => c.from), ...s.pins.map((p) => p.from)];
    for (let t = 0; t + 2 <= s.seconds; t += 0.25) { const a = s.at(t), b = s.at(t + 2), far = Math.hypot(...a.cam.p.map((v, i) => v - b.cam.p[i])), turn = Math.abs(a.cam.yaw - b.cam.yaw), news = events.some((e) => e > t && e <= t + 2); assert.ok(news || far > 0.8 || turn > 0.4 || (b.now ?? 0) - (a.now ?? 0) > 1.5 || (b.rise ?? 6) - (a.rise ?? 6) > 1, `${name}: nothing happens from ${t} to ${t + 2} s`); }
    const a = s.at(0), b = s.at(1), far = Math.hypot(...a.cam.p.map((v, i) => v - b.cam.p[i])); assert.ok(b.rise - a.rise > 1 || far > 1.5 || (s.switches || []).some((q) => q.t <= 1), `${name}: a dull first second`);
  });
});
test('the carried item is whole in the picture from the moment the camera is with it, in both shapes', () => {
  each([[STUCK], [SOFA], [STAIRS]], (s, name, shape, file) => {
    const plug = page(file).plug; for (let t = 0; t < s.seconds; t += 0.1) { const { cam } = s.at(t), P = corners(plug, s.index(t)).map((q) => project(cam, ASPECT[shape], q)), X = P.map((q) => q.x), Y = P.map((q) => q.y); assert.ok(Math.min(...X) > 0.01 && Math.max(...X) < 0.99 && Math.min(...Y) > 0.02 && Math.max(...Y) < 0.98, `${name}: cut off at ${t.toFixed(1)} s`);
      if (t < 2) continue; const big = Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)); assert.ok(big > 0.2, `${name}: too small at ${t.toFixed(1)} s, ${big.toFixed(2)} of the picture`); if (shape === 'tall') assert.ok(Math.min(...Y) > 0.215, `${name}: under the words at ${t.toFixed(1)} s`); }
  });
});
test('at the answer the door that stops the item is in the picture', () => {
  for (const shape of ['tall', 'wide']) { const s = shot(STUCK, shape), g = page(STUCK).plug.gates.find((q) => q.worst), pin = s.pins.at(-1); assert.match(pin.big, /15\.3 cm too tight/); for (const t of [pin.from, s.seconds]) for (const y of [0, g.h]) { const q = project(s.at(t).cam, ASPECT[shape], [g.at[0], y, g.at[1]]); assert.ok(q.x > 0.05 && q.x < 0.95 && q.y > 0.03 && q.y < 0.97, `${shape}: the door is outside`); } assert.equal(s.captions.at(-1).tone, 'no'); assert.equal(s.at(s.seconds).now, s.end); }
});
test('the whole home is in the picture while its walls rise, and fills an upright picture too', () => {
  each([[HOUSE], [FLAT], [CABIN]], (s, name, shape) => { const { house } = s.place, papers = page(name.split(' ')[0]).papers; for (const t of [0, 1, 2]) { const P = house.floors.flatMap((f) => f.walls.flatMap((w) => [w.a, w.b].map((p) => project(s.at(t).cam, ASPECT[shape], [p[0] + (papers[f.index].away?.[0] || 0), 0, p[1] + (papers[f.index].away?.[1] || 0)])))), X = P.map((q) => q.x), Y = P.map((q) => q.y); assert.ok(Math.min(...X) > 0 && Math.max(...X) < 1 && Math.min(...Y) > 0 && Math.max(...Y) < 1, `${name}: cut off at ${t} s`); assert.ok(Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)) > 0.55, `${name}: small at ${t} s`); } });
});
// An upright picture has its words at 14.5 % from the top: a title of one line and a line of sizes end at 24.5 %.
test('the title never lies on the roofline: the home stays below it until the camera goes in', () => {
  for (const [name, ask] of [[HOUSE], [FLAT], [CABIN], [STYLES]]) { const s = shot(name, 'tall', ask), papers = page(name).papers, until = s.captions[0].to; for (let t = 0; t < Math.min(until, s.land - 1.75); t += 0.1) { const at = s.at(t), Y = s.place ? s.place.house.floors.flatMap((f) => f.walls.flatMap((w) => [w.a, w.b].flatMap((p) => [0, Math.min(at.rise ?? 9, f.ceiling)].map((y) => project(at.cam, 9 / 16, [p[0] + (papers[f.index].away?.[0] || 0), y, p[1] + (papers[f.index].away?.[1] || 0)]).y)))) : [], top = Math.min(...Y), low = Math.max(...Y); assert.ok(top > 0.245, `${name}: under the title at ${t.toFixed(1)} s (${top.toFixed(3)})`); assert.ok(low < 0.99, `${name}: cut off below at ${t.toFixed(1)} s (${low.toFixed(3)})`); } }
});
test('the clock of the carry is the one the page uses', () => {
  const code = fs.readFileSync(path.join(root, 'skills/will-it-fit/assets/viewer/carry.js'), 'utf8'), line = code.match(/const T = \[0\];.*T\[i\] \*= squeeze;/)[0], { frames: F, stop } = page(STUCK).plug;
  const theirs = new Function('F', 'stop', 'clamp', 'ease', `${line} return T;`)(F, stop, (v, a, b) => Math.min(b, Math.max(a, v)), (t) => t * t * (3 - 2 * t)), ours = clock(F, stop); assert.equal(ours.length, theirs.length); ours.forEach((t, i) => assert.ok(Math.abs(t - theirs[i]) < 1e-9, `step ${i}`));
});
test('rooms: the ones people want to see are chosen, named rooms are kept in order, each gets its name on the picture', () => {
  const home = page(HOUSE), ids = chooseRooms(home, surroundings(home)); assert.ok(ids.length >= 2 && ids.length <= 4); assert.equal(ids.at(-1), 'living'); assert.ok(!ids.includes('closet') && !ids.includes('cellar'));
  const s = shot(HOUSE, 'tall', TOUR); assert.deepEqual(s.legs.flatMap((l) => l.ids), TOUR.rooms); assert.deepEqual(s.captions.slice(1).map((c) => c.id), TOUR.rooms);
});
test('the style clip shows every style, each long enough to see', () => {
  const s = shot(STYLES, 'wide'), all = page(STYLES).plug.styles; for (const q of all) assert.ok(s.captions.some((c) => c.big === q.name), q.name); s.switches.forEach((q, i) => { const next = s.switches[i + 1]?.t ?? s.seconds; assert.ok(next - q.t >= 1.5, `${q.name} stays ${(next - q.t).toFixed(1)} s`); }); assert.ok(s.switches.some((q) => q.t < s.land) && s.switches.some((q) => q.t > s.land), 'from above and in a room');
});
test('what cannot be filmed is refused in plain words', () => {
  assert.throws(() => makeShot(page(HOUSE), { shot: 'walk', rooms: ['attic'] }), /no room "attic".*kitchen/); assert.throws(() => makeShot(page(HOUSE), { shot: 'tour' }), /needs --rooms/); assert.throws(() => makeShot({ ...page(STYLES), plug: { styles: [page(STYLES).plug.styles[0]] } }, { shot: 'styles' }), /only one style/); assert.throws(() => makeShot(page(HOUSE), { shot: 'carry' }), /will-it-fit/); assert.throws(() => makeShot(page(HOUSE), { shot: 'zoom' }), /no shot called/);
  assert.equal(makeShot(page(STUCK), { captions: false }).captions.length, 0);
});
