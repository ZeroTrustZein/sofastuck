// Turns an answer into words and into the moves the page plays.
import { inPolygon, rectCorners, polyDistance } from '../lib/geometry.mjs';
import { stays } from '../lib/stand.mjs';
import { sayItem } from '../lib/furnish.mjs';
import { base, reach, clearance, footprint } from './moves.mjs';
import { between, travel } from './route.mjs';

const cm = (m) => { const v = Math.round(m * 1000) / 10; return Math.abs(v) >= 20 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1); };
export const size = (it) => `${cm(it.width)} x ${cm(it.depth)} x ${cm(it.height)} cm`;
const WORD = { yes: 'Yes', no: 'No', close: 'Too close to call' };

/** Which way the item's own sides point in one pose. Columns: its width, its height, its front. */
function frame(axes, pose) {
  const c = Math.cos(pose.th), s = Math.sin(pose.th), C = Math.cos(pose.ph), S = Math.sin(pose.ph), e1 = [c * C, S, s * C], e2 = [-s, 0, c], e3 = [-c * S, C, -s * S], neg = (v) => v.map((x) => -x);
  const b = pose.roll ? e3 : e2, h = pose.roll ? neg(e2) : e3; // laid on its side: a quarter turn about its length
  return axes === 'w' ? [e1, h, b] : axes === 'd' ? [neg(b), h, e1] : [neg(h), e1, b];
}
function quaternion([X, Y, Z]) {
  const m = [X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]], t = m[0] + m[4] + m[8]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; } else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; } else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; } else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]; }
  return q;
}
/** A box looks the same after half a turn about any of its axes. Take the reading that needs the least turning. */
export function steady(world, sh, item, path) {
  const out = []; let last = null; const H = item.height;
  for (let i = path.length - 1; i >= 0; i--) {
    const p = path[i], R = reach(sh.size, p), y = base(world, sh.size, p) + R.hz, F = frame(sh.axes, p), flip = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]; let best = null;
    for (const f of flip) { const G = F.map((v, k) => v.map((x) => x * f[k])), q = quaternion(G), d = last ? Math.abs(q.reduce((s, v, k) => s + v * last[k], 0)) : f === flip[0] ? 1 : 0; if (!best || d > best.d + 1e-6) best = { d, q, G }; }
    if (last && best.q.reduce((s, v, k) => s + v * last[k], 0) < 0) best.q = best.q.map((v) => -v); last = best.q;
    out.push({ p: [p.x - (best.G[1][0] * H) / 2, y - (best.G[1][1] * H) / 2, p.y - (best.G[1][2] * H) / 2], q: best.q, c: [p.x, y, p.y], f: p.f });
  }
  return out.reverse();
}

