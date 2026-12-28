---
name: will-it-fit
description: Answers whether a sofa, bed, wardrobe, fridge, piano or other large item will stand in a room and whether it can be carried there through the doors, halls, corners and stairs of a home, from a floor plan. Gives yes, no or too close to call with the spare centimetres at the tightest spot, and builds an offline 3D page that shows the item being carried in. Use when someone asks "will my sofa fit", "can we get it through the door", "will it go up the stairs", or is about to buy or move furniture and has a floor plan or a plan.json.
license: MIT
compatibility: Needs Node.js 18 or newer. Nothing to install, no network.
---

# Will it fit

Two questions, answered on their own: **does it stand in the room**, and **can it be carried there**. The sums are done by `scripts/fit.mjs`. Never work out or correct an answer yourself: a wrong yes costs someone a sofa.

Run `node <this skill's folder>/scripts/fit.mjs` with:

- `rooms plan.json`: rooms, doors and stairs with their ids, and how sure the scale is
- `answer ask.json`: both answers in words, in a few seconds up to a minute
- `build ask.json page.html`: the same, plus one offline page with the item carried in

## Steps

1. **Get the plan as `plan.json`.** If there is only a picture or PDF, use the skill `floorplan-to-3d` first: trace it, and run its `check` until there are no errors. If that skill is not installed, say so and ask for a `plan.json`. Do not judge from the picture by eye.
2. **Get the sizes of the item:** width, depth and height, from the person, or from the shop page or photo they gave you. If one is missing, ask. Never fill in a typical size. If a page gives both a packed size and a built size, ask which one will be carried. Ask whether legs, cushions or a back come off.
3. **Ask what goes out.** If the plan shows a sofa and theirs comes instead, use `replaces`. Furniture drawn on a plan is often only decoration: mark it `"loose": true` in plan.json unless it is built in.
4. **Write `ask.json`** as in [references/ask-format.md](references/ask-format.md). `source` says where the sizes come from.
5. **Run `answer`** and read all of it.
6. **If it is too close to call,** pass on the line that starts with `MEASURE`, word for word: it names the one thing to measure and the number it has to reach. When the person has measured, put the number under `measured` and run again.
7. **Run `build`** and look at `page.html` if you can open a browser. It opens with the item being carried in. If you cannot, say so.

## What to tell the person

- Both answers, each as yes, no or too close to call. **Keep any condition in the same sentence:** "yes, with both doors open" is not the same as "yes". Many people have never opened the second leaf, so ask them to check that it opens.
- If it stands there but not comfortably, say so. That is a note, not a no.
- The tightest spot, the centimetres to spare there, and by how much the plan can be off.
- How it has to be carried: on its side, tilted, on its end, legs off.
- What was not checked. A no means "not with the moves I checked". Movers can lift over a railing or twist a sofa in ways this does not try.
- If it says it could not finish checking the route, pass that on. The search stops after 60 seconds. It is neither a yes nor a no.
- The way from the street to the front door is not on the plan: lift, stairwell and landing are theirs to check.
- Never turn "too close to call" into a likely yes.

## How sure it is

A yes has to hold when the plan is wrong by its full error, against the person, plus half a centimetre of air on every side. That error is much bigger when the scale comes from door widths (about 5% of every size) than from printed sizes. Door heights (5 cm) and ceilings (10 cm) are assumed on most plans, so tall items often end as "too close" until someone measures.
