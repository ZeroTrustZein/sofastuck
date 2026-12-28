# style.json

```json
{
  "plan": "plan.json",
  "styles": ["japanese-calm", "dark-and-moody", { "id": "sea", "name": "By the sea", "from": "…", "base": "warm-modern" }],
  "edits": [{ "room": "bedroom2", "do": "add", "piece": "desk", "where": "window" }]
}
```

| Key | Meaning |
| --- | --- |
| `plan` | Path of the plan, seen from this file. It is never changed |
| `styles` | 1 to 8 styles: an id of a built-in style, or a description. The page opens in the first |
| `edits` | Changes to rooms, done in this order, the same in every style |

Built-in ids: `warm-modern`, `japanese-calm`, `nineteen-seventies`, `dark-and-moody`, `bright-scandinavian`. Lengths are texts with a unit: `"95 cm"`, `"37 in"`.

## Changes to rooms

| `do` | Needs | May have |
| --- | --- | --- |
| `add` | `room`, `piece` | `size`, `where`, `replaces` |
| `remove` | `room`, `item` | |
| `swap` | `room`, `item`, `piece` | `size`, `where` |
| `move` | `room`, `item`, and `to` or `by` | |

- `room` is the room's id. `item` is what stands there now: a name like `"wardrobe"`, or its id from `rooms`.
- `replaces`: what goes out for it: a kind such as `"sofa"`, an id, a list of them, or `"all furniture"`. This is the one step for "put my sofa where the drawn one is", also when the plan draws it as built in. It means the same in `ask.json` of the skill `will-it-fit`.
- `swap`, `remove` and `move` work on example furniture and on drawn furniture marked `"loose": true` in plan.json. Other drawn things stay.
- `piece` is a name from the command `pieces`.
- `size`: `{ "width": "120 cm", "depth": "60 cm", "height": "75 cm" }`, any of the three.
- `where` and `to`: `window`, `corner`, `middle` (of a wall) or `free` (away from the walls).
- `by`: `{ "left": "40 cm" }`, with `left`, `right`, `up`, `down` as seen on the drawing.
- `note` is free text, for example the wish in the person's own words.

## An own style

Only `id`, `name`, `from` and what differs from `base` are needed. The files in `styles/` are complete examples in the same format.

| Key | Meaning |
| --- | --- |
| `name`, `line` | Text on the button (28 letters at most), and one short line under the title |
| `from` | The sentence, or what is seen in the photo |
| `base` | Built-in style to start from. Pick the one with the closest furniture |
| `colours` | `outside`, `wall_tops`, `trim`, `doors`, `front_door`, `ceiling`, `wood`, `dark_wood`, `metal`, `cabinets`, `kitchen`, `worktop`, `splash`, `bath`, `bath_cabinet`, `curtains`, `leather`, `lacquer`, `linen`, `duvet`, `pots`, `towels`, `towels_2`, `lamps`, `lamp_shades`, `leaves`, `leaves_2`, `stairs`, `rail`, and `books` (five colours) |
| `textiles` | Sets of `main`, `accent`, `second`. Rooms take turns, so give 2 to 4 that go together |
| `floors` | `default` and room types. Patterns: `boards`, `herringbone`, `parquet`, `tatami`, `carpet`, `tiles`, `checks`, `pebbles` |
| `walls` | `default` and room types. Patterns: `plain`, `planks`, `posts`, `frames`, `stripes`, `rings`, `leaves`, `tiles`. `low` is a lower part with its own `height` |
| `rugs` | One or two, each with three colours: `diamonds`, `stripes`, `lines`, `rings`, `border`, `persian`, `plain` |
| `art` | Four colours: `shapes`, `ink`, `rings`, `portraits`, `lines`, `sea`, `plain` |
| `light` | `day`: tint of the light. `strength`: 0.65 (dim) to 1.25 (very bright) |
| `makes` | Shape of the furniture, see below |
| `extras` | Signature pieces: `piece`, `rooms` (room types, best first), `most`, `where` |

A surface has a `pattern` and a `colour`. `checks`, `stripes`, `rings`, `leaves` and `posts` also need `second`; `rings` and `leaves` take a `third`. `size` is the width of a board, tile or square. If you give a new `default` for floors or walls, the base's rooms are dropped, except its bathroom and kitchen floor.

| `makes` | Choices besides `usual` |
| --- | --- |
| `sofa` | `low`, `blocks`, `buttoned`, `frame` |
| `armchair` | `floor`, `ball`, `club`, `shell` |
| `coffee` | `low`, `tulip`, `drum`, `pair` |
| `bed` | `platform`, `round`, `tall`, `spindle` |
| `table` | `low`, `tulip`, `heavy`, `plain` |
| `lamp` | `paper`, `arc`, `brass`, `tripod` |
| `pendant` | `paper`, `dome`, `chandelier`, `layers` |
| `ceiling` | `paper`, `globe` |
| `nightstand` | `low`, `globe`, `stool` |
| `curtain` | `panels`, `heavy` |
| `rod` | `none` |
| `rug` | `round` |
| `plant` | `tidy`, `big`, `olive` |
| `wardrobe` | `grid`, `slats`, `panelled` |
| `shelf` | `open`, `ladder` |
| `art` | `scroll`, `sun`, `gilt`, `pale` |
| `stool` | `cushion` |

Colours look lighter in the sun than in the file. For a facade or a leather sofa, go one step darker than you think.
