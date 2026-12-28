---
name: walkthrough-video
description: Makes a short video (MP4, upright for phones or wide) from a 3D home page made by floorplan-to-3d, will-it-fit or furnish. Four ready-made shots - the drawing rises and the camera walks through, a sofa is carried in until it fits or gets stuck, the styles change, or a tour of named rooms. Use when someone with such a page says "make a clip of it", "make a video of the house", "I want to post this", "a reel of the walkthrough", "film the kitchen and the bedroom" or "save this as MP4".
license: MIT
compatibility: Needs Node.js 18 or newer and Chrome, Edge, Brave or Chromium already on the computer. Nothing to install, no network.
---

# Walkthrough video

Turns one page from the other skills into a clip of 8 to 20 seconds. The page is only read. The tool chooses the way through the rooms, the speed and the framing. You choose the shot, the rooms and the words.

Run `node <this skill's folder>/scripts/clip.mjs` with:

- `rooms page.html`: the shots this page can do, and its rooms with their ids
- `pictures page.html folder`: six single pictures of the clip, in seconds
- `make page.html clip.mp4`: draws the video
- `page page.html clip.html`: a page with a "Save clip" button

| `--shot` | What happens | Needs a page from |
| --- | --- | --- |
| `walk` | The drawing appears, walls rise, the camera drops in and walks through 2 to 4 rooms | any of the three |
| `carry` | The item is carried in and ends on the green or red answer | `will-it-fit` |
| `styles` | The styles change, from above and then inside one room | `furnish`, with two or more styles |
| `tour` | Up to 6 rooms in your order, given with `--rooms` | any of the three |

Other settings: `--shape tall|wide|both`, `--rooms id,id`, `--title "TEXT"`, `--no-captions`, `--fps 60|30`, `--browser PATH`.

## Steps

1. **Get the page.** It is the HTML file one of the other skills built. With only a floor plan, use `floorplan-to-3d` first. If that skill is not installed, say so.
2. **Run `rooms`.** Without `--shot`, a page from `will-it-fit` gives `carry`, one from `furnish` gives `styles`, and any other gives `walk`. Use `tour` when the person names rooms.
3. **Choose the shape.** Upright for phones, Instagram and WhatsApp, wide for a website or a computer. If they did not say, make `both`.
4. **Run `pictures`** and look at them. Is the best room shown? Read every word aloud: is the title good English with the name of this item, and does the clip say what the answer depends on, such as "with both doors open"? If you write your own `--title` for a carry, keep that condition. If something is wrong, change `--rooms` or `--title`. If you cannot look at pictures, say so.
5. **Run `make`.** It takes about two to three times the length of the clip on a computer with a graphics card, and can take longer without one. It prints size, length and file size.

## When it does not work

- **No browser found** (it ends with code 2): it has written a page with a "Save clip" button instead. Give the person that page: they open it in a recent Chrome or Edge, on any computer, and press the button. Do not install a browser for them without asking.
- **"The camera finds no free way"**: the room is too full or too narrow to film. Leave it out, or start in another room.
- **The clip gets longer than 20 seconds**: name fewer rooms.

## What to tell the person

- Where the file is, how long it is, and which rooms it shows.
- It has no sound, no logo and no watermark. Music can be added in the app they post it with.
- The room names and the area in the clip come from the plan. If the plan prints no sizes, it says "about".
- The furniture is an example, unless they chose it. For a real home on the market, say that in the post.
