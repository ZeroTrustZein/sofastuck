---
name: floorplan-to-3d
description: Turns a picture or PDF of a floor plan into a furnished 3D home you can walk through, as one HTML file that works offline. Reads walls, doors, windows, rooms and printed dimensions, checks them against the picture, then builds the page. Use when someone shares a floor plan, apartment layout, house plan, blueprint or estate agent's drawing and asks to make it 3D, walkable, a dollhouse view, a virtual tour, or to see what the rooms would feel like.
license: MIT
compatibility: Needs Node.js 18 or newer and an assistant that can look at images. Nothing to install and no network needed.
metadata:
  version: "0.1.0"
---

# Floor plan to a home you can walk through

You read the picture and write `plan.json`. The scripts do all exact work: they find the scale, move walls onto the lines, check, draw your plan back over the picture, and build the page. Never write 3D code and never edit the page by hand. If something looks wrong, fix `plan.json`.

Commands run as `node scripts/walkable.mjs <command>` with the path to this skill's folder in front. Work in a new folder next to the person's file.

## Steps

1. **Get a picture.** PNG and JPEG work as they are. For anything else: `import plan.pdf plan.png --page 1`. If the photo is taken at an angle, ask for a straight one or a screenshot.
2. **Look.** `look plan.png look.png` shows the picture with pixel numbers on its edges. Then take 2 to 4 crops with `--crop x0,y0,x1,y1` so you can read every label, dimension and door swing.
3. **Settle the scale first.** Pick two or more printed dimensions, one across and one down, and give both ends in pixels. `measure plan.png x0,y0 x1,y1` lists the exact pixel of every line it crosses; `--min 8` hides thin lines such as floor tiles. A printed "1:100" is worthless on a picture. If no dimension is printed, ask once for one known length. If you get none, use the clear width of two or three inner doors as 0.8 m, set `"source": "door-width"` and write that in `assumptions`.
4. **Write `plan.json`.** Read [references/plan-format.md](references/plan-format.md) first; it has the full format and an example. Name the wall corners in `points` and reuse the names for walls and rooms. Aim within about 10 pixels, `snap` does the rest. If the picture leaves a doubt, put it in `unsure`; never invent a wall.
5. **Snap and check.** `snap plan.json`, then `check plan.json`. Fix every ERROR. Read every "look" line and open the picture at that spot.
6. **Overlay and look.** `overlay plan.json overlay.png` and open it. Go through the rooms one by one: is every wall covered, is every door on the right side with the right swing, is every window there, is anything drawn that is not in the picture, do pink boxes mark a wall you forgot? The red ring is the entrance.
7. **Fix and repeat** steps 5 and 6. **Three rounds at most.** One round is a `snap`, a `check`, an overlay you looked at, and the corrections from all of them together. Running `check` again to see whether a correction worked is not a new round. If something is still wrong after the third, leave the best version, add it to `unsure` and tell the person.
8. **Build.** `build plan.json home.html`. It lists fixtures it added that are not on the plan, and furniture it left out. If you can open a browser, look at `home.html?view=doll` and one or two rooms, `home.html?room=ID` with the room's `id`. If you cannot, say so.

## Tell the person

- Where the file is, and that it opens in any browser: drag to look, W A S D or arrow keys to walk, or tap the floor.
- How the scale was found. If it came from door widths, say that sizes are approximate.
- Printed sizes against the model, from the `check` output, including any that are off.
- Fixtures that are not on the plan, as `build` listed them.
- What you assumed (ceiling height is nearly always assumed) and what you were unsure about.
- The furniture is only there to give a feeling of size. A button hides it.

## Reading a plan

[references/reading-plans.md](references/reading-plans.md) covers symbols, old drawings, several floors, angled and round walls, and the mistakes that are made most often. Read it when the plan is anything but a simple modern one.
