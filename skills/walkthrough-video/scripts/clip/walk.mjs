// Shot 1 (the drawing grows into a home and the camera walks in) and shot 4 (a tour of named rooms).
import { clamp, mix, mix3, ease, facing, around, lift, reach, turnTo, blur } from './motion.mjs';
import { surroundings, chooseRooms, walkLeg, findRoom, middle, roomAt, air, interest, EYE, AIR } from './route.mjs';

export const lens = (tall) => (tall ? 82 : 58);
const RISE = { from: 1.1, to: 5.3, pace: 1.9 };
/** The outline of the home as it lies on the sheet, with its storeys side by side. */
function outline(home, apart) {
  const pts = home.house.floors.filter((f) => apart || !f.index).flatMap((f) => { const a = (apart && home.papers[f.index]?.away) || [0, 0]; return f.walls.flatMap((w) => [w.a, w.b].map((p) => [p[0] + a[0], p[1] + a[1]])); }), keep = new Set();
  for (let k = 0; k < 48; k++) { const d = [Math.cos(k * 0.1309), Math.sin(k * 0.1309)]; let best = 0; pts.forEach((p, i) => { if (p[0] * d[0] + p[1] * d[1] > pts[best][0] * d[0] + pts[best][1] * d[1]) best = i; }); keep.add(best); } return [...keep].map((i) => pts[i]);
}
/** A slow look at the whole home from above, turned so that it fills the picture. */
export function overview(home, { tall, apart, flat = false }) {
  const edge = outline(home, apart), X = edge.map((p) => p[0]), Z = edge.map((p) => p[1]), c = [(Math.min(...X) + Math.max(...X)) / 2, 0, (Math.min(...Z) + Math.max(...Z)) / 2], P = edge.flatMap(([x, z]) => [0, 2.6].map((y) => [x, y, z])), aspect = tall ? 9 / 16 : 16 / 9, fov = 32, window = tall ? [0.04, 0.15, 0.96, 0.84] : [0.04, 0.03, 0.96, 0.84];
  const angles = (t, th) => { const k = ease(t / 2.6); return [th - 0.24 * (1 - k) + 0.035 * t, flat ? mix(0.12, 0.6, k) : 0.56 + 0.05 * k]; }, near = new Map();
  // the distance at which all of it is in the picture, smoothed, so that the camera glides back and forth and does not jerk
  const range = (th) => { if (!near.has(th)) { const R = Array.from({ length: 121 }, (_, i) => { const [a, ph] = angles(i / 30, th); return reach(P, c, a, ph, fov, aspect, window); }); near.set(th, blur(R.map((_, i) => Math.max(...R.slice(Math.max(0, i - 6), i + 7))), 7)); } return near.get(th); };
  const turns = [0, Math.PI / 2, -Math.PI / 2].map((q) => home.orbit + q).map((th) => ({ th, r: reach(P, c, th, 0.55, fov, aspect, window) })), least = Math.min(...turns.map((q) => q.r)), good = turns.filter((q) => q.r < least * 1.12);
  return (toward) => { const { th } = good.reduce((x, y) => (Math.abs(turnTo(y.th, toward) - toward) < Math.abs(turnTo(x.th, toward) - toward) ? y : x)), R = range(th); return (t) => { const [a, ph] = angles(t, th), x = Math.min(119.999, t * 30), i = Math.floor(x), u = x - i, m = (q) => R[clamp(q, 0, 120)], r = m(i) + 0.5 * u * (m(i + 1) - m(i - 1) + u * (2 * m(i - 1) - 5 * m(i) + 4 * m(i + 1) - m(i + 2) + u * (3 * (m(i) - m(i + 1)) + m(i + 2) - m(i - 1)))); return lift(around(c, a, ph, r * (tall ? 0.96 : 0.9), fov), tall ? -0.12 : 0.05); }; };
}
/** Down from above into a walk, in one curve. It comes in through the open top of the room, never through a wall. */
export function dive(home, place, high, vel, leg, tall, time) {
  const y0 = home.house.floors[leg.floor].y, p = leg.P[0], eye = y0 + EYE, dir = [-Math.sin(leg.along), -Math.cos(leg.along)], end = [p[0], eye, p[1]], step = [dir[0], 0, dir[1]];
  // starts with the speed of the view from above and ends with the speed of the walk; across first (the higher number), then down, and it lands softly
  const where = (u) => high.p.map((v, i) => { const n = i === 1 ? 3 : 4, far = v - end[i]; return end[i] + (1 - u) ** n * (far * (1 + n * u + ((n * n + n) / 2) * u * u) + vel[i] * time * u * (1 + n * u)) - step[i] * leg.speed * time * u ** 3 * (1 - u); });
  const long = (high.p[1] - 0.5) / Math.max(0.2, -Math.sin(high.pitch)), before = [high.p[0] - Math.sin(high.yaw) * Math.cos(high.pitch) * long, 0.5, high.p[2] - Math.cos(high.yaw) * Math.cos(high.pitch) * long]; // what it looks at from above
  // It turns one way only, sooner or later, so that the landing place is near the middle half way down. Aiming at it all the time would spin the view when it lies right below.
  const goal = turnTo(leg.first, high.yaw), half = where(0.45), aim = (turnTo(facing(half, [p[0] + dir[0], y0 + 0.9, p[1] + dir[1]]).yaw, high.yaw) - high.yaw) / (goal - high.yaw || 1), early = clamp(Math.log(clamp(aim, 0.1, 0.9)) / Math.log(ease(0.48 / 0.9)), 0.55, 1.8);
  const at = (t) => { const u = clamp(t / time), pos = where(u); // looks at the landing place on the way down, then lifts the eyes
    const far = [p[0] + dir[0] * 1.6, y0 + 0.9, p[1] + dir[1] * 1.6], k1 = ease(u / 0.6), k2 = ease((u - 0.56) / 0.44), s = facing(pos, mix3(before, far, k1)), ya = mix(high.yaw, goal, ease((u - 0.02) / 0.9) ** early), pa = s.pitch, to = turnTo(leg.first, ya); return { p: pos, yaw: mix(ya, to, k2), pitch: mix(pa, -0.09, ease(1 - (pos[1] - eye) / 2.3)), fov: mix(high.fov, lens(tall), ease(u)) }; };
  const top = y0 + home.house.floors[leg.floor].ceiling + 0.25; let clear = true, room = roomAt(home.house, leg.floor, p); for (let u = 0; u <= 1.0001; u += 0.01) { const c = at(u * time); if (c.p[1] < top && (air(place, [c.p[0], c.p[2]], c.p[1]) < AIR || roomAt(home.house, leg.floor, [c.p[0], c.p[2]]) !== room)) clear = false; } let spin = 0; for (let t = 0; t < time; t += 0.05) spin = Math.max(spin, Math.abs(at(t + 0.05).yaw - at(t).yaw) / 0.05); return { at, clear, spin };
}
/** How much of the closed room shows: none above the ceiling, all at eye height. */
export const closed = (home, floor, y) => { const f = home.house.floors[floor]; return ease((f.y + f.ceiling - 0.18 - y) / (f.ceiling - 0.18 - EYE - 0.12)); };
export const said = (v) => `${v.toFixed(v < 10 ? 1 : 0)} m\u00b2`;