const listed = (items) => { const L = [...new Set(items.map((i) => sayItem(i.type)))]; return `the ${L.length > 1 ? `${L.slice(0, -1).join(', ')} and ${L.at(-1)}` : L[0]}`; };
export function words(j, ask) {
  const it = ask.item, { stand, route, spot } = j, name = it.name, lines = { stand: [], carry: [] }, form = j.form?.name;
  if (stand.answer === 'yes') { const b = stand.places[0]; lines.stand.push(stand.spare > 0.5 ? 'More than 50 cm to spare in length and depth.' : `${cm(stand.spare)} cm to spare in length and depth.`); if (b) { const at = b.wall ? 'against the wall' : 'standing free', front = `${cm(Math.min(b.ahead, 5))} cm free in front`; lines.stand.push(b.easy ? `Best place: ${at}, with ${front} and a way of at least ${cm(b.walk)} cm left to walk.` : `Best place: ${at}. It stands there, but not comfortably: ${front}${b.walk < 0.59 ? `, and the way past it is ${b.walk ? `only ${cm(b.walk)} cm` : 'blocked for reaching its front'}` : ''}.`); } }
  else if (stand.answer === 'no') lines.stand.push(stand.tall < 0 ? `It is ${cm(-stand.tall)} cm taller than the ceiling.` : `It is about ${cm(-stand.spare)} cm too big to stand clear of doors, windows and what is built in.`);
  else lines.stand.push(`${stand.spare >= 0 ? `${cm(stand.spare)} cm to spare` : `${cm(-stand.spare)} cm too big`}, but the plan can be off by ${cm(stand.err)} cm.`);
  const gone = (j.gone || []).filter((i) => i.fixed); if (gone.length) lines.stand.push(`It takes the place of ${listed(gone)} drawn on the plan.`);
  if (stand.loose?.length && stand.answer !== 'no') lines.stand.push(stand.beside.length ? `${listed(stand.loose).replace('the', 'The')} drawn on the plan can stay in the room.` : `Something has to move: there is no room for it beside ${listed(stand.loose)} drawn on the plan.`);
  const need = j.report ? [form && `with ${form}`, j.report.tilted > 1.4 && it.height <= Math.max(it.width, it.depth) ? 'stood on its end' : j.report.tilted > 0.12 ? 'tilted' : '', j.report.rolled ? 'laid on its side' : ''].filter(Boolean) : [];
  if (j.unknown) lines.carry.push(j.unknown);
  else if (!spot) lines.carry.push('None of the moves I checked gets it there.');
  else {
    const roomy = spot.spare >= (spot.up ? 0.055 : 0.11);
    if (route.answer === 'yes') lines.carry.push(`Tightest spot: ${spot.name}, ${roomy && !j.report.passes.length ? 'more than 10' : cm(spot.spare)} cm to spare.`);
    else lines.carry.push(`${route.answer === 'no' ? 'It gets stuck at' : 'It is decided at'} ${spot.name}: ${spot.spare >= 0 ? `${cm(spot.spare)} cm to spare` : `${cm(-spot.spare)} cm too tight`}.`);
    lines.carry.push(`The plan can be off by ${cm(spot.err)} cm there.`);
    if (need.length && route.answer !== 'no') lines.carry.push(`On the way it is ${need.join(', ')}.`);
    if (route.answer === 'yes' && route.tilt && route.flat !== null) lines.carry.push(route.flat < -0.002 ? 'Carried level it does not get round.' : 'Carried level it may not get round.');
    if (route.answer === 'no') lines.carry.push(`${spot.tape?.plan && !['wall', 'railing', 'item', 'step'].includes(spot.kind) ? `It would need ${cm(Math.ceil(spot.tape.need * 100) / 100)} cm there, the plan gives ${cm(spot.tape.plan)}. ` : ''}That is: not with the moves I checked.`);
  }
  // people open one leaf of a double door, so a yes that needs both has to say so
  const two = j.pairs, both = !!two && route.answer === 'yes' && two.one !== 'yes', which = two?.doors.map((p) => p.name).join(' and ');
  if (two && !j.unknown) lines.carry.splice(both ? 0 : 1, 0, both ? `Both leaves of ${which} have to be open. With only one leaf open${two.doors.length === 1 && two.doors[0].leaf ? ` (${cm(two.doors[0].leaf)} cm${two.doors[0].even ? ', if both are equally wide' : ''})` : ''} ${two.one === 'no' ? 'it does not go through' : two.one === 'close' ? 'it is too close to call' : 'I could not finish checking it'}.` : route.answer === 'yes' ? `One leaf of ${which} is enough.` : `This counts both leaves of ${which} as open.`);
  const slides = (j.report?.passes || []).filter((p) => p.style === 'sliding'); if (slides.length && route.answer !== 'no') lines.carry.push(`${slides[0].name.replace(/^./, (c) => c.toUpperCase())} slides. It is counted as open over its full width, so measure the gap if it opens only halfway.`);
  const tape = !j.unknown && spot?.tape && route.answer === 'close' ? `${spot.tape.what}. ${spot.tape.need ? `It takes at least ${cm(Math.ceil(spot.tape.need * 100) / 100)} cm${spot.tape.plan ? `; the plan gives ${cm(spot.tape.plan)}` : ''}.` : ''}` : route.answer === 'close' && j.unknown && !route.late ? 'the width of the stairs, both landings and the headroom above them.' : null;
  return { stand: { answer: stand.answer, word: WORD[stand.answer], lines: lines.stand }, carry: { answer: route.answer, word: both ? 'Yes, with both doors open' : WORD[route.answer], lines: lines.carry, both }, tape, title: `${name}, ${size({ ...it, ...(j.form || {}) })}` };
}

