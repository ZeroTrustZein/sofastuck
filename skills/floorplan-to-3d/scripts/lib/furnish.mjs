// Places simple furniture by rules: against walls, clear of doors, never through a wall,
// never where it would cut a room off. Same plan in, same furniture out.
import { add, sub, dot, dist, lerp, inPolygon, polyDistance, segDistance, edgeWall, OUTDOOR } from './geometry.mjs';
import { checkWalk } from './check.mjs';
import { FIXTURES } from './types.mjs';

const rect = (c, w, d, angle) => ({ c, hw: w / 2, hd: d / 2, u: [Math.cos(angle), Math.sin(angle)], v: [-Math.sin(angle), Math.cos(angle)] });
/** Do two turned rectangles overlap (by more than slack)? */
export function hit(a, b, slack = 0.01) {
  const t = sub(b.c, a.c);
  for (const ax of [a.u, a.v, b.u, b.v]) {
    const r = Math.abs(dot(a.u, ax)) * a.hw + Math.abs(dot(a.v, ax)) * a.hd + Math.abs(dot(b.u, ax)) * b.hw + Math.abs(dot(b.v, ax)) * b.hd;
    if (Math.abs(dot(t, ax)) > r - slack) return false;
  }
  return true;
}
const corners = (r) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(r.c, r.u, i * r.hw), r.v, j * r.hd));

const SAY = { block: 'cabinet', shelf: 'bookcase', hood: 'extractor', bath: 'bathtub', counter: 'kitchen units', table: 'table', coffee: 'coffee table', tv: 'TV unit', coats: 'coat rail', nightstand: 'bedside table' };
export const sayItem = (type) => SAY[type] || type;
/** Fixtures the tool made up, room by room, so nobody takes them for part of the plan. */
export function invented(house, items) {
  return house.floors.flatMap((f) => f.rooms.map((r) => { const L = items.filter((i) => i.floor === f.index && i.room === r.id), what = [...new Set([...L.filter((i) => i.made).map((i) => sayItem(i.type)), ...(L.some((i) => i.madeUpper) ? ['wall cupboards'] : [])])]; return { room: r.name, what }; })).filter((q) => q.what.length);
}

