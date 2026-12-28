# plan.json, version 1

One file describes the home. Every other skill in this set reads the same file, so keep to it exactly.

**A key that is not in this guide is an error**, so nothing you write is silently ignored. Use `note` anywhere for a remark.

**Two rules.** Anything you can see on the picture (positions, wall thickness, door width) is in picture units, normally pixels. Anything you cannot see on a plan (heights) is in metres.

```json
{
 "version": 1,
 "title": "Two-room flat",
 "image": "plan.png",
 "units": "px",
 "scale": { "source": "printed-dimensions", "references": [
  { "label": "overall width", "a": [100, 60], "b": [900, 60], "length": "8.00 m" },
  { "label": "overall depth", "a": [60, 100], "b": [60, 600], "length": "5.00 m" } ] },
 "heights": { "ceiling": 2.7 },
 "floors": [ {
  "id": "ground", "name": "Ground floor",
  "points": { "A": [110, 110], "B": [890, 110], "C": [890, 590], "D": [110, 590], "E": [500, 110], "F": [500, 590] },
  "walls": [
   { "id": "w1", "a": "A", "b": "B", "thickness": 20, "kind": "outer" },
   { "id": "w2", "a": "B", "b": "C", "thickness": 20, "kind": "outer" },
   { "id": "w3", "a": "C", "b": "D", "thickness": 20, "kind": "outer" },
   { "id": "w4", "a": "D", "b": "A", "thickness": 20, "kind": "outer" },
   { "id": "w5", "a": "E", "b": "F", "thickness": 10, "kind": "inner" } ],
  "openings": [
   { "id": "front", "type": "door", "wall": "w3", "at": [200, 590], "width": 90, "hinge": [155, 590], "opens_into": "living", "entrance": true },
   { "id": "d1", "type": "door", "wall": "w5", "at": [500, 400], "width": 80, "hinge": [500, 360], "opens_into": "bed" },
   { "id": "win1", "type": "window", "wall": "w1", "at": [300, 110], "width": 160 },
   { "id": "win2", "type": "window", "wall": "w1", "at": [700, 110], "width": 160 } ],
  "rooms": [
   { "id": "living", "name": "Living room", "type": "living", "polygon": ["A", "E", "F", "D"], "printed": { "size": ["3.75 m", "4.60 m"] } },
   { "id": "bed", "name": "Bedroom", "type": "bedroom", "polygon": ["E", "B", "C", "F"], "printed": { "area": "17.5 m2" } } ],
  "fixed": [ { "type": "counter", "box": [125, 125, 185, 380] } ]
 } ],
 "assumptions": ["Ceiling height 2.7 m, not shown on the plan"],
 "unsure": []
}
```

## Top level

| Field | Meaning |
| --- | --- |
| `version` | Always `1`. |
| `title` | Shown on the page. |
| `image` | The picture, relative to plan.json. A floor can have its own `image`. |
| `units` | `px` for a picture. `m`, `cm`, `mm`, `ft` or `in` when you write real sizes and have no picture; then leave `scale` out. |
| `scale.source` | `printed-dimensions`, `scale-bar`, `given-by-user` or `door-width`. |
| `scale.references` | Lengths measured on the picture: `a` and `b` in pixels, `length` as printed (`"36'-0\""`, `"3.45 m"`, `"345 cm"`). The code works out the scale and reports how well they agree. |
| `heights` | Metres: `ceiling` (2.7), `door` (2.1), `sill` (0.9), `head` (2.1, top of windows). Defaults in brackets. |
| `assumptions` | Plain sentences for everything guessed. Shown on the page. |
| `unsure` | Plain sentences for what the picture leaves open. Shown on the page. |

## Floors

List them from the bottom up. With more than one floor, each needs `align`: a point on its own drawing that sits at the same spot in the building (the same outer corner, or the same corner of the stairs).

**`points`** names positions. Any place that takes `[x, y]` also takes a name. Use names for wall corners: when a corner moves, everything on it follows.

**`walls`** are centre lines from `a` to `b` with a full `thickness`. `kind`: `outer`, `inner`, `glass` (floor-to-ceiling glazing) or `railing` (1 m high). Walls that meet share a point, or one ends on the other. A long wall with rooms on both sides stays one wall; do not cut it at every junction. A curved wall is a chain of short straight ones. `free_end: true` marks an end that really stands free, on any kind of wall: a short screen wall, or the side wall of a porch. `height` in metres for a low wall.

**`openings`** always sit in a wall: `id`, `type`, `wall`, `at` (middle of the gap), `width`.

- `door`: `hinge` is the end of the gap where the leaf turns, `opens_into` the room the leaf swings into (or `"outside"`). `style`: `hinged` (default), `double`, `sliding`, `folding`. `glazed: true` for a glass door. `entrance: true` on the front door.
- A `double` door has two equal leaves unless you say otherwise. If the plan shows one wide and one narrow leaf, add `main_leaf`: the width of the wider one, in the same units as `width`. `hinge` is then the end where the wider leaf hangs. This matters: people often open only one leaf, and `will-it-fit` works out both cases.
- `window`: `sill` and `head` in metres when they differ from the defaults. A window to the floor has `sill: 0`.
- `passage`: a gap without a door. `head` if the opening is lower than about 2.3 m.

