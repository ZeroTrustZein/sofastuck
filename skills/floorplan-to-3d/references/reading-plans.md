# Reading floor plans

## What the lines mean

- **Walls**: two parallel lines, or a solid or hatched band. Outer walls are usually thicker. Most plans use only two or three thicknesses.
- **Door**: a gap with a thin line (the leaf) and a quarter circle (its path). The hinge is where the leaf touches the wall, at the centre of the circle, not at the end of the arc. The leaf swings into the room the arc is drawn in.
- **Window**: thin lines running along inside the wall thickness.
- **Passage**: a gap with nothing in it, or two dashed lines (a beam or arch overhead).
- **Dashed lines** elsewhere show something above or hidden: a beam, a roof edge, wall cupboards. They are not walls.
- **Stairs**: a row of parallel lines. The arrow points up, or is marked UP or DN from the floor you are on.
- **When the arrow contradicts the way on**: a person must be able to step from a hall onto the bottom step. If the arrow starts at a wall and only the other end is open, follow the open end, and write in `unsure` that the arrow says otherwise. Some drawings put the arrow head at the word UP.
- **Dimensions** are written on thin lines with ticks. They measure either between wall faces or between centre lines, so check with one room which it is. Room sizes such as `13'-3" x 11'-6"` are normally wall face to wall face.

## Mistakes made most often

1. Hinge on the wrong end or leaf into the wrong room. Look at each door again in the overlay.
2. An open side drawn as a wall, or a railing drawn as a wall.
3. Stairs in the wrong place, or running the wrong way.
4. Closets and small lobbies forgotten.
5. A thick outer wall measured on one of its lines instead of on its middle.
6. A scale taken from a dimension whose ends were misread. Two references in different directions catch this.

## Several floors

Put them all in one plan.json, with `align` on each. Usually an outer corner or the stair is drawn on both. Check that the stairs arrive in a hall, not in a wall. If the plan has a cellar stair and no cellar drawing, leave the stair out and say so in `assumptions`.

## Round and slanted walls

Slanted walls need nothing special. For a round wall use one short straight wall per window or pier; that is also how they are built. Put the points on the middle of the wall. Columns are `fixed` items of type `column`.

## Old or poor scans

Light lines on a dark ground work like any other. Ignore the paper, borders and decoration. Hand-lettered feet and inches are easy to misread: `13'-3"` and `15'-3"` look alike, so let `check` compare rooms with their printed size and look again at the ones that disagree. Room sizes in old catalogues are often rounded to the nearest 3 or 6 inches, and an error of 2 to 4% in a scan is normal.

## Heights

A plan almost never gives them. The defaults (ceiling 2.7 m, doors 2.1 m, sills 0.9 m) belong in `assumptions`. A bathroom or stair window usually has a higher sill, about 1.2 m. A door to a balcony or garden is often glazed.

## Printed sizes that do not fit

- A printed room size normally leaves out a bay. Make the bay a room of its own, open to the main one with a passage.
- A porch is normally measured to its outer edge, not to the middle of the railing.
- A printed size that is off by more than about 5% nearly always means a wrong line was picked. Look for a second line close by before you accept it.