export function furnish(house) {
  const items = [];
  for (const f of house.floors) {
    const walls = f.walls.map((w) => ({ w, r: { c: add(w.a, w.d, w.L / 2), hw: w.L / 2, hd: w.t / 2, u: w.d, v: w.n } }));
    const doors = [], stairs = [];
    for (const w of f.walls) for (const o of w.openings) if (o.type !== 'window' || o.y0 < 0.3) for (const s of [1, -1]) {
      const swing = o.type === 'door' && o.style === 'hinged' && o.swing === s, deep = o.type === 'window' ? 0.35 : swing ? o.width + 0.05 : o.entrance ? 0.95 : 0.7;
      doors.push({ c: add(o.at, w.n, s * (w.t / 2 + deep / 2)), hw: o.width / 2 + 0.06, hd: deep / 2, u: w.d, v: w.n, o });
    }
    const wins = f.walls.flatMap((w) => w.openings.filter((o) => o.type === 'window').map((o) => ({ o, w })));
    for (const g of house.floors) for (const st of g.fixed) if (st.type === 'stairs' && st.path && (g === f || st.toIndex === f.index)) for (let i = 1; i < st.path.length; i++) {
      const a = st.path[i - 1], b = st.path[i], L = dist(a, b), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], more = 0.8;
      stairs.push({ c: lerp(a, b, 0.5), hw: L / 2 + (i === 1 || i === st.path.length - 1 ? more : 0.3), hd: st.width / 2 + 0.03, u: d, v: [-d[1], d[0]] });
    }
    // what the plan itself shows, turned to face away from the nearest wall
    const put = [];
    for (const x of f.fixed) {
      if (!x.c || x.type === 'column') { if (x.c) put.push({ r: rect(x.c, x.w, x.d, x.angle), fixed: true, id: x.id }); if (x.type === 'column') items.push({ id: x.id, type: 'column', floor: f.index, c: x.c, w: x.w, d: x.d, h: f.ceiling, angle: x.angle, fixed: true, solid: false }); continue; }
      const type = { closet: 'wardrobe', shelves: 'shelf', counter: 'counter', 'coffee-table': 'coffee' }[x.type] || x.type, room = f.rooms.find((r) => inPolygon(x.c, r.polygon));
      let best = null;
      for (let q = 0; q < 4; q++) {
        const a = x.angle + (q * Math.PI) / 2, v = [-Math.sin(a), Math.cos(a)], w = q % 2 ? x.d : x.w, d = q % 2 ? x.w : x.d, back = add(x.c, v, -d / 2);
        let gap = Infinity; for (const o of f.walls) gap = Math.min(gap, Math.max(0, segDistance(back, o.a, o.b).d - o.t / 2));
        const long = ['wardrobe', 'counter', 'shelf', 'sofa', 'fireplace', 'bench'].includes(type), score = gap + (long && w < d * 0.95 ? 0.35 : 0) + (type === 'bed' && w > d ? 0.35 : 0) + (type === 'toilet' && w > d ? 0.3 : 0);
        if (!best || score < best.score - 1e-3) best = { score, a, w, d, gap };
        // the plan says which way it faces
        if (x.faces) { const t = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[x.faces] + x.angle; if (Math.cos(a + Math.PI / 2 - t) > 0.9) { best = { score, a, w, d, gap }; break; } }
      }
      const H = { wardrobe: 2.2, shelf: 2.0, fridge: 1.85, counter: 0.9, fireplace: f.ceiling, block: 0.9, bath: 0.55, shower: 2.1, washer: 0.85, basin: 0.86, range: 0.9, table: 0.75, bed: 0.6, sofa: 0.8, bench: 0.5, toilet: 0.8, sink: 0.9, hob: 0.9, coffee: 0.4, armchair: 0.8, desk: 0.75 }[type] || 0.9;
      const it = { id: x.id, type, floor: f.index, room: room?.id, c: x.c, w: best.w, d: best.d, h: Math.min(x.height || H, f.ceiling - 0.02), angle: best.a, fixed: true, solid: !['sink', 'hob'].includes(type), ...(x.loose ? { loose: true } : {}) };
      if (type === 'table') { it.seats = best.w * best.d > 1.3 ? 6 : 4; it.round = false; }
      if (type === 'shelf' && best.gap > 0.15) it.both = true;
      if (type === 'bed') it.single = Math.min(it.w, it.d) < 1.3;
      items.push(it); if (it.solid) put.push({ r: rect(it.c, it.w, it.d, it.angle), fixed: true, id: x.id });
    }
    // sinks and hobs belong to a counter; a kitchen without them gets them
    for (const room of f.rooms) placeRoom(room);

    function placeRoom(room) {
      const P = room.clear, area = room.area, H = f.ceiling, mine = [], own = items.filter((i) => i.room === room.id && i.floor === f.index);
      // Where the plan draws fixtures, only those are shown. "add" on the room changes what may be added.
      const add1 = room.add || 'usual', loose = add1 !== 'nothing', invent = add1 === 'all' || (add1 === 'usual' && !own.some((i) => FIXTURES.includes(i.type)));
      const edges = P.map((a, i) => { const b = P[(i + 1) % P.length], L = dist(a, b), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { a, b, L, d, n: [-d[1], d[0]], angle: Math.atan2(d[1], d[0]), wall: L > 0.2 ? edgeWall(f, a, b, 0.12) : null }; }).filter((e) => e.L > 0.25);
      const winOn = (e, t0, t1) => wins.some(({ o, w }) => { if (w !== e.wall) return false; const p = dot(sub(add(w.a, w.d, o.t0), e.a), e.d), q = dot(sub(add(w.a, w.d, o.t1), e.a), e.d); return Math.max(t0, Math.min(p, q)) < Math.min(t1, Math.max(p, q)) - 0.05; });
      const free = (r, o = {}) => {
        const s = { ...r, hw: r.hw - 0.012, hd: r.hd - 0.012 }, C = corners(s);
        if (!C.every((p) => inPolygon(p, P)) || !inPolygon(r.c, P)) return false;
        for (let i = 0; i < 4; i++) for (const t of [0.25, 0.5, 0.75]) if (!inPolygon(lerp(C[i], C[(i + 1) % 4], t), P)) return false;
        for (const p of P) { const q = sub(p, s.c); if (Math.abs(dot(q, s.u)) < s.hw && Math.abs(dot(q, s.v)) < s.hd) return false; }
        if (walls.some((w) => hit(w.r, s, 0.03))) return false;
        if (!o.overDoor && doors.some((d) => hit(d, s))) return false;
        if (stairs.some((d) => hit(d, s))) return false;
        const big = { ...r, hw: r.hw + (o.side ?? 0), hd: r.hd + (o.front ?? 0) / 2, c: add(r.c, r.v, (o.front ?? 0) / 2) };
        return !put.some((p) => !p.soft && hit(p.r, o.side || o.front ? big : r));
      };
      const place = (type, c, w, d, h, angle, more = {}) => {
        const it = { id: `${room.id}-${type}${mine.length}`, type, floor: f.index, room: room.id, c, w, d, h, angle, solid: true, tone: room.id.length % 4, ...(FIXTURES.includes(type) ? { made: true } : {}), ...more };
        mine.push(it); if (!more.soft && !more.high) put.push({ r: rect(c, w + (more.pad || 0), d + (more.pad || 0), angle), id: it.id }); return it;
      };
      /** Best spot with its back to a wall. score(edge, t0, t1, rect) -> number, or null to refuse. */
      const against = (type, w, d, h, o = {}) => {
        let best = null;
        for (const e of edges) {
          if (!e.wall && !o.open) continue; if (e.wall && e.wall.kind === 'railing' && h > 1) continue; if (e.L < w) continue;
          const n = Math.max(1, Math.round((e.L - w) / 0.1));
          for (let i = 0; i <= n; i++) {
            const t0 = ((e.L - w) * i) / n, t1 = t0 + w, r = rect(add(add(e.a, e.d, t0 + w / 2), e.n, d / 2 + 0.01 + (o.gap || 0)), w, d, e.angle);
            if ((h > 0.95 || o.noWindow) && (winOn(e, t0, t1) || e.wall?.kind === 'glass')) continue;
            if (!free(r, o)) continue;
            const s = (o.score ? o.score(e, t0, t1, r) : 0); if (s === null) continue;
            if (!best || s > best.s + 1e-6) best = { s, r, e, t0, t1 };
          }
        }
        return best && place(type, best.r.c, w, d, h, best.e.angle, { ...o.more, edge: best.e, t0: best.t0, t1: best.t1 });
      };
      const middle = (e, t0, t1) => -Math.abs((t0 + t1) / 2 - e.L / 2) / e.L, corner = (e, t0, t1) => -Math.min(t0, e.L - t1), away = (p) => (e, a, b, r) => dist(r.c, p) * 0.2;
      const doorPts = doors.filter((d) => inPolygon(d.c, P)).map((d) => d.c), nearDoor = (p) => Math.min(9, ...doorPts.map((d) => dist(d, p)));
      const winPts = wins.filter(({ o }) => o.sides.includes(room.id)).map(({ o }) => o.at), nearWin = (p) => Math.min(9, ...winPts.map((d) => dist(d, p)));
      const lampSpot = room.spot;
      const pic = (e, t, y0, w, h, tone) => { const c = add(add(e.a, e.d, t), e.n, 0.02); if (!winOn(e, t - w / 2, t + w / 2) && !e.wall?.openings.some((o) => { const q = dot(sub(o.at, e.a), e.d); return Math.abs(q - t) < o.width / 2 + w / 2 + 0.1; }) && e.wall && e.wall.kind !== 'glass' && !put.some((p) => p.tall && hit(p.r, rect(c, w, 0.1, e.angle)))) mine.push({ id: `${room.id}-art${mine.length}`, type: 'art', floor: f.index, room: room.id, c, w, h, d: 0.03, angle: e.angle, y0, tone, solid: false, high: true }); };
      /** Stretches of wall with nothing on them between two heights: [edge, from, to]. */
      const blanks = (y0, y1) => edges.filter((e) => e.wall && e.wall.kind !== 'glass' && e.wall.kind !== 'railing').flatMap((e) => {
        const busy = [[-1, 0.08], [e.L - 0.08, e.L + 1]], on = (p) => dot(sub(p, e.a), e.d), off = (p) => dot(sub(p, e.a), e.n);
        for (const w of f.walls) if (Math.abs(dot(w.d, e.d)) > 0.9) for (const o of w.openings) if (o.y0 < y1 && o.y1 > y0 && Math.abs(off(o.at)) < w.t + 0.12) { const t = on(o.at); busy.push([t - o.width / 2 - 0.13, t + o.width / 2 + 0.13]); }
        const block = (r, pad = 0.05) => { const c = corners(r); if (Math.min(...c.map(off)) < 0.35 && Math.max(...c.map(off)) > -0.02) busy.push([Math.min(...c.map(on)) - pad, Math.max(...c.map(on)) + pad]); };
        for (const p of put) if (p.tall || p.high > y0) block(p.r); for (const i of mine) if (i.high && i.type !== 'pendant' && i.type !== 'ceiling' && (i.y0 ?? 0) < y1 && (i.y0 ?? 1.2) + i.h > y0) block(rect(i.c, i.w, Math.max(i.d, 0.06), i.angle), 0.12); for (const i of [...own, ...mine]) if (['bath', 'shower', 'basin', 'coats', 'hood', 'counter', 'fridge', 'console'].includes(i.type) && (i.type !== 'bath' || y0 < 1)) block(rect(i.c, i.w, i.d, i.angle));
        for (const d of doors) if (d.o.type === 'door' && d.o.style === 'hinged') { const c = corners(d); if (Math.min(...c.map(off)) < 0.1 && Math.max(...c.map(off)) > 0.2 && Math.abs(dot(d.u, e.d)) < 0.5) busy.push([Math.min(...c.map(on)), Math.max(...c.map(on))]); }
        busy.sort((a, b) => a[0] - b[0]); const out = []; let t = 0; for (const [a, b] of busy) { if (t < e.L && Math.min(a, e.L) > t + 0.3) out.push([e, t, Math.min(a, e.L)]); t = Math.max(t, b); } return out; // openings further along the same wall lie beyond the end of the edge
      }).sort((a, b) => b[2] - b[1] - a[2] + a[1]);
      const hang = (type, e, t, y0, w, h, more = {}) => mine.push({ id: `${room.id}-${type}${mine.length}`, type, floor: f.index, room: room.id, c: add(add(e.a, e.d, t), e.n, 0.018), w, h, d: 0.05, angle: e.angle, y0, solid: false, high: true, tone: mine.length % 4, ...more });
      /** Nothing stays bare: pictures, a shelf, a clock, wall lamps; towels and a mat where people wash. */
      const dressWalls = () => {
        const T1 = room.type; if (OUTDOOR.has(T1) || area < 1.4) return;
        if (T1 === 'bath' || T1 === 'wc') {
          const a = blanks(0.7, 1.5)[0]; if (a && a[2] - a[1] > 0.55) { const w = Math.min(0.72, a[2] - a[1] - 0.06); hang('towels', a[0], (a[1] + a[2]) / 2, 1.42, w, 0.05); }
          const b = blanks(1.4, 2).find((q) => q[2] - q[1] > 0.45); if (b) hang('bottles', b[0], (b[1] + b[2]) / 2, 1.5, Math.min(0.6, b[2] - b[1] - 0.08), 0.3); const c = blanks(1.4, 2).find((q) => q[2] - q[1] > 0.6); if (c) hang('art', c[0], (c[1] + c[2]) / 2, 1.42, 0.34, 0.44, { tone: 1 });
          const wash = mine.find((i) => ['bath', 'shower', 'basin'].includes(i.type)) || own.find((i) => ['bath', 'shower', 'basin'].includes(i.type)); if (wash && area > 2.6) { const v = [-Math.sin(wash.angle), Math.cos(wash.angle)], r = rect(add(wash.c, v, wash.d / 2 + 0.33), Math.min(0.85, wash.w), 0.5, wash.angle); if (corners(r).every((p) => inPolygon(p, P))) mine.push({ id: `${room.id}-mat`, type: 'mat', floor: f.index, room: room.id, c: r.c, w: 2 * r.hw, d: 0.5, h: 0.02, angle: wash.angle, solid: false }); }
          if (area > 3.6) against('hamper', 0.4, 0.4, 0.55, { score: corner }); if (area > 4.5) against('plant', 0.36, 0.36, 0.7, { score: corner }); return;
        }
        if (T1 === 'storage' || T1 === 'closet' || T1 === 'garage' || T1 === 'laundry') return;
        if (T1 === 'kitchen') { const k = blanks(1.5, 2.1)[0]; if (k && k[2] - k[1] > 0.5) hang('clock', k[0], (k[1] + k[2]) / 2, 1.75, 0.34, 0.34); const q = blanks(1.2, 1.9).find((z) => z[2] - z[1] > 1); if (q) hang('ledge', q[0], (q[1] + q[2]) / 2, 1.5, Math.min(1.2, q[2] - q[1] - 0.2), 0.32, { seed: 9 }); return; }
        let n = 0; const most = area > 20 ? 4 : area > 9 ? 3 : 2;
        for (const [e, a, b] of blanks(1.15, 1.95)) {
          const L = b - a, m = (a + b) / 2; if (n >= most || L < 0.6) break; n++;
          if (L > 2.3 && n === 1) { hang('art', e, m - 0.7, 1.2, 0.5, 0.68, { tone: 0 }); hang('art', e, m, 1.12, 0.6, 0.84, { tone: 1 }); hang('art', e, m + 0.7, 1.2, 0.5, 0.68, { tone: 2 }); if (L > 3.4) for (const s of [-1, 1]) hang('sconce', e, m + s * 1.4, 1.65, 0.15, 0.2); }
          else if (L > 1.5 && n % 2 === 0 && T1 !== 'hall') hang('ledge', e, m, 1.45, Math.min(1.3, L - 0.3), 0.3, { seed: 3 + n * 4 + room.id.length });
          else if (T1 === 'hall' && n === 1 && L > 0.8 && !mine.some((i) => i.type === 'console')) hang('mirror', e, m, 1.2, 0.62, 0.62);
          else if (L > 1.25) hang('art', e, m, 1.15, Math.min(1.15, L - 0.35), 0.78, { tone: 3 }); else hang('art', e, m, 1.2, Math.min(0.5, L - 0.16), Math.min(0.68, (L - 0.16) * 1.35), { tone: n + 1 });
        }
      };
      const greenery = (h = 1.2) => against('plant', 0.45, 0.45, h, { score: (e, a, b, r) => corner(e, a, b) * 2 - nearWin(r.c) * 0.25 + Math.min(1, nearDoor(r.c)) * 0.4, noWindow: false, more: { solid: true } });
      for (const q of own) if (['wardrobe', 'shelf', 'fireplace', 'fridge'].includes(q.type)) { const p = put.find((z) => z.id === q.id); if (p) p.tall = true; }

      const kitchen = (small) => {
        let runs = own.filter((i) => i.type === 'counter');
        if (!runs.length && !invent) return;
        if (!runs.length) {
          const fr = own.some((i) => i.type === 'fridge') ? null : against('fridge', 0.62, 0.64, 1.85, { score: (e, a, b, r) => corner(e, a, b) * 3 + e.L * 0.1 + Math.min(1.5, nearDoor(r.c)) * 0.1 });
          for (const L of [3.6, 3, 2.4, 1.8, 1.2]) { const c = against('counter', L, 0.62, 0.9, { score: (e, a, b) => (fr && e === fr.edge ? 1.2 : 0) - (fr && e === fr.edge ? Math.min(Math.abs(a - fr.t1), Math.abs(b - fr.t0)) : 0) + corner(e, a, b) * 0.4 + (winOn(e, a, b) ? 0.15 : 0.3) }); if (c) { runs.push(c); break; } }
          if (runs[0] && !small && area > 7) { const c = runs[0], side = against('counter', 1.8, 0.62, 0.9, { score: (e, a, b, r) => (e === c.edge ? null : -dist(r.c, c.c)) }); if (side) runs.push(side); }
        }
        runs = runs.sort((a, b) => b.w - a.w);
        const main = runs[0]; if (!main) return;
        const u = [Math.cos(main.angle), Math.sin(main.angle)], v = [-u[1], u[0]], on = (t, type, w, d) => items.push({ id: `${room.id}-${type}`, type, floor: f.index, room: room.id, c: add(add(main.c, u, t), v, 0.01), w, d, h: 0.9, angle: main.angle, solid: false, fixed: main.fixed, rides: true, made: true });
        const has = (t) => own.some((i) => i.type === t), L = main.w; let hob = null;
        if (!invent) return; if (!has('hob') && !has('range')) { hob = L > 1.7 ? -L * 0.22 : -L / 2 + 0.36; on(hob, 'hob', 0.58, 0.5); }
        if (!has('sink')) { const W = winPts.map((p) => dot(sub(p, main.c), u)).find((t) => Math.abs(t) < L / 2 - 0.4), s = W !== undefined && (hob === null || Math.abs(W - hob) > 0.7) ? W : L > 1.7 ? L * 0.24 : L / 2 - 0.36; on(s, 'sink', 0.56, 0.44); }
        for (const c of runs) {
          const back = add(c.c, [-Math.sin(c.angle), Math.cos(c.angle)], -c.d / 2 - 0.06), e = edges.find((q) => q.wall && segDistance(back, q.a, q.b).d < 0.2 && Math.abs(dot(q.d, [Math.cos(c.angle), Math.sin(c.angle)])) > 0.97);
          if (!e) continue; const t = dot(sub(c.c, e.a), e.d);
          const clash = put.some((p) => p.tall && hit(p.r, rect(c.c, c.w - 0.1, c.d - 0.1, c.angle)));
          if (!winOn(e, t - c.w / 2, t + c.w / 2) && !clash && !e.wall.openings.some((o) => o.type !== 'window' && Math.abs(dot(sub(o.at, e.a), e.d) - t) < c.w / 2 + o.width / 2)) { c.upper = true; if (c.fixed) c.madeUpper = true; if (c === main && hob !== null) { c.gap = hob; items.push({ id: `${room.id}-hood`, type: 'hood', floor: f.index, room: room.id, c: add(add(main.c, u, hob), v, -main.d / 2 + 0.24), w: 0.6, d: 0.45, h: 2.5, angle: main.angle, solid: false, fixed: main.fixed, rides: true, made: true }); } }
        }
      };
      const dining = (want = 6, light = true) => {
        if (own.some((i) => i.type === 'table')) return null;
        const cands = []; const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), rw = Math.max(...xs) - Math.min(...xs), rd = Math.max(...zs) - Math.min(...zs), main = edges.reduce((a, b) => (b.L > a.L ? b : a), edges[0]).angle;
        for (const [w, d, seats, round] of [[1.9, 0.92, 6], [1.45, 0.85, 4], [1.05, 1.05, 4, true], [0.8, 0.8, 2, true]]) {
          if (seats > want) continue; let best = null;
          for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs) - 0.5; x += 0.12) for (let z = Math.min(...zs) + 0.5; z < Math.max(...zs) - 0.5; z += 0.12) for (const a of round ? [0] : [main, main + Math.PI / 2]) {
            const r = rect([x, z], w + (round ? 1.1 : seats >= 6 && w < 1.75 ? 1 : 0.5), d + 1.15, a); if (!free(r)) continue;
            const s = Math.min(1.1, polyDistance([x, z], P)) * 0.7 - dist([x, z], room.spot) * 0.35 - nearWin([x, z]) * 0.06; if (!best || s > best.s) best = { s, c: [x, z], a };
          }
          if (best) { const t = place('table', best.c, w, d, 0.75, best.a, { seats, round: !!round, pad: 0.9 }); if (light) { mine.push({ id: `${room.id}-pendant`, type: 'pendant', over: true, floor: f.index, room: room.id, c: best.c, w: 0.5, d: 0.5, h: H, angle: 0, solid: false, high: true }); room.lit = true; } if (!round && seats >= 4 && area > 9 && T !== 'kitchen' && !small(room)) mine.push({ id: `${room.id}-rug${mine.length}`, type: 'rug', floor: f.index, room: room.id, c: best.c, w: w + 0.9, d: d + 1.2, h: 0.01, angle: best.a, solid: false }); return t; }
        }
        return null;
      };
      const small = (r) => r.area < 8;
      /** Seats round a rug in the open: used in front of a fireplace and in rooms too big for furniture along the walls. */
      const group = (at, a) => { // at: middle of the rug, a: angle of the sofa
        const u = [Math.cos(a), Math.sin(a)], v = [-u[1], u[0]], sofa = rect(add(at, v, -1.35), 2.2, 0.92, a); if (!free(sofa) || !free(rect(at, 2.2, 1.7, a))) return null;
        const it = place('sofa', sofa.c, 2.2, 0.92, 0.8, a); place('coffee', at, 1.1, 0.6, 0.4, a);
        for (const s of [1, -1]) { const c = add(add(at, u, s * 1.62), v, 0.25), b = a + (s > 0 ? Math.PI / 2 : -Math.PI / 2) + s * 0.3; if (free(rect(c, 0.8, 0.8, b))) place('armchair', c, 0.78, 0.8, 0.8, b); }
        const l = add(add(at, u, 1.4), v, -1.3); if (free(rect(l, 0.4, 0.4, 0))) place('lamp', l, 0.4, 0.4, 1.65, 0);
        mine.push({ id: `${room.id}-rug`, type: 'rug', floor: f.index, room: room.id, c: add(at, v, -0.25), w: 2.7, d: 1.9, h: 0.01, angle: a, solid: false }); return it;
      };
      const lounge = () => {
        if (own.some((i) => i.type === 'sofa' || i.type === 'armchair')) return null; // the plan shows the seats itself
        const fire = own.find((i) => i.type === 'fireplace');
        if (fire && area > 18) for (const far of [2.3, 2.6, 2, 1.8]) for (const side of [0, 0.4, -0.4, 0.8, -0.8]) { const q = [-Math.sin(fire.angle), Math.cos(fire.angle)], g = group(add(add(fire.c, q, far), [q[1], -q[0]], side), fire.angle + Math.PI); if (g) return g; }
        let best = null;
        for (const tvW of area > 14 ? [1.8, 1.5] : [1.4, 1.1]) {
          for (const sw of area > 15 ? [2.3, 1.9] : [1.9, 1.6]) for (const e of edges) {
            if (!e.wall || e.wall.kind === 'railing' || e.wall.kind === 'glass' || e.L < tvW) continue;
            for (let t0 = 0; t0 <= e.L - tvW + 1e-6; t0 += 0.15) {
              if (winOn(e, t0, t0 + tvW)) continue; const r = rect(add(add(e.a, e.d, t0 + tvW / 2), e.n, 0.22), tvW, 0.42, e.angle); if (!free(r)) continue;
              for (let far = 4.6; far >= 2.1; far -= 0.1) { // distance from the TV wall to the back of the sofa
                const c = add(add(e.a, e.d, t0 + tvW / 2), e.n, far - 0.46), s = rect(c, sw, 0.92, e.angle + Math.PI); if (!free(s)) continue;
                const back = polyDistance(add(c, e.n, 0.46), P), view = far - 1.3, tucked = back < 0.12, room2 = back > 0.8;
                if (!tucked && !room2) continue;
                const sc = (tucked ? 1.1 : 0.35) - Math.abs(view - 2.4) * 0.5 + middle(e, t0, t0 + tvW) * 0.7 + sw * 0.35 + tvW * 0.3 - (nearDoor(c) < 1.2 ? 0.4 : 0);
                if (!best || sc > best.sc) best = { sc, r, s, e, t0, sw, tvW, far, tucked };
              }
            }
          }
          if (best) break;
        }
        if (!best && area > 26) { let g = null; for (const e of edges) for (let x = 0.5; x < 1 && !g; x += 0.2) for (const far of [2.6, 3.2]) g = g || group(add(lerp(e.a, e.b, x), e.n, far), e.angle); if (g) return g; }
        if (!best) { const s = against('sofa', 1.7, 0.9, 0.8, { score: middle }) || against('armchair', 0.8, 0.82, 0.8, { score: middle }); if (s) { const e = s.edge; pic(e, (s.t0 + s.t1) / 2, 1.35, 0.9, 0.65, 1); } return s; }
        const { e, r, s, sw, tvW } = best, tv = place('tv', r.c, tvW, 0.42, 1.2, e.angle), sofa = place('sofa', s.c, sw, 0.92, 0.8, e.angle + Math.PI), gap = best.far - 0.92 - 0.42, mid = add(s.c, e.n, -(0.46 + Math.min(0.75, gap / 2)));
        const cd = gap > 1.7 ? 0.6 : 0.5; if (gap > 1.25) { const r2 = rect(mid, sw > 2 ? 1.1 : 0.8, cd, e.angle); if (free(r2)) place('coffee', mid, sw > 2 ? 1.1 : 0.75, sw > 2 ? cd : 0.75, 0.4, e.angle, { round: sw <= 2 }); }
        const rugC = add(s.c, e.n, -0.95), rw = sw + 0.5, rd = Math.min(2, gap + 0.4); let k = 1; while (k > 0.5 && !corners(rect(rugC, rw * k, rd * k, e.angle)).every((p) => inPolygon(p, P))) k -= 0.05;
        mine.push({ id: `${room.id}-rug`, type: 'rug', floor: f.index, room: room.id, c: rugC, w: rw * k, d: rd * k, h: 0.01, angle: e.angle, solid: false });
        // an armchair at the side, turned to the table
        for (const sd of nearWin(add(mid, e.d, 1.6)) < nearWin(add(mid, e.d, -1.6)) ? [1, -1] : [-1, 1]) { const c = add(add(mid, e.d, sd * (sw / 2 + 0.55)), e.n, -0.05), a = e.angle + (sd > 0 ? Math.PI / 2 : -Math.PI / 2) + sd * -0.25; if (free(rect(c, 0.8, 0.8, a))) { place('armchair', c, 0.78, 0.8, 0.8, a); break; } }
        for (const sd of [1, -1]) { const c = add(add(s.c, e.d, sd * (sw / 2 + 0.28)), e.n, 0.18); if (free(rect(c, 0.4, 0.4, 0))) { place('lamp', c, 0.4, 0.4, 1.65, 0); break; } }
        if (best.tucked) { const w = edges.find((q) => q.wall && dot(q.n, e.n) < -0.97 && segDistance(add(s.c, e.n, 0.5), q.a, q.b).d < 0.25); if (w) { const t = dot(sub(s.c, w.a), w.d); pic(w, t - 0.44, 1.25, 0.62, 0.84, 0); pic(w, t + 0.44, 1.25, 0.62, 0.84, 2); } }
        return sofa;
      };

      const T = room.type, bare = !own.some((i) => i.solid && !['wardrobe', 'shelf', 'fireplace'].includes(i.type));
      if (!loose) { /* the room stays as the plan shows it */ }
      else if (T === 'living' || T === 'living-kitchen' || T === 'room') {
        if (T === 'living-kitchen') kitchen(true);
        if (T !== 'room' || area > 7) lounge(); else if (area > 2) { against('bench', 1.1, 0.4, 0.5, { score: middle }); }
        const other = house.floors.some((g) => g.rooms.some((q) => q.type === 'dining'));
        if (T !== 'room' && ((T === 'living-kitchen' && !other) || area > 24)) dining(area > 22 ? 6 : 4);
        if (area > 13 && !own.some((i) => i.type === 'shelf')) { const s = against('shelf', 1.2, 0.3, 1.9, { front: 0.6, score: (e, a, b) => corner(e, a, b) }); if (s) put[put.length - 1].tall = true; }
        greenery(1.35); if (area > 16) greenery(0.8);
      } else if (T === 'dining') { dining(); against('sideboard', Math.min(1.6, area / 7), 0.42, 0.8, { score: middle, front: 0.1 }); const s = mine.find((i) => i.type === 'sideboard'); if (s) pic(s.edge, (s.t0 + s.t1) / 2, 1.25, 1, 0.7, 3); greenery(1.2); }
      else if (T === 'kitchen') { kitchen(false); if (area > 8.5) dining(area > 12 ? 4 : 2); if (area > 6) greenery(0.6); }
      else if (T === 'bedroom' || T === 'child') {
        const single = T === 'child' || area < 8.5, W = single ? 0.95 : area > 12 ? 1.7 : 1.5, D = single ? 2.0 : 2.1;
        let bed = own.find((i) => i.type === 'bed');
        if (!bed) for (const w of [W, 1.4, 0.95]) {
          if (w > W) continue;
          bed = against('bed', w, D, 0.6, { noWindow: true, side: 0, front: 0.5, score: (e, a, b, r) => (single ? corner(e, a, b) * 0.5 : middle(e, a, b) * 1.2 + (Math.min(a, e.L - b) > 0.5 ? 0.5 : 0)) + Math.min(2, nearDoor(r.c)) * 0.25 - (nearWin(r.c) < 0.8 ? 0.2 : 0), more: { single: w < 1.2 } })
            || against('bed', w, D, 0.6, { front: 0.2, score: (e, a, b, r) => corner(e, a, b) * 0.4 + Math.min(2, nearDoor(r.c)) * 0.25, more: { single: w < 1.2 } });
          if (bed) break;
        }
        if (bed?.edge) {
          const e = bed.edge;
          for (const [t, s] of [[bed.t0 - 0.27, -1], [bed.t1 + 0.27, 1]]) { const r = rect(add(add(e.a, e.d, t), e.n, 0.22), 0.44, 0.4, e.angle); if (free(r) && !(bed.single && mine.some((i) => i.type === 'nightstand'))) place('nightstand', r.c, 0.44, 0.4, 0.8, e.angle); }
          const rc = add(bed.c, e.n, 0.45); let k = 1; while (k > 0.45 && !corners(rect(rc, (bed.w + 1.2) * k, 1.9 * k, e.angle)).every((p) => inPolygon(p, P))) k -= 0.05;
          mine.push({ id: `${room.id}-rug`, type: 'rug', floor: f.index, room: room.id, c: rc, w: (bed.w + 1.2) * k, d: 1.9 * k, h: 0.01, angle: e.angle, solid: false, tone: 1 });
          pic(e, (bed.t0 + bed.t1) / 2, 1.35, single ? 0.6 : 1.1, single ? 0.8 : 0.72, T === 'child' ? 2 : 1);
        }
        if (!own.some((i) => i.type === 'wardrobe')) for (const w of [2, 1.5, 1]) if (against('wardrobe', w, 0.6, 2.2, { front: 0.6, score: (e, a, b, r) => corner(e, a, b) - (nearWin(r.c) < 1 ? 0.3 : 0) })) { put[put.length - 1].tall = true; break; }
        if (T === 'child' || area > 13) against('desk', 1.15, 0.58, 0.75, { front: 0.75, score: (e, a, b, r) => (winOn(e, a, b) ? 0.8 : 0) - nearWin(r.c) * 0.15 + corner(e, a, b) * 0.2 });
        if (T === 'child' && !own.some((i) => i.type === 'shelf')) { if (against('shelf', 0.8, 0.28, 1.4, { front: 0.4, score: corner })) put[put.length - 1].tall = true; }
        if (area > 10) greenery(1.0);
      } else if (T === 'office') { against('desk', 1.4, 0.65, 0.75, { front: 0.8, score: (e, a, b, r) => (winOn(e, a, b) ? 0.8 : 0) + middle(e, a, b) }); if (against('shelf', 1.2, 0.3, 2, { front: 0.5, score: corner })) put[put.length - 1].tall = true; if (area > 8) against('armchair', 0.78, 0.8, 0.8, { score: corner }); greenery(1.2); }
      else if (T === 'bath' || T === 'wc') {
        const has = (t) => !invent || own.some((i) => i.type === t);
        if (T === 'bath' && !has('bath') && !has('shower')) against('bath', 1.7, 0.75, 0.55, { score: corner }) || against('bath', 1.5, 0.7, 0.55, { score: corner }) || against('shower', 0.9, 0.9, 2.1, { score: corner }) || against('shower', 0.8, 0.8, 2.1, { score: corner });
        if (T === 'wc' && area > 2.2 && !has('shower') && !has('bath')) against('shower', 0.85, 0.85, 2.1, { score: corner });
        if (!has('toilet')) against('toilet', 0.4, 0.66, 0.8, { side: 0.12, front: 0.35, score: (e, a, b, r) => Math.min(1.2, nearDoor(r.c)) }) || against('toilet', 0.4, 0.62, 0.8, { score: (e, a, b, r) => Math.min(1.2, nearDoor(r.c)) });
        if (!has('basin')) for (const w of [0.9, 0.6, 0.45]) if (against('basin', w, w > 0.5 ? 0.46 : 0.34, 0.86, { noWindow: true, front: 0.35, score: middle }) || against('basin', w, w > 0.5 ? 0.44 : 0.3, 0.86, { score: middle })) break;
      } else if (T === 'hall') {
        const long = edges.reduce((a, b) => (b.L > a.L ? b : a), edges[0]);
        if (area > 4) { if (!own.some((i) => i.type === 'wardrobe')) against('console', 1, 0.3, 0.82, { noWindow: true, front: 0.7, score: middle }); }
        if (house.floors[0] === f && area > 2) { const c = against('coats', 0.85, 0.14, 1.75, { front: 0.7, score: (e, a, b, r) => -nearDoor(r.c), more: { solid: false, high: true } }); }
        if (area > 7) greenery(1.1);
        const e = edges.filter((q) => q.wall).sort((a, b) => b.L - a.L)[1]; if (e && e.L > 1.6) pic(e, e.L * 0.5, 1.3, 0.55, 0.75, 3);
      } else if (T === 'laundry') { if (invent) { against('washer', 0.6, 0.6, 0.85, { score: corner }); against('washer', 0.6, 0.6, 0.85, { score: corner }); against('counter', 1.2, 0.6, 0.9, { score: corner }); } }
      else if (T === 'storage' || T === 'closet' || T === 'garage') { if (area > 0.8) for (const w of [1.6, 1.2, 0.8]) if (against('shelf', Math.min(w, 1.6), 0.35, 2, { score: middle, overDoor: false })) break; }
      else if (['terrace', 'balcony', 'deck', 'porch', 'patio'].includes(T)) {
        const l = against('lounger', 0.72, 0.85, 0.8, { open: false, score: (e, a, b, r) => middle(e, a, b) + Math.min(1.5, nearDoor(r.c)) * 0.3 }); if (l) { const u = [Math.cos(l.angle), Math.sin(l.angle)]; for (const s of [1, -1]) { const c = add(l.c, u, s * 0.68), c2 = add(l.c, u, s * 1.36); if (free(rect(c2, 0.72, 0.85, l.angle)) && free(rect(c, 0.42, 0.42, l.angle))) { place('stool', c, 0.42, 0.42, 0.5, l.angle); place('lounger', c2, 0.72, 0.85, 0.8, l.angle); break; } } }
        greenery(0.9); greenery(0.6);
      }
      if (!OUTDOOR.has(T) && area > 1.2 && !room.lit) mine.push({ id: `${room.id}-light`, type: ['living', 'bedroom', 'hall', 'living-kitchen', 'room'].includes(T) && area > 9 && T !== 'hall' ? 'pendant' : 'ceiling', floor: f.index, room: room.id, c: lampSpot, w: 0.4, d: 0.4, h: H, angle: 0, solid: false, high: true, base: true });
      if (!OUTDOOR.has(T) && area > 22) { // one lamp does not light a big room
        const lamps = mine.filter((i) => i.type === 'pendant' || i.type === 'ceiling').map((i) => i.c), xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), spots = [];
        for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.4) for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.4) if (inPolygon([x, z], P) && polyDistance([x, z], P) > 1.1) spots.push([x, z]);
        for (let n = Math.min(6, Math.round(area / 13)); n > 1 && spots.length; n--) { let b = null; for (const p of spots) { const s = Math.min(3.4, ...lamps.map((l) => dist(l, p))) + Math.min(1.8, polyDistance(p, P)) * 0.5; if (!b || s > b.s) b = { s, p }; } if (Math.min(...lamps.map((l) => dist(l, b.p))) < 1.8) break; lamps.push(b.p); mine.push({ id: `${room.id}-light${n}`, type: 'ceiling', floor: f.index, room: room.id, c: b.p, w: 0.4, d: 0.4, h: H, angle: 0, solid: false, high: true, base: true }); }
      }
      // curtains beside the windows of rooms people sit or sleep in, where the wall leaves space
      if (loose && ['living', 'living-kitchen', 'bedroom', 'child', 'dining', 'office'].includes(T)) for (const { o, w } of wins) if (o.sides.includes(room.id) && w.kind !== 'glass' && f.rooms.filter((r) => o.sides.includes(r.id)).length < 2 && o.width > 0.6) {
        const e = edges.find((q) => q.wall === w && Math.abs(dot(sub(o.at, q.a), q.n)) < w.t && dot(sub(o.at, q.a), q.d) > 0 && dot(sub(o.at, q.a), q.d) < q.L); if (!e) continue;
        const t = dot(sub(o.at, e.a), e.d), cw = Math.min(0.42, o.width * 0.24), top = Math.min(H - 0.04, o.y1 + 0.22), low = put.some((p) => hit(p.r, rect(add(add(e.a, e.d, t), e.n, 0.1), o.width + 2 * cw, 0.16, e.angle))) ? Math.max(0.95, o.y0 - 0.15) : 0.02; let n = 0;
        for (const s of [-1, 1]) { const x = t + s * (o.width / 2 + cw / 2 - 0.05); if (x - cw / 2 < 0.01 || x + cw / 2 > e.L - 0.01) continue; if (e.wall.openings.some((q) => q !== o && Math.abs(dot(sub(q.at, e.a), e.d) - x) < q.width / 2 + cw / 2)) continue; if (put.some((p) => p.tall && hit(p.r, rect(add(add(e.a, e.d, x), e.n, 0.08), cw, 0.12, e.angle)))) continue; n++; mine.push({ id: `${o.id}-curtain${s}`, type: 'curtain', floor: f.index, room: room.id, c: add(add(e.a, e.d, x), e.n, 0.08), w: cw, d: 0.08, h: top - low, y0: low, angle: e.angle, solid: false, high: true }); }
        if (n) mine.push({ id: `${o.id}-rod`, type: 'rod', floor: f.index, room: room.id, c: add(add(e.a, e.d, t), e.n, 0.08), w: Math.min(o.width + cw * 1.6, 2 * Math.min(t, e.L - t) - 0.02), d: 0.03, h: top + 0.03, angle: e.angle, solid: false, high: true });
      }
      if (loose) dressWalls();
      for (const i of mine) { delete i.edge; delete i.t0; delete i.t1; delete i.pad; items.push(i); }
    }
  }
  // Nothing may cut a room off or leave only a sliver of it to stand in.
  const dropped = [];
  const share = (w) => { const D = w.nav.flood(w.start.floor, w.nav.near(w.start.p, w.start.floor, 0.9)).D, m = new Map(); for (const f of house.floors) for (const r of f.rooms) { let n = 0; for (let k = 0; k < D[f.index].length; k++) if (D[f.index][k] < Infinity && inPolygon(w.nav.cellPoint(k), r.clear)) n++; m.set(f.index + '/' + r.id, n * 0.01); } return m; };
  const empty = checkWalk(house, items.filter((i) => i.fixed && !i.rides)); if (!empty.reach) return { items, dropped };
  const base = share(empty);
  for (let turn = 0; turn < 40; turn++) {
    const w = checkWalk(house, items.map((i) => (i.type === 'table' ? { ...i, w: i.w + 0.35, d: i.d + 0.35 } : i)));
    let bad = null;
    if (!w.reach) bad = house.floors[0].rooms.find((r) => empty.reach[`0/${r.id}`]) && 'start';
    const now = w.reach ? share(w) : null;
    if (!bad) for (const f of house.floors) for (const r of f.rooms) { const k = f.index + '/' + r.id; if (empty.reach[k] && (!w.reach[k] || now.get(k) < Math.min(0.6, base.get(k) * 0.12))) { bad = bad || { f, r }; } }
    if (!bad) break;
    // take out the largest thing we placed ourselves in the room that is cut off, or beside it
    const pool = items.filter((i) => i.solid && !i.fixed && (bad === 'start' || (i.floor === bad.f.index && (i.room === bad.r.id || dist(i.c, bad.r.spot) < 4)))).sort((a, b) => (bad !== 'start') * ((b.room === bad.r?.id) - (a.room === bad.r?.id)) || b.w * b.d - a.w * a.d);
    if (!pool.length) break;
    const gone = pool[0]; items.splice(items.indexOf(gone), 1); dropped.push(gone);
    if (gone.type === 'table') for (const t of ['rug', 'pendant']) { const i = items.findIndex((x) => x.type === t && x.room === gone.room && x.floor === gone.floor && dist(x.c, gone.c) < 0.05); if (i >= 0) t === 'rug' ? items.splice(i, 1) : (items[i] = { ...items[i], over: false }); }
  }
  return { items, dropped };
}