**`rooms`**: `polygon` follows the wall **centre lines**, so it reuses the wall points and rooms share edges. The code takes the wall thickness off for you. Where two spaces flow into each other without a wall, let both polygons share that edge. `type` picks floor, wall colour and furniture:
`living`, `dining`, `kitchen`, `living-kitchen`, `bedroom`, `child`, `office`, `hall`, `bath`, `wc`, `laundry`, `storage`, `closet`, `garage`, `room`, and outdoors `terrace`, `balcony`, `deck`, `porch`, `garden`, `patio`.
`add`: what the tool may put in the room by itself, see below.
`printed`: what the plan prints for the room, `size` as two lengths or `area`. The check compares it with the model. When a printed size belongs to one part of an open space, such as the dining end of a living room, keep the space one room and add the part: `"printed": { "parts": [{ "name": "Dining", "box": [left, top, right, bottom], "size": ["3.0 m", "2.4 m"] }] }`. The `box` is where that part lies on the picture. It is only used for the check.

**`fixed`** is everything the plan draws inside the rooms: built-in things, stairs, and furniture if it is shown.

- `box` is `[left, top, right, bottom]` in picture units. For an item that is not square to the page, give the box as it would be **before turning**, and `angle` in degrees, clockwise. The box turns about its middle, which stays where it is.
- An item turns its back to the nearest wall by itself, whatever the shape of the box. If the plan shows something else, say `faces`: `up`, `down`, `left` or `right` on the picture. That is the side you sit down from, open, or stand in front of; for a bed it is the foot end. With an `angle`, `faces` is meant before turning too.
- `height` in metres, if you know it.
- `loose: true` for drawn furniture that can be carried out: sofas, chairs, tables, beds, desks, wardrobes and shelves that stand free. Estate agents draw these to show the size of a room, so **mark them loose unless you know they are built in**. Without it the thing counts as built in, and the other skills work around it. Leave it off for kitchen units, fitted closets, and everything with a water pipe.

| Type | What appears |
| --- | --- |
| `counter` | Kitchen units 0.9 m high. Draw a whole run as one or more boxes, then put `sink` and `hob` on top of them. |
| `range`, `fridge`, `washer` | Free-standing appliances |
| `toilet`, `basin`, `bath`, `shower` | Bathroom fixtures |
| `closet` | Wardrobe to 2.2 m |
| `shelves` | Bookcase to 2 m. One that stands in the room gets books on both sides. |
| `fireplace`, `bench`, `column` | As named |
| `table` | **Dining table with chairs** |
| `coffee-table` | Low table without chairs |
| `sofa`, `armchair`, `bed`, `desk` | As named |
| `block` | Any other solid thing: a plain cabinet, `height` 0.9 unless you say so |
| `stairs` | See below |

### Stairs

`{ "type": "stairs", "path": [[467, 574], [467, 372]], "width": 55, "to_floor": "second" }`

- `path` runs along the middle of the flight **from the bottom step to the top step**. The "UP" arrow on a plan normally points the same way; if it does not, see reading-plans.md. Add a point in the middle of every turn; a stair that doubles back has two, one flight width apart.
- `turn`: `landing` (default, a flat square) or `winders` (three wedge steps in each turn, drawn as slanted lines).
- `to_floor` is the id of the floor it leads to. Draw the stair on the lower floor only; the hole above is cut for you.
- Leave `to_floor` out when that floor is not in the plan. The stair is then drawn and climbs out of view, but nobody can walk up.
- `steps` if the plan prints or shows the number.
- A stair that only goes down, to a cellar that is not in the plan, cannot be shown yet. Leave it out and say so in `unsure`.

**Steps outside an entrance** cannot be shown either: the ground is always level with the lowest floor. Leave them out, end the porch at the first step line, also when the printed depth includes the steps, and say so in `unsure`.

## What the tool adds by itself

Furniture is there to give a feeling of size. Fixtures are different, because people take them for part of the plan. So **where the plan draws any fixture in a room, only the drawn ones appear**. Where it draws none, the usual ones are added, listed by `build` and named on the page under "Not on the plan".

| `type` | Fixtures, if the room has none drawn | Furniture |
| --- | --- | --- |
| `living`, `living-kitchen` | kitchen units (`living-kitchen` only) | sofa, armchair, coffee table, TV unit, rug, lamp, bookcase, plants; a dining table in a large room |
| `dining` | | table with chairs, sideboard, rug, plant |
| `kitchen` | units, sink, hob, extractor, fridge | table from 8.5 m2, plant |
| `bedroom`, `child` | | bed, bedside tables, wardrobe, rug, picture; a desk from 13 m2 or in `child` |
| `office` | | desk, bookcase, armchair |
| `bath` | bathtub or shower, toilet, basin | |
| `wc` | toilet, basin, a shower from 2.2 m2 | |
| `laundry` | two washers, a counter | |
| `hall` | | console, coat rail, plant, picture |
| `storage`, `closet`, `garage` | | shelves |
| `terrace`, `balcony`, `deck`, `porch`, `patio` | | chairs, plants |
| `room`, `garden` | | a sofa or bench in `room` |

A drawn sofa, armchair, table, bed, wardrobe or bookcase is never doubled, so leave `add` out when the plan shows some furniture: the tool only fills in what is missing. Every room keeps a ceiling lamp for the evening view.

`add` on a room changes this:

| `add` | Meaning |
| --- | --- |
| `usual` | As above. Same as leaving it out. |
| `nothing` | Only what the plan draws. Use it when the person wants to see the room empty, not because some furniture is drawn. |
| `furniture` | Furniture, but never a fixture |
| `all` | Also completes the fixtures of a room that has some drawn. They are still listed as not on the plan. |
