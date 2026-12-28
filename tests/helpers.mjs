import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const skill = path.join(root, 'skills/floorplan-to-3d');
/** The example printed in the format guide. Using it here also proves that the guide is right. */
export function sample() {
  const text = fs.readFileSync(path.join(skill, 'references/plan-format.md'), 'utf8');
  const plan = JSON.parse(text.match(/```json\n([\s\S]*?)```/)[1]);
  return plan;
}
/** The sample with one thing changed. */
export const changed = (fn) => { const p = sample(); fn(p.floors[0], p); return p; };
/** Two storeys, 6 x 8 m, in metres, with a straight stair along the left wall. */
export function twoFloors() {
  const box = (id, extra) => ({
    id, name: id, align: [0, 0], points: { A: [0, 0], B: [6, 0], C: [6, 8], D: [0, 8] },
    walls: [['n', 'A', 'B'], ['e', 'B', 'C'], ['s', 'C', 'D'], ['w', 'D', 'A']].map(([i, a, b]) => ({ id: i, a, b, thickness: 0.2, kind: 'outer' })),
    openings: [], rooms: [{ id: 'main', name: 'Main', type: 'hall', polygon: ['A', 'B', 'C', 'D'] }], fixed: [], ...extra,
  });
  return { version: 1, title: 'Two floors', units: 'm', floors: [
    box('low', { openings: [{ id: 'front', type: 'door', wall: 's', at: [4, 8], width: 1, hinge: [3.5, 8], opens_into: 'main', entrance: true }], fixed: [{ type: 'stairs', path: [[0.6, 6.5], [0.6, 2.5]], width: 0.9, to_floor: 'up' }] }),
    box('up')], assumptions: [], unsure: [] };
}