/** Lands in the first room and walks on, trying places in the room until the way down is free. */
export function landing(home, place, ids, floor, view, tall, begin, time, speed, stays = 0) {
  const { room } = findRoom(home.house, ids[0]), tried = [middle(place, floor, room)], g = place.nav.ok[floor]; for (let k = 0; k < g.length; k += 7) if (g[k]) { const p = place.nav.cellPoint(k); if (roomAt(home.house, floor, p) === room && air(place, p, home.house.floors[floor].y + 0.5) > 0.35) tried.push(p); }
  const step = tried.length > 26 ? Math.floor(tried.length / 26) : 1, list = tried.filter((p, i) => p && (i === 0 || i % step === 0)); let best = null;
  for (const from of list) { const leg = walkLeg(home, place, floor, ids, { from, speed }); if (!leg) continue; const v = view(leg.first), a = v(begin), e = v(begin + 0.01), d = dive(home, place, a, a.p.map((x, i) => (e.p[i] - x) / 0.01), leg, tall, time); if (!d.clear) continue; let stay = 0; while (stay < leg.seconds && roomAt(home.house, floor, leg.at(stay).p) === room) stay += 0.1; const s = -(stays ? Math.max(0, 1.2 - leg.P.length * 0.05) * 3 + Math.max(0, leg.P.length * 0.05 - 3.5) * 2 : Math.abs(stay - 1.5) * 2) - Math.abs(turnTo(leg.along, leg.first) - leg.first) * 1.5 - Math.max(0, d.spin - 1.7) * 3 + [0, 0.3, 0.7].reduce((q, x) => { const c = leg.at(x); return q + interest(place, floor, c.p, c.yaw); }, 0) * 0.9; if (!best || s > best.s) best = { s, leg, view: v, d }; }
  return best;
}
export const inside = (home, leg, cam) => { const f = home.house.floors[leg.floor]; return { mode: 'walk', cam, inside: closed(home, leg.floor, cam.p[1]), me: { x: cam.p[0], z: cam.p[2], y: f.y, yaw: cam.yaw, pitch: cam.pitch } }; };
export const strolling = (home, leg, t, tall) => { const q = leg.at(t), y = home.house.floors[leg.floor].y + EYE, over = Math.max(0, t - leg.seconds); return { p: [q.p[0], y, q.p[1]], yaw: q.yaw + 0.05 * over, pitch: -0.09, fov: lens(tall) }; };
/** Names of the rooms while the camera is in them. */
function names(home, leg, from, until) { const out = []; let was = null; for (let t = 0; t < until - from; t += 1 / 30) { const r = roomAt(home.house, leg.floor, leg.at(t).p), ok = r && leg.ids.includes(r.id) ? r : null; if (ok !== was) { if (was) out[out.length - 1].to = from + t; if (ok) out.push({ big: ok.name, small: said(ok.area), from: from + t, to: until, id: ok.id }); was = ok; } } return out.filter((c) => c.to - c.from > 0.7); }

