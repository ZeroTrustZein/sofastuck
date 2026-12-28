# Where the example plans come from, and how well they were read

Licences were checked on the source pages on 27 December 2026. "Reading" is the time from the first look at the plan to a `plan.json` that passes the check. The readings were done while the skill was being written, by a reader who already knew it well, so expect a first try to take longer.

## modern-flat

- Source: "Зонирование квартиры.svg", https://commons.wikimedia.org/wiki/File:%D0%97%D0%BE%D0%BD%D0%B8%D1%80%D0%BE%D0%B2%D0%B0%D0%BD%D0%B8%D0%B5_%D0%BA%D0%B2%D0%B0%D1%80%D1%82%D0%B8%D1%80%D1%8B.svg
- Author: Андрей Перцев 1967. Licence: CC0 1.0. Used as a PNG of 1920 x 1084.
- Reading: 2 rounds, about 3 minutes.
- Dimensions: the plan prints none, so no size could be compared. The scale assumes room doors 0.8 m wide. The three doors used agree within 0.9%.
- Found on the picture: 23 of 23 walls, 6 of 6 windows, 9 of 9 doors.
- Not certain: the purpose of the closed space beside the second bathroom, and the front door, which is drawn without a leaf.

## round-cabin

- Source: "Dimensional plan, Pearlman Cabin", Historic American Buildings Survey CA-50, sheet 4 of 12, https://commons.wikimedia.org/wiki/File:DIMENSIONAL_PLAN_-_Pearlman_Cabin,_52820_Middleridge_Drive,_Idyllwild,_Riverside_County,_CA_HABS_CA-50_(sheet_4_of_12).png
- Drawn by William S. Clerk Solares for the US National Park Service. Licence: public domain. Reduced to 2400 x 1601.
- Reading: 2 rounds, about 2 minutes.

| Printed | Model against print |
| --- | --- |
| Wing, 22'-4 3/4" | +0.9% |
| Wing, 13'-6 7/8" | -0.6% |
| Wing, 10'-2 3/4" | +1.3% |
| Wing, 9'-7 3/4" (two figures added) | -2.0% |
| Between columns, 4'-8 5/8" | +1.7% |
| Radius of the round room, 15'-3 1/8" | +1.3% |
| Window, 52 1/2" | +0.1% |

- Read wrongly at first: the width of three doors.
- Still wrong or simplified: the round wall is made of straight pieces, a step down is shown level, the deck edge is shown as a railing without proof, and heights are guessed.

## blueprint-house

- Source: "Home plan suggestions", Wm. A. Radford, 1921, PDF page 4, https://commons.wikimedia.org/wiki/File:Home_plan_suggestions_(IA_HomePlanSuggestions).pdf
- Licence: public domain (published before 1923). Cropped to the two plans, 1936 x 859.
- Reading: 2 rounds, about 2 minutes. A fault in the tool, now fixed, also blocked one bedroom.
- Dimensions: 18 printed sizes compared. 14 are within 2%. The others: bathroom depth -3.3%, dining room width +3.2%, side porch -3.0% and -2.1%. `check` prints the full list.
- Read wrongly at first: the dining room width included the buffet bay, and the side porch was measured to its railing.
- Still wrong or simplified: the cellar stairs and the flight to the attic are missing, a small ice-box door is shown as a window, and there are no porch roofs.

## will-it-fit

The six pages use the plans of modern-flat and blueprint-house. The items and their sizes are made up.

| Page | Item | Room | Can it be carried there? | Decided at |
| --- | --- | --- | --- | --- |
| `sofa` | 240 x 80 x 70 cm | House, living room | Yes, on its side | Opening to the living room, 7.6 cm spare (plan can be off by 4.4) |
| `on-its-end` | 220 x 100 x 88 cm | House, living room | Yes, stood on its end | Front door, 6.9 cm spare (1.0), with the door entered as measured: 95 cm |
| `up-the-stairs` | 120 x 50 x 80 cm | House, bedroom 4 | Yes | Railing upstairs, 13.3 cm spare (4.0) |
| `too-close` | 210 x 88 x 70 cm | Flat, living room | Too close to call | Living room door, 4.7 cm spare (8.6) |
| `door-too-narrow` | 240 x 100 x 90 cm | Flat, living room | No | Living room door, 15.3 cm short (8.6) |
| `stuck-in-the-hall` | 420 x 80 x 70 cm | House, living room | No | Hall ceiling, 10.6 cm short (10.0) |

All six stand in the room. The 95 cm front door is an example of a measured size, not a fact about the house.

## furnish

Both pages use the plan of blueprint-house. All furniture, patterns and pictures on the walls are drawn by the code in `skills/furnish`; nothing was downloaded.

| Page | Styles | Changes to rooms |
| --- | --- | --- |
| `styles` | The five that come with the skill | None |
| `reading-room` | One made from the sentence "What would this look like as a cosy reading room by the sea?", plus two others | Bedroom 2: wardrobe swapped for a bookcase of 150 x 30 cm. Living room: armchair moved to the window. Bedroom 1: grand piano refused, it fits in bedroom 3 |