export const MOVES = { covered: ['carried flat and turned', 'laid on its side', 'tilted along its length', 'stood on its end', 'taken up straight stairs along the flight'], not: ['lifting it over a railing or low furniture', 'twisting it in two directions at once', 'turning on a stair with a landing or winders', 'through a window or over a balcony', 'bending or squeezing soft things'],
  taken: 'Doors are taken as wide open or lifted off their hinges, door frames as 3 cm on each side. What the plan draws as built in is in the way; loose and other furniture is not. The way to the front door, a handrail and skirting boards are not on the plan.' };

/** What the page needs: the item, its moves, the doors it passes and both answers. */
export function film(j, ask) {
  const { world } = j, it = { ...ask.item, ...(j.form || {}), name: ask.item.name }, W = words(j, ask), f = j.room.floor, frames = [], r3 = (v) => +v.toFixed(4);
  let stop = null; const places = j.stand.places.map((p) => ({ c: p.c.map(r3), angle: r3(p.angle), y: world.floors[f].y, floor: f }));
  if (j.route.path) {
    const { size: s } = j.sh, path = j.route.path, dense = [];
    path.forEach((p, i) => { const q = path[i + 1]; dense.push(p); if (q && p.roll === q.roll) { const n = Math.ceil(travel(s, p, q) / 0.08); for (let k = 1; k < n; k++) dense.push(between(world, p, q, k / n)); } });
    // the last bit, sliding it to the wall
    if (j.stand.places.length && j.place) dense.push({ f, ...j.sh.stand(j.place) });
    const S = steady(world, j.sh, it, dense); let at = 0;
    dense.forEach((p, i) => { if (i) at += Math.max(travel(s, dense[i - 1], p), p.roll !== dense[i - 1].roll ? 1.1 : 0); const c = clearance(world, s, p, 0, 0.12), g = S[i]; if (stop === null && j.route.answer === 'no' && c < -0.004) stop = i; frames.push([r3(at), ...g.p.map(r3), ...g.q.map(r3), ...g.c.map(r3), p.st !== undefined ? 1 : 0, r3(c)]); });
  }
  const tight = j.report ? j.report.each[j.report.tight].pose : null, gates = (j.report?.passes || []).filter((p) => p.stair === undefined).map((p) => { const q = world.house.floors[p.floor].walls.flatMap((w) => w.openings.map((o) => ({ w, o }))).find((x) => x.o.id === p.id && x.w.openings.includes(x.o)); return { id: p.id, name: p.name, floor: p.floor, y: world.floors[p.floor].y, at: q.o.at.map(r3), d: q.w.d.map(r3), t: r3(q.w.t), w: r3(p.by?.clear ?? q.o.width), h: r3(p.by?.head ?? q.o.y1), state: p.state, spare: p.up ? r3(p.c) : r3(2 * p.c), high: !!p.up, worst: j.spot?.id === p.id, ...(p.pair ? { both: W.carry.both } : {}) }; });
  return { item: { name: it.name, type: it.model, w: it.width, d: it.depth, h: it.height }, frames, stop, places, gates, tight: tight && !gates.some((g) => g.worst) ? { at: [r3(tight.x), world.floors[tight.f].y, r3(tight.y)], text: j.spot.name, state: j.route.answer, spare: r3(j.spot.spare) } : null, words: W, moves: MOVES, floor: f };
}

/** Furniture that nobody drew must not stand where the item goes. */
export function keepClear(j) {
  const s = j.sh?.size, path = j.route.path || [], gone = new Set((j.gone || []).map((i) => i.id));
  return (items) => items.filter((i) => {
    if (gone.has(i.id) && i.floor === j.room.floor) return false; if (stays(i) || !i.w || !i.d || i.h < 0.06 || (i.y0 || 0) > 1.7 || ['ceiling', 'pendant', 'art', 'curtain', 'rod'].includes(i.type)) return true;
    const P = rectCorners(i.c, i.w, i.d, i.angle || 0), hit = (Q, m) => Q.some((p) => inPolygon(p, P) || polyDistance(p, P) < m) || P.some((p) => inPolygon(p, Q) || polyDistance(p, Q) < m) || inPolygon(i.c, Q);
    if (i.floor === j.room.floor && j.stand.places.slice(0, 1).some((p) => hit(p.foot, 0.1))) return false;
    return !path.some((p) => p.f === i.floor && Math.hypot(p.x - i.c[0], p.y - i.c[1]) < 4 && hit(footprint(s, p), 0.06));
  });
}