export function walkShot(home, { tall, rooms = null, captions = true, title = null, shot = 'walk' } = {}) {
  const place = surroundings(home), known = (id) => { const q = findRoom(home.house, id); if (!q) throw new Error(`There is no room "${id}" here. Rooms: ${home.house.floors.flatMap((f) => f.rooms.map((r) => r.id)).join(', ')}.`); return q; };
  if (shot === 'tour' && !rooms?.length) throw new Error('A tour needs --rooms with the rooms to show, in order.'); const ids = rooms?.length ? rooms : chooseRooms(home, place); ids.forEach(known); if (ids.length > 6) throw new Error('A clip holds six rooms at most.');
  // rooms that hang together are one walk; for another storey, a long way or a dead end the clip cuts
  const legs = []; let group = [ids[0]]; const close = () => { if (group.length) legs.push({ floor: known(group[0]).floor, ids: group }); }, near = (a, b, prev) => { const A = known(a), B = known(b); if (A.floor !== B.floor) return false; const p = middle(place, A.floor, A.room), q = middle(place, B.floor, B.room), w = p && q && place.nav.path(p, A.floor, q, B.floor); if (!w || w.some((s) => s.stair)) return false; const L = w.slice(1).reduce((s, x, i) => s + Math.hypot(x.p[0] - w[i].p[0], x.p[1] - w[i].p[1]), 0); if (L > 9.5) return false; if (!prev) return true; const o = middle(place, A.floor, known(prev).room), v = place.nav.path(o, A.floor, p, A.floor); if (!v || v.length < 2) return true; const e = v[v.length - 2].p, u = [p[0] - e[0], p[1] - e[1]], n = [w[1].p[0] - w[0].p[0], w[1].p[1] - w[0].p[1]]; return (u[0] * n[0] + u[1] * n[1]) / (Math.hypot(...u) * Math.hypot(...n) || 1) > -0.55; };
  for (let i = 1; i < ids.length; i++) { if (near(ids[i - 1], ids[i], shot === 'tour' && group.length > 1 ? group[group.length - 2] : null)) group.push(ids[i]); else { close(); group = [ids[i]]; } } close();
  const many = home.house.floors.length > 1, rise = shot === 'walk', apart = many ? 1 : 0, begin = rise ? 2.15 : 0.7, time = 1.75; let speed = 2.5, plan = null;
  const view = overview(home, { tall, apart, flat: rise }), paces = [2.5, 2.9, 3.3]; // a long way is walked faster, a short one slower
  while (paces.length) { speed = paces.shift(); const first = landing(home, place, legs[0].ids, legs[0].floor, view, tall, begin, time, speed); if (!first) throw new Error(`The camera finds no free way into ${known(ids[0]).room.name}. Start with another room.`);
    const list = [{ ...first.leg, from: begin + time }]; let t = begin + time + first.leg.seconds + (legs.length > 1 ? 0.25 : 0.9); for (const q of legs.slice(1)) { const leg = walkLeg(home, place, q.floor, q.ids, { from: q.ids.length === 1 ? home.spots[`${q.floor}/${q.ids[0]}`]?.p || null : null, speed }); if (!leg) throw new Error(`The camera cannot walk in ${q.ids.join(', ')}. Leave it out.`); const stay = Math.max(leg.seconds, 1.7); list.push({ ...leg, from: t }); t += stay + (q === legs[legs.length - 1] ? 0.8 : 0.1); } plan = { first, list, seconds: Math.max(8, t) }; if (t > 8.2 && t <= 20) break; if (t <= 8.2 && speed === 2.5) paces.splice(0, 3, 2, 1.6, 1.3); }
  if (plan.seconds > 20) throw new Error(`That is ${plan.seconds.toFixed(0)} seconds; a clip is 20 at most. Leave out a room.`);
  const { first, list, seconds } = plan, words = [];
  if (captions) { words.push({ big: title || home.house.title, small: `${home.approximate ? 'about ' : ''}${Math.round(home.house.floors.reduce((s, f) => s + f.rooms.reduce((q, r) => q + (['terrace', 'balcony', 'deck', 'porch', 'garden', 'patio'].includes(r.type) ? 0 : r.area), 0), 0))} m\u00b2`, from: 0, to: begin + 0.5 }); list.forEach((leg, i) => words.push(...names(home, leg, leg.from, list[i + 1]?.from ?? seconds))); }
  const at = (t) => {
    const up = rise ? { rise: Math.min(RISE.to, RISE.from + t * RISE.pace) } : {}; if (up.rise >= RISE.to) delete up.rise;
    if (t < begin) return { mode: 'doll', cam: first.view(t), apart, inside: 0, ...up };
    if (t < begin + time) { const s = inside(home, list[0], first.d.at(t - begin)); return { ...s, apart, ...up, ...(s.inside <= 0 && { mode: 'doll' }) }; }
    const leg = [...list].reverse().find((q) => t >= q.from); return { ...inside(home, leg, strolling(home, leg, t - leg.from, tall)), inside: 1, apart: 0 };
  };
  return { shot, seconds, at, captions: words, pins: [], place, legs: list, land: begin + time, beats: [0, ...(rise ? [0.1, 1.2] : []), begin, begin + time, ...words.map((w) => w.from), ...list.map((q) => q.from)], notes: [`rooms ${ids.map((id) => known(id).room.name).join(', ')}`] };
}
