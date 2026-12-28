# ask.json

```json
{
  "plan": "plan.json",
  "room": "living",
  "item": {
    "name": "Three-seat sofa",
    "kind": "sofa",
    "width": "210 cm", "depth": "88 cm", "height": "82 cm",
    "source": "shop page the person sent",
    "variants": [{ "name": "legs off", "height": "70 cm" }]
  },
  "measured": { "doors": { "d-living": { "width": "76 cm" } } }
}
```

Lengths are text with a unit: `"210 cm"`, `"2.1 m"`, `"83 in"`, `"6'11\""`. A key that is not listed here is an error.

| Key | Meaning |
| --- | --- |
| `plan` | Path of the plan, seen from this file |
| `room` | `id` of the room it should stand in. `rooms plan.json` lists them. |
| `replaces` | Drawn furniture that goes out when the item comes in: a kind such as `"sofa"`, an id, a list of them, or `"all furniture"`. Use it for "my sofa instead of the one on the plan". The skill `furnish` takes the same key. |
| `from` | `id` of the outside door to use. Left out: the entrance, and the other outside doors only if the entrance is hopeless. |
| `measured` | What someone measured with a tape. It replaces the plan's size and removes its error at that spot. `doors`: clear `width` between the frames and clear `height`, by door id; for a double door `width` is with both leaves open and `one_leaf` with only the wider one open. `ceilings`: height by floor id. `stairs`: clear `width` by stair id. |

**`item`**

| Key | Meaning |
| --- | --- |
| `name` | What the person calls it: `"Three-seat sofa"` or `"Your sofa"`. It becomes the title of the page and the question in a clip. |
| `kind` | How it looks on the page: `sofa`, `armchair`, `bed`, `mattress`, `wardrobe`, `bookcase`, `desk`, `table`, `chest`, `sideboard`, `fridge`, `washer`, `piano`, `box` |
| `width`, `depth`, `height` | As it stands in the room. Width runs along the wall, depth comes away from it. All three are needed. |
| `source` | Where the sizes come from. Needed. |
| `variants` | Other sizes it can have on the way: legs off, taken apart, unpacked. Give only the sizes that change. The first form that passes is used. |
| `upright` | `true` for things that must not be tilted or laid down, such as a fridge |
| `free` | `true` to let it stand free in the room, `false` to keep it at a wall. Tables stand free unless you say so. |

## What is worked out

The item is a box. An L-shaped sofa is not: ask for the sizes of its parts and check each part.

**In the room.** Against each wall and, for tables, free in the room. It stays clear of door swings, of the space in front of every opening, of windows with a sill lower than the item, and of everything the plan draws as built in. A person must still get past it to every door (40 cm). That decides yes or no, and `furnish` uses the same rule. Room to walk in comfort (60 cm) and room in front of the item (50 cm) are told as a note and never turn a yes into a no. Furniture drawn with `"loose": true` does not turn a yes into a no either: the answer says whether it can stay.

**On the way.** Carried flat and turned, laid on its side, tilted along its length, stood on its end, and taken up a straight stair along the flight. Every point of the way is checked in 3D against walls, door frames, door heads, ceilings, steps and railings.

**Not covered.** Lifting it over a railing or low furniture, twisting it in two directions at once, stairs with a landing or winders (the answer is then "too close to call"), windows and balconies, soft things that bend, handrails and skirting boards. Doors count as wide open or lifted off their hinges.

**Double doors.** Both cases are worked out. If it only goes through with both leaves open, the answer is "Yes, with both doors open", and it names the door and the width of one leaf. Unequal leaves are written in plan.json as `main_leaf`.
