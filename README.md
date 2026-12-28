# sofastuck

**Will it fit?** Give your AI assistant a floor plan and the size of your sofa. It tells you whether the sofa stands in the room and whether you can get it in, and shows it being carried there.

![A blue sofa is carried through the front door and the hall, turns red and stops at the living room door: 15.3 cm too tight](examples/screenshots/0-sofa-stuck-clip.webp)

The same plan also becomes a home you can walk through, in one HTML file that works offline.

![Walls rise from a 1921 blueprint, then the camera drops into the kitchen and walks to the living room](examples/screenshots/0-blueprint-house-clip.webp)

There are four skills. `floorplan-to-3d` reads the plan; the other three start from what it makes.

| Skill | You say | You get |
| --- | --- | --- |
| `will-it-fit` | "Will a sofa of 240 x 80 x 70 cm fit, and can we get it in?" | Yes, no or too close to call, the tightest spot in centimetres, and the item being carried in. |
| `floorplan-to-3d` | "Make this floor plan walkable." | One HTML file with the home in 3D, for a laptop or a phone. |
| `furnish` | "Make it Japanese, and put a desk in bedroom 2." | The same home in other styles, with real furniture sizes and buttons to switch. |
| `walkthrough-video` | "Make a clip of it." | An MP4 of 8 to 20 seconds, upright or wide, ready to post. |

## What each one does

**The fit answer names a number.** It tells you where the tightest spot is and how much is left there. When it is too close to call, it names the one thing to measure. When a yes depends on something, it says so: "Yes, with both doors open".

![A blue sofa carried from the hall into the living room, with 7.6 cm to spare at the opening](examples/screenshots/7-sofa-through-the-opening.jpg)

**The home follows the drawing.** Your assistant reads the plan. A checker compares every wall, door and window with the picture, and the model with the printed dimensions. Ceiling heights, sizes without a printed dimension and unclear spots are listed on the page as guesses. Nothing is uploaded by these tools; your assistant itself sees the picture you give it.

**Styles change the look, not the walls.** There are five, and your assistant can make another from a sentence or a photo. A wish that does not fit is refused, with the reason and the nearest thing that does.

![The same house in five styles, and in a sixth made from the sentence "a cosy reading room by the sea"](examples/screenshots/11-styles-side-by-side.jpg)

**The clip is drawn picture by picture**, so it is smooth even if your computer is slow. It has no sound and no watermark.

## Try it

Open one of these in a browser. Each came from a public plan.

| Page | Plan |
| --- | --- |
| `examples/will-it-fit/door-too-narrow.html` | A deep sofa that stops at the flat's living room door: no |
| `examples/will-it-fit/sofa.html` | A 2.4 m sofa carried into the blueprint house: yes |
| `examples/will-it-fit/too-close.html` | A sofa in the flat: too close to call, with what to measure |
| `examples/blueprint-house/home.html` | Two-storey house from a 1921 blueprint |
| `examples/round-cabin/home.html` | Survey drawing of a cabin with a round living room |
| `examples/modern-flat/home.html` | Plain coloured plan of a three-room flat |
| `examples/furnish/styles.html` | The blueprint house in five styles, with a switch |
| `examples/furnish/reading-room.html` | The same house in a style made from one sentence, with three changes to rooms, one refused |

Clips, each also as `-wide.mp4`:

| Clip | Length |
| --- | --- |
| [`sofa-stuck-vertical.mp4`](examples/clips/sofa-stuck-vertical.mp4): a sofa that is 15.3 cm too big for the door | 9 s |
| [`blueprint-house-vertical.mp4`](examples/clips/blueprint-house-vertical.mp4): the drawing rises, then a walk through three rooms | 10 s |
| [`five-styles-vertical.mp4`](examples/clips/five-styles-vertical.mp4): one house, five styles | 12 s |

In the pages, drag to look around. Walk with W A S D, the arrow keys or the on-screen stick, or click the floor. The map jumps between rooms.

## Install

You need [Node.js](https://nodejs.org) 18 or newer, and an assistant that can look at pictures. There is nothing else to install. For clips you also need Chrome, Edge, Brave or Chromium; most computers have one. Without it you get a page with a "Save clip" button to open on another computer.

In Claude Code, type these two lines:

```
/plugin marketplace add ZeroTrustZein/sofastuck
/plugin install sofastuck@sofastuck
```

For any other assistant, or if you prefer plain folders:

```
git clone --depth 1 https://github.com/ZeroTrustZein/sofastuck
```

Then copy the folders in `skills` to where your assistant looks for skills:

- Claude Code: `~/.claude/skills/`, or `.claude/skills/` inside a project
- Other assistants that support the [Agent Skills](https://agentskills.io) format: see their own instructions for the folder

Then attach a floor plan and use the sentences from the table above.

## How it works

1. The assistant looks at the plan and writes down walls, doors, windows and rooms in `plan.json`.
2. `snap` moves that rough reading onto the exact lines in the picture.
3. `check` looks for gaps, blocked rooms, missing walls and sizes that do not match. `overlay` draws the reading back over the plan, so mistakes are easy to see.
4. `build` works out the daylight and lamp light, adds simple furniture and writes the page.

It uses Node because the page and the checker then share the same geometry code: what the checker approves is what you walk in.

## What to expect

- [examples/SOURCES.md](examples/SOURCES.md) shows, for each example, which sizes match and what was read wrongly.
- Clear plans with printed dimensions work best. Without dimensions, sizes are estimated from door widths and marked as approximate.
- Not supported: sloped ceilings, roofs, curved stairs, and steps inside a floor. Round walls become short straight pieces.
- `will-it-fit` treats every item as a box and checks set moves: flat, on its side, tilted, on its end, and up a straight stair. A no means "not with the moves I checked". It does not cover lifting over a railing, stairs with a turn, or the way from the street to your front door.
- A yes allows for the plan being wrong. Still measure the tightest spot before you pay for anything.
- `furnish` and `will-it-fit` use the same rule for whether a piece stands in a room. Only `will-it-fit` checks whether it can be carried in.
- Double doors are worked out with both leaves open and with one. Check that the second leaf of yours really opens.
- `walkthrough-video` has four fixed shots and no music. The camera keeps 20 cm away from walls and furniture, so very full or narrow rooms cannot be filmed. Tested with Chrome on Windows; Edge, Brave, macOS and Linux should work but were not tried.
- It gives you a feeling for a home. Do not order a kitchen or knock down a wall from it.

## Tests

`node --test tests/*.test.mjs`

The fit tests compare the answers with known cases: the formula for the longest box round a corner, a straight doorway, tilting under a door head and standing up under a ceiling. Another test asks `will-it-fit` and `furnish` about the same items in the same rooms and expects the same answer. The furnish tests check every signature piece of every style in all three homes against the walls, the doors and the other furniture. The clip tests follow the camera through every example and check that it touches nothing, moves smoothly and keeps the subject in the picture. One of them draws a real clip and is skipped when there is no browser.

The skills share some files. Edit those in `skills/floorplan-to-3d`, then run `node tools/sync-shared.mjs`.

## Licence

MIT. The bundled three.js and JPEG decoder keep their own licences, listed in `skills/floorplan-to-3d/assets/vendor`. The example plans are public domain or CC0.
