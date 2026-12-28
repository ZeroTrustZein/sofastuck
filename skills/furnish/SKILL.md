---
name: furnish
description: Shows a home from a floor plan in other styles (warm modern, Japanese calm, nineteen-seventies, dark and moody, bright Scandinavian, or one made from a sentence or a photo) and changes single rooms by adding, removing, swapping or moving furniture at its real size. Builds one offline 3D page that switches between the styles live. Use when someone with a floor plan or a plan.json says "make it Japanese", "show it in another style", "what would this look like as a cosy reading room", "put a desk in bedroom 2", "lose the wardrobe" or "will a piano go in here".
license: MIT
compatibility: Needs Node.js 18 or newer. Nothing to install, no network.
---

# Furnish

Gives a home other styles and changes single rooms. The walls, doors and sizes come from `plan.json`, which is only read. Everything you write goes into a small `style.json` beside it.

Run `node <this skill's folder>/scripts/furnish.mjs` with:

- `styles`: the five styles that come with it
- `pieces`: pieces that can be added, with their real sizes
- `rooms plan.json`: rooms with their ids, and what stands in them
- `check style.json`: tries every change, in seconds. Each is done, or refused with the reason and what does fit
- `build style.json page.html`: the same, plus one offline page with a button for each style

## Steps

1. **Get the plan as `plan.json`.** If there is only a picture or PDF, use the skill `floorplan-to-3d` first and run its `check` until there are no errors. If that skill is not installed, say so and ask for a `plan.json`.
2. **Write `style.json`** as in [references/style-format.md](references/style-format.md).
   - A style by name: use the closest of the five. For "show me some styles", list all five.
   - A sentence or a photo: write an own style. Put the sentence, or what you see in the photo, in `from`. Decide floor, walls, sofa and wood first: they cover most of the picture. Take colours from the photo, not from its name.
   - Their own piece instead of a drawn one: `add` with `replaces` and the real size.
   - Changes to rooms: one entry in `edits` per wish. Run `rooms` first to get the ids. If the person gives a size, use it. If not, the size from `pieces` is used, so tell them which.
3. **Run `check`** and read every line. Fix each `ERROR`. A `WARNING` about two styles looking the same means: change one of them.
4. **A refused change stays refused.** Pass on the reason and the nearest thing that fits, and ask which they want. Do not shrink a piece or pick another room without asking.
5. **Run `build`** and look at the page in every style if you can open a browser: `page.html?style=ID&still`, and one room with `&room=ID`. If you cannot, say so.

## What to tell the person

- What was done, what was refused and why, and the sizes used.
- The page goes through the styles by itself until it is touched. The buttons above the view bar switch, also while walking.
- The furniture is an idea at real size, not a product. Colours on a screen are not paint samples.
- Signature pieces (a piano, a stove, a folding screen) are added only where they fit, so a small home shows fewer. They are not on the plan.
- "Does it stand here" is checked by the same rule as in `will-it-fit`, so both give the same answer. "Can it be carried in" is not: the skill `will-it-fit` does that.

## Rules a piece has to pass

It stands between the walls and below the ceiling. It does not block a door, a door leaf, the stairs, a window or anything built in, and each room can still be reached from the front door.

Example furniture and loose drawn furniture make way for a wished piece. `check` names what was taken out: pass that on. The bed and the wardrobe of a bedroom and the table of a dining room do not make way; the change is refused and says so, and `replaces` or `remove` settles it. Room to walk and to use a piece decides where it goes. If there is little, the piece still goes in, with a note.
