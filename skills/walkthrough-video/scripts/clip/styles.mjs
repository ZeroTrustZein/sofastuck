// Shot 3: the home changes its style, first seen from above, then around the camera in one room.
import { surroundings, findRoom, chooseRooms, indoors } from './route.mjs';
import { overview, landing, inside, strolling } from './walk.mjs';

const EVERY = 1.75, WAVE = 1.15;
export function stylesShot(home, { tall, rooms = null, captions = true, title = null } = {}) {
  const L = home.plug?.styles || []; if (L.length < 2) throw new Error('This page has only one style, so there is nothing to switch. Build one with two or more styles, or use the shot walk.');
  const place = surroundings(home), pick = rooms?.length ? rooms[0] : chooseRooms(home, place).at(-1), q = findRoom(home.house, pick); if (!q) throw new Error(`There is no room "${pick}" here. Rooms: ${home.house.floors.flatMap((f) => f.rooms.map((r) => r.id)).join(', ')}.`);
  // from above: the first styles, one after another. Inside: the others, and the first one again to end on.
  const above = Math.min(3, Math.max(2, Math.ceil(L.length / 2))), begin = 0.9 + (above - 1) * EVERY + 0.35, time = 1.75, apart = home.house.floors.length > 1 ? 1 : 0, land = begin + time;
  const order = [...L.slice(above), ...(L.length > 2 ? [L[0]] : [L[0], L[1]])].slice(0, 4), seconds = land + 0.45 + order.length * EVERY + 0.2;
  const high = overview(home, { tall, apart }), view = (toward) => { const v = high(toward); return (t) => v(1.2 + t * 0.35); };
  const found = landing(home, place, [pick], q.floor, view, tall, begin, time, 0.75, seconds - land); if (!found) throw new Error(`The camera finds no free way into ${q.room.name}. Name another room with --rooms.`);
  const end = found.leg.at(9); found.far = indoors(place, q.floor, end.p, end.yaw, 8);
  // in the room the new style starts at the far end and comes towards the camera
  const origin = (t, side) => { const c = strolling(home, found.leg, t - land, tall), a = Math.sin(c.yaw), b = Math.cos(c.yaw), far = Math.min(4, found.far - 0.4); return [c.p[0] - a * far + b * side * 1.6, c.p[2] - b * far - a * side * 1.6]; };
  const leg = { ...found.leg, from: land }, switches = [...L.slice(1, above).map((s, i) => ({ id: s.id, name: s.name, line: s.line, t: 0.9 + i * EVERY, time: WAVE })), ...order.map((s, i) => ({ id: s.id, name: s.name, line: s.line, t: land + 0.45 + i * EVERY, time: 2.3, from: origin(land + 0.45 + i * EVERY, i % 2 ? -1 : 1) }))];
  const words = captions ? [{ big: title || L[0].name, small: title ? L[0].name : '', from: 0, to: switches[0].t + 0.1 }, ...switches.map((s, i) => ({ big: s.name, small: '', from: s.t + 0.15, to: (switches[i + 1]?.t ?? seconds) + (switches[i + 1] ? 0.1 : 0) }))] : [];
  const at = (t) => { if (t < begin) return { mode: 'doll', cam: found.view(t), apart, inside: 0 }; if (t < land) { const s = inside(home, leg, found.d.at(t - begin)); return { ...s, apart, ...(s.inside <= 0 && { mode: 'doll' }) }; } return { ...inside(home, leg, strolling(home, leg, t - land, tall)), inside: 1, apart: 0 }; };
  return { shot: 'styles', seconds, at, captions: words, pins: [], switches, place, legs: [leg], land, beats: [0, ...switches.map((s) => s.t), begin, land], notes: [`${L.length} styles, from above and in ${q.room.name}`] };
}
