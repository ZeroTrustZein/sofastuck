import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPlan } from '../skills/floorplan-to-3d/scripts/lib/check.mjs';
import { sample, changed, twoFloors } from './helpers.mjs';

const errors = (p) => checkPlan(p).errors, has = (p, re) => { const e = errors(p); assert.ok(e.some((x) => re.test(x)), `expected ${re}, got: ${e.join(' | ') || 'no errors'}`); };

test('the example in the format guide passes', () => { assert.deepEqual(errors(sample()), []); });
test('two floors with a stair pass, and the upper floor is reached on foot', () => { assert.deepEqual(errors(twoFloors()), []); });

test('a wall that stops short is a gap', () => has(changed((f) => { f.points.F = [500, 570]; f.rooms.forEach((r) => { r.polygon = r.polygon.map((p) => (p === 'F' ? [500, 590] : p)); }); }), /gap: wall w5 end b/));
test('an outer wall that joins nothing is a gap', () => has(changed((f) => { f.walls[1].b = [890, 400]; }), /gap|not closed/));
test('a door beside its wall is caught', () => has(changed((f) => { f.openings[1].at = [560, 400]; }), /door d1 is not on its wall/));
test('a door running past the end of its wall is caught', () => has(changed((f) => { f.openings[0].at = [125, 590]; f.openings[0].hinge = [80, 590]; }), /door front sticks out past the end/));
test('two openings on top of each other are caught', () => has(changed((f) => { f.openings[3].at = [380, 110]; }), /win2 overlaps window win1/));
test('a door that swings into a room it does not touch is caught', () => has(changed((f) => { f.openings[0].opens_into = 'bed'; }), /opens_into is not one of the rooms/));
test('a room without a wall on one side is not closed', () => has(changed((f) => { f.walls.pop(); f.openings.splice(1, 1); f.rooms.pop(); }), /not closed/));
test('overlapping rooms are caught', () => has(changed((f) => { f.rooms[1].polygon = [[400, 110], 'B', 'C', [400, 590]]; }), /overlap by/));
test('a room without a door cannot be reached', () => has(changed((f) => { f.openings.splice(1, 1); }), /bed.*cannot be reached/));
test('a printed size that does not match the model is an error', () => has(changed((f) => { f.rooms[0].printed.size = ['3.75 m', '6.00 m']; }), /printed 6\.00 m/));
test('a printed area that does not match the model is an error', () => has(changed((f) => { f.rooms[1].printed.area = '30 m2'; }), /printed 30 m2/));
test('references that disagree are an error', () => has(changed((f, p) => { p.scale.references[1].length = '7.00 m'; }), /references disagree/));
test('a guessed scale must be written down as an assumption', () => has(changed((f, p) => { p.scale.source = 'door-width'; p.assumptions = []; }), /guessed from door widths/));
test('a missing front door is an error', () => has(changed((f) => { delete f.openings[0].entrance; }), /front door/));
test('an unknown point name is an error', () => has(changed((f) => { f.walls[0].a = 'Z'; }), /point "Z"/));
test('two floors without align are an error', () => { const p = twoFloors(); delete p.floors[1].align; has(p, /align/); });
test('an upper floor without a stair cannot be reached', () => { const p = twoFloors(); p.floors[0].fixed = []; has(p, /up.*cannot be reached|cannot be reached/); });
