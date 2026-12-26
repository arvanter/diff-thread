# Design: The design system

**Design:** [DS-001 (#42)](https://github.com/arvanter/diff-thread/issues/42)
**Epic:** [EP-002 (#44)](https://github.com/arvanter/diff-thread/issues/44)
**Tickets:** [DT-046 (#95)](https://github.com/arvanter/diff-thread/issues/95), which chose it, and [DT-045 (#94)](https://github.com/arvanter/diff-thread/issues/94), the Feature that builds it
**Decision:** None yet. It keeps the look of [0067 Page tools on Node 20](../decisions/0067-page-tools-on-node-20.md): system fonts and neutral colors, light and dark
**Status:** `Proposed, partly built`: chosen on 2026-12-25 from measurements and from the pictures below, which Jj approved on 2026-12-26, with 14 pixels for the words on buttons. The page has the values since DT-047 (#96). The shared components come with DT-048 (#97). "Today" means the page before DT-047, and ["On the page"](#on-the-page) says what still looks like that
**Author:** Jj Van Stone (jjvanstone)
**Created:** 2026-12-25
**Updated:** 2026-12-26

---

## Summary

The page gets one short list of values, one set of shared components and a few written rules. The look stays as it is: calm, code first. What changes is that the same thing looks the same everywhere, that every state can be seen, and that what can be pressed stands out from the page around it.

| What                                   | Today                                                | With the design system                                                         |
| -------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| Text sizes                             | 10, and five more for code inside a text             | 6                                                                              |
| Spaces                                 | 29 different lengths in paddings, gaps and margins   | 7                                                                              |
| Corners                                | 12                                                   | 4                                                                              |
| Line widths                            | 7                                                    | 5                                                                              |
| Frame of what can be pressed           | Between 1.29 and 1.98 to 1 against what is behind it | At least 3 to 1                                                                |
| Looks of a button lower than 36 pixels | 4, with four different corners                       | 2: the small button, and the chip to press                                     |
| Looks of a button that is on           | 3: filled with `ink`, filled with `path`, or a ring  | 1, filled with `ink`                                                           |
| The button for the next step of a view | Looks like every other one                           | The main button, in blue                                                       |
| Under the mouse                        | Cards, titles of boxes and most links show nothing   | Everything that can be pressed answers, unless it has a frame in `ink` already |
| While it is held down                  | Nothing                                              | What is on `card` turns `lane`, and the main button turns `ink`                |

Every value has a name that says what it is for, such as `near`, and its number stands in one table of this file. The rest of the file uses the name, so a change is one row here, and one line in the page's list of values.

## In pictures

Today's page is above, and the page with the new values below. Both show a change of this repo, the one that marks changed code no changed test imports ([#82](https://github.com/arvanter/diff-thread/pull/82)). The new looks come from trial styles, and [the page itself](#on-the-page) has their values since. Styles alone can't show all of it:

- A switch is still two buttons in them.
- What is lit on the map by story keeps the look of today, without a tint and without a word for its direction, until stories are read on the new map with DT-059 (#110).

[The components](#the-components) and [the new map](#the-new-map) show how both look then.

### The overview

![The overview in light colors, today above and with the new values below](design-system/overview-light.png)

![The overview in dark colors, today above and with the new values below](design-system/overview-dark.png)

- "Open the map" is the main button, and stands apart from the sentence above it.
- The headings of the parts have one size, and the chips are a little smaller.

### The map

![The map in light colors, today above and with the new values below](design-system/map-light.png)

![The map in dark colors, today above and with the new values below](design-system/map-dark.png)

- Cards, buttons and boxes have a frame that can be seen.
- The map fits in the same room as today: from 253 to 892 pixels of a window 900 high, today from 259.

### The code panel

![A card open in the code panel in light colors, today above and with the new values below](design-system/code-panel-light.png)

![A card open in the code panel in dark colors, today above and with the new values below](design-system/code-panel-dark.png)

### On the page

What the page itself looks like since DT-047 (#96), with the values of this file. Before is at the left, after at the right. The change in them is made up.

![The overview in light colors: after it, "Open the map" is blue and the open tab has a frame](design-system/on-the-page-overview-light.png)

![The map with a path in light colors: after it, every button, and every box and card that isn’t dimmed, has a frame that can be seen, and the button for the path is dark](design-system/on-the-page-path-light.png)

![The same map in dark colors](design-system/on-the-page-path-dark.png)

![The same map in high contrast colors: after it, every word of what is dimmed is in the gray of the system, and the tabs have the color of words](design-system/on-the-page-path-high-contrast.png)

These still look as they do under "Today":

- **An ordinary line under the mouse** stays `wire`, which is [too faint on its band](#below-3-to-1-on-purpose). It turns `ink` with DT-055 (#106).
- **In what is dimmed,** the small buttons keep their frame in `wire` and a tick its `ink`, until DT-048 (#97) builds them with their states.
- **In high contrast colors** the open tab is filled until DT-048 (#97). What is lit or shown by "Show only" has a frame of 3 in `Highlight`, and the open card a stripe of 8, as long as today's map is there. That goes with DT-059 (#110).

### A narrow window

With the new values, 480 pixels wide: the overview, the map and the code panel.

![The overview, the map and the code panel in a narrow window, light](design-system/narrow-light.png)

![The overview, the map and the code panel in a narrow window, dark](design-system/narrow-dark.png)

### The components

Every component of [the list](#components), each state by itself, and some of the ways in which two or more hold at once.

**Buttons, text and marks:**

![Buttons, switches, tabs, links, rows, dots, ticks, chips, notes, the legend, the grip and marks in code, each in its states, light](design-system/components-light.png)

![The same buttons, text and marks in dark colors](design-system/components-dark.png)

**Cards and files:**

![Cards and files, compact and detailed, in their states, also two or more at once, light](design-system/components-map-light.png)

![The same cards and files in dark colors](design-system/components-map-dark.png)

**Boxes, lines and what stands around them:**

![Boxes, lines, the sections around a card in focus, the title of a group, story buttons and the bar above the map in their states, light](design-system/components-boxes-light.png)

![The same boxes and lines in dark colors](design-system/components-boxes-dark.png)

### The new map

The views of [The map, laid out by what uses what](DS-001-map-layout.md), drawn again with the values of this file. Light is above, dark below.

**Nothing picked.** Gray lines, thicker for more links, a ring for a warning, and the stories to read in a row above the map:

![Nine boxes of files with gray lines between them, and a row of story buttons above](design-system/new-map.png)

**A card picked:** `PageMemory`, in the file `page-memory.ts`. Three colors, three strengths of lines and frames, and a word on everything that is lit. The file has the glow of a pick, because its card can't be seen on this map. "Focus" stands in the bar, and small on the box of the pick:

![The card PageMemory is picked, and its file page-memory.ts has a thick frame with a soft glow around it. Incoming is blue, outgoing teal, both ways violet, and what is further on is softer. The bar above says how many use it, beside the buttons Focus and Clear](design-system/new-map-pick.png)

**The glow of what is picked:** on a file among all that is lit, on a file right after the press, with the focus in blue, and on a box, a card and a line. [How it is drawn](#the-glow-of-a-pick) says more:

![The file page-memory.ts with a thick frame and a soft glow, between files with blue and teal frames. Beside it a file right after the press, with a blue frame around the thick one, and the same glow around a box and a card and along both sides of a line](design-system/new-map-glow.png)

**A group in focus,** with its title and the groups it is linked with, and `Folder` picked:

![Four of the five files of the group Folder are lit as boxes with their cards, the card Folder in the fifth has a thick frame with a soft glow, and linked groups stand at both sides](design-system/new-map-group.png)

**Removed and unchanged code:**

![A group with removed cards in red with a line through their names, and unchanged ones with a dashed frame](design-system/new-map-removed.png)

**A card in focus:**

![The card Folder in the middle, with a thick frame and a soft glow, with sections for incoming, outgoing and both ways, and boxes for what is further on](design-system/new-map-card.png)

**A story is read,** at its seventh step. The row of stories always has the one that is read, and the bar below it leads through its steps:

![The files of story 11 are lit in blue, and the one of step 7 has a thick frame, a soft glow and the number. Above the map the button of the story is on, and the bar has Focus, Previous, Next and Stop reading](design-system/new-map-story.png)

**A circular dependency,** in a small change that is made up:

![Three cards of a circle in pink with double frames and dashed lines between them](design-system/new-map-circle.png)

### In high contrast colors

With the colors of the reader's system, every component again:

![Every component in high contrast colors, with thicker frames, dashes and words in place of colors](design-system/high-contrast.png)

## How to use it

- **Pick a value by what it is for,** not by its number. The tables below say it for each.
- **In the styles** a value has the name of its list and its own: `--space-near`, `--corner-box`, `--stroke-lit`, `--dash-old`, `--time-move`, `--strength-further`. The name of its list is never left out, because some words are in more than one: `circle` is a color and a dash, `section` a space and a part of the page. A text size has its line height next to it: `--text-label` and `--text-label-line`. A color, a size to press and a sign have only their own name: `--ink`, `--press-small`, `--icon-sign`.
- **Nothing fits?** Take the nearest one. A new value needs a reason that a reader of the page would notice, a row in its table that says what it is for, and its line in `values.css`, also in `values.ts` when the TypeScript counts with it. A text size also needs its line height there, and its place in `CODE_INSIDE` of `packages/web/test/helpers/listed-values.ts`. A color also needs its rows under "Contrast", its place in the lists of `packages/web/test/helpers/contrast.ts`, and one of the system's colors under "High contrast colors".
- **Changing a value** is one row here and its line in `values.css`, and in `values.ts` when the TypeScript counts with it. For a size, "How the map keeps working" says which sums follow from it. For a color, `packages/web/test/contrast.test.ts` measures every pair again, and the ratios in its rows and columns here change with it.
- **Where they are:** in `packages/web/src/ui/values.css`, and nowhere else in the page's styles. This file says what each one is for, so a row that changes here changes there too. Those that the TypeScript counts with stand in `ui/values.ts` too, by the same names. `packages/web/test/page-styles.test.ts` refuses every other text size, space, corner, line, dash and time in the styles, and every look of its own in a component. Widths, heights and places are free (see "Sizes that are no values"). `packages/web/test/color-jobs.test.ts` refuses a color or a strength that is written out. The few values that have to differ stand in `packages/web/test/helpers/listed-values.ts`, and those of the components in `component-looks.ts` beside it, each with its reason. The glow, `further` and the colors for outgoing and both ways are in the list, and the new map is the first to use them.

## The values

Sizes are in pixels. The last column says which of today's values each one takes the place of.

### Text

| Name      | Size | Line | What it is for                                                                             | Today                                        |
| --------- | ---- | ---- | ------------------------------------------------------------------------------------------ | -------------------------------------------- |
| `title`   | 34   | 40   | The title of a review                                                                      | 34                                           |
| `heading` | 20   | 28   | The heading of a section or of a part of it                                                | 22, 19, 18                                   |
| `lead`    | 17   | 24   | A name that leads something: the app, a story, a row of the longer lists, a group in focus | 17                                           |
| `body`    | 15   | 22   | Words to read, and the title of a box on the map                                           | 15, and 14 for the title of a box            |
| `label`   | 13   | 20   | Buttons, names on cards, notes, code                                                       | 14, 13                                       |
| `caption` | 12   | 16   | Small facts: chips, paths, counts, signs                                                   | 12, 11, and 13 on chips and under named dots |

- **Weights:** 400 for words to read, 500 for buttons, chips and the names in a box, and 600 for headings, the name on a card and what is picked. Today's 700 becomes 600. A button keeps its weight when it is on, so that nothing moves.
- **Code** and paths have the code font. Code inside a text takes the next smaller size of the list (`--text-code`), because code fonts look larger: `body` in a `lead` text, `label` in a `body` text, and `caption` in a `label` or `caption` text.
- `title` is set a little tighter, by 0.015 of its size, as today.

| Name         | Fonts                                                      | What it is for        | Today                                                        |
| ------------ | ---------------------------------------------------------- | --------------------- | ------------------------------------------------------------ |
| `font-words` | `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` | Everything but code   | The same, and a shorter list for words between lines of code |
| `font-code`  | `ui-monospace, 'SF Mono', Menlo, Consolas, monospace`      | Names, paths and code | The same, written out in five places                         |

### Spaces

| Name      | Pixels | What it is for                                                                                                              | Today              |
| --------- | ------ | --------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `hair`    | 2      | Inside a chip, between the focus and what has it, and the ground that the glow of a pick leaves free around everything else | 2                  |
| `tight`   | 4      | Between lines that belong together, and how soft the edge of the glow is                                                    | 4                  |
| `near`    | 8      | Between things in a row, at the sides of small things, and how much larger than the pick its glow is                        | 6, 7, 8, 9         |
| `inside`  | 12     | From a frame to what is in it                                                                                               | 10, 11, 12         |
| `apart`   | 16     | Between things of one kind                                                                                                  | 14, 16, 17, 18     |
| `part`    | 24     | Between the parts of a section, and around the map                                                                          | 20, 22, 24, 28, 32 |
| `section` | 40     | Between sections                                                                                                            | 36, 44, 48, 56, 64 |

A few of today's lengths have no place in the list, because they are something else: 30 and 46 are sums (see "How the map keeps working"), −8 and −16 pull something out by a space, 1.6em is the room for the numbers of a list, and −1 hides words that only a screen reader needs.

### Corners

| Name      | Pixels | What it is for                              | Today                                        |
| --------- | ------ | ------------------------------------------- | -------------------------------------------- |
| `mark`    | 4      | Chips, and marks in code                    | 3, 4, 5                                      |
| `control` | 8      | Buttons, rows, cards, notes                 | 6, 7, 8, 10, and 12 on the button for a path |
| `box`     | 12     | Boxes, panels, the map                      | 12                                           |
| `round`   | 999    | Dots, ticks, counts and the bar of the grip | 2, 9, 24, 50 %                               |

### Line widths

| Name     | Pixels | What it is for                                                                                    | Today                               |
| -------- | ------ | ------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `frame`  | 1      | Every frame, and every line that separates                                                        | 1                                   |
| `link`   | 1.5    | A line for one link, the dashed frame of unchanged code, and what is further on                   | 1.5, and 1 for "Other links"        |
| `lit`    | 2      | What is lit, a line for 2 to 7 links, the arrow of a row, the underline of a link under the mouse | 2, 2.5                              |
| `strong` | 3      | The focus, what is picked, the ring of a warning, a line for 8 to 31 links                        | 3                                   |
| `stripe` | 4      | What is open, and a line for 32 links or more                                                     | 4, 5, and 8 in high contrast colors |

- **A line on the map** has one of these widths, by how many links it stands for, those of both ways together.
- **One that is lit** counts only the links that are lit, as its color and its arrowheads do, and is one step wider than that, up to `stripe`. So it can be thinner than it was before the pick. What is further on is always `link`.
- **A thicker frame grows inward,** so that no word moves. Only the frame of a circle and that of the focus lie outside.

| Name             | Dash and gap | What it is for                                                                                      | Today                                                                                   |
| ---------------- | ------------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `old`            | `7 4`        | A link that only the old code has. Its ends are flat, so that a thick line keeps its gaps           | The same                                                                                |
| `circle`         | `10 4`       | The links of a circle                                                                               | The same                                                                                |
| `through`        | `1 6`        | A link that runs through unchanged code without a card. Its ends are round, so that it looks dotted | A ring halfway on the line. `1 6` goes from a round card to the card that it stands for |
| `through-strong` | `1 9`        | The same on a line as thick as `strong`                                                             | New                                                                                     |
| `through-stripe` | `1 12`       | The same on a line as thick as `stripe`                                                             | New                                                                                     |

- **When two of them hold,** `circle` comes before `old`, and `old` before `through`: without color, dashes are all that tells a link of the old code. The name of the line then says both. On the two changes tried here no line of the new map was both.
- **The dots of `through` stay dots on a thick line:** their gap is three times as wide as the line, and at least 6. So it is `through` up to `lit`, `through-strong` at `strong` and `through-stripe` at `stripe`, which would look nearly solid with `through`.

Three looks of today's map by story stay until the new map takes its place: the `2 4` of "Other links", the `1 6` from a round card to the card that it stands for, and the ring halfway on a line through code without a card. On the new map only `1 6` is left, and says what the ring says today.

### Movement

| Name    | Milliseconds | What it is for                                                                                                           | Today   |
| ------- | ------------ | ------------------------------------------------------------------------------------------------------------------------ | ------- |
| `quick` | 120          | The arrow of a row that opens                                                                                            | 120 ms  |
| `move`  | 240          | The map slides to something close by that is out of sight, and zooms with the zoom buttons                               | At once |
| `far`   | 480          | The map zooms out, moves over and zooms in on something further away. Also "Whole map", "Focus" and the way back from it | At once |

Every movement has the same curve, `--ease`: `cubic-bezier(0.3, 0, 0.2, 1)`. It starts gently, is fastest before the middle, and ends softly. React Flow, which moves the map, takes a curve as a function, so DT-051 (#100) needs the same one in TypeScript too.

### Strength

Full strength needs no name. The others are never for words.

| Name      | Light | Dark | High contrast | What it is for                                                              | Today                           |
| --------- | ----- | ---- | ------------- | --------------------------------------------------------------------------- | ------------------------------- |
| `further` | 0.7   | 0.7  | 0.7           | What is linked with the pick through other code                             | New                             |
| `faint`   | 0.25  | 0.2  | 0.45          | The lines of all that is dimmed, and the band behind a line under the mouse | 0.4 for lines, 0.3 for the band |
| `glow`    | 0.25  | 0.18 | None          | The glow around what is picked, right at its frame                          | New                             |

`further` is 0.7 where the agreed map has 0.5: at 0.5 nearly all of its lines and frames fall below 3 to 1, some to 2.1.

**The glow** lies in `ink` around what is picked, and tells it from all that is lit with it. It has the strength `glow` at the frame and half of it at `near`, and ends `near` and `tight` away together, which is as far as `inside`. It could have 0.27 in light colors and 0.19 in dark ones at most: above that, a line that ends at the pick has less than 3 to 1 against it. How it is drawn stands under ["The glow of a pick"](#the-glow-of-a-pick).

### Sizes to press, and signs

| Name          | Pixels | What it is for                                                                                                             | Today      |
| ------------- | ------ | -------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `press`       | 36     | The least height of a button, a row and a section tab                                                                      | 36, 44, 48 |
| `press-small` | 24     | The least height and width on the map, in the head of the panel when the window is low, and of a link on a line of its own | 24, 28     |
| `icon-arrow`  | 8      | The arrow of a row                                                                                                         | 7          |
| `icon-sign`   | 16     | The tick                                                                                                                   | 16         |

### Colors

| Name        | Light        | Dark         | What it is for                                                                        |
| ----------- | ------------ | ------------ | ------------------------------------------------------------------------------------- |
| `bg`        | `#f2f4f5`    | `#1a2026`    | The page                                                                              |
| `lane`      | `#e8ecee`    | `#212930`    | A quieter ground: boxes on the map, rows under the mouse, what is dimmed or unchanged |
| `card`      | `#ffffff`    | `#2a333b`    | Cards, buttons, panels and code                                                       |
| `ink`       | `#16202a`    | `#e8edf0`    | Words. What is picked, and what is on                                                 |
| `mute`      | `#515d68`    | `#a9b5be`    | Quieter words, and the arrow of a row                                                 |
| `line`      | `#c9d1d6`    | `#43505a`    | Lines that separate, and the frame of what is dimmed                                  |
| `wire`      | `#7b8892`    | `#7a8b96`    | The frame of what can be pressed, and lines on the map                                |
| `path`      | `#2b50c8`    | `#a6bbff`    | "Here", and what leads here: the focus, what is open, a story, the main button        |
| `path-bg`   | `#e6ebfb`    | `#2d3a63`    | The ground behind it                                                                  |
| `in`        | As `path`    | As `path`    | Incoming: what uses it                                                                |
| `in-bg`     | As `path-bg` | As `path-bg` | The ground behind it                                                                  |
| `out`       | `#006c6b`    | `#22b8b5`    | Outgoing: what it uses                                                                |
| `out-bg`    | `#dcf1f1`    | `#1e383b`    | The ground behind it                                                                  |
| `both`      | `#7d2ae8`    | `#b981ff`    | Both ways                                                                             |
| `both-bg`   | `#f0e6fd`    | `#352b52`    | The ground behind it                                                                  |
| `circle`    | `#a81f74`    | `#f7a3d0`    | A circular dependency                                                                 |
| `circle-bg` | `#fae6f1`    | `#55294a`    | The ground behind it                                                                  |
| `risk`      | `#744700`    | `#f2c46d`    | A warning, a gap                                                                      |
| `risk-bg`   | `#fbebcb`    | `#4a3a1c`    | The ground behind it                                                                  |
| `add`       | `#15632f`    | `#8fdda9`    | Lines added                                                                           |
| `add-bg`    | `#e2f3e7`    | `#23402f`    | The ground behind it                                                                  |
| `del`       | `#a02e1b`    | `#ffb3a2`    | Lines removed, removed code, links only the old code has                              |
| `del-bg`    | `#fbe7e2`    | `#4b2c27`    | The ground behind it                                                                  |

- **They keep their meaning.** The 17 colors of today have the same names, and all but one the same values. `wire` is a little lighter in dark colors than today's `#74848f`, which fell below 3 to 1 on a card that is lit. New are the four for outgoing and both ways.
- **`in` and `in-bg` have no value of their own.** They point to `path` and `path-bg`, so incoming is the blue of the page, and one row can part the two later.
- **Blue means "here, and what leads here".** The things that are blue can be told apart by their shape: the focus is a frame with a gap around it, what is open has a stripe at its left, what is lit has a frame, an arrowhead and a word, and the main button is filled.
- **`line` is never the only sign** of something that can be pressed, nor of a state.

## Contrast

How strongly two colors differ, as WCAG 2 works it out, from 1 to 1 (the same) to 21 to 1 (black on white). Each cell has the ratio in light and in dark colors, cut off after two decimals. The tables have every color on every ground that it can stand on, also pairs that nothing uses yet. A cell in **bold** is too weak: no two things may stand together like that.

### Words need at least 4.5 to 1

At every strength, also when they are dimmed. Words are never made fainter; quieter ones are in `mute`.

|          | `bg`          | `lane`        | `card`        | `path-bg`       | `out-bg`      | `both-bg`     | `circle-bg`     | `risk-bg`       | `add-bg`        | `del-bg`      |
| -------- | ------------- | ------------- | ------------- | --------------- | ------------- | ------------- | --------------- | --------------- | --------------- | ------------- |
| `ink`    | 14.93 / 13.92 | 13.86 / 12.49 | 16.48 / 10.88 | 13.84 / 9.38    | 14.04 / 10.57 | 13.68 / 10.99 | 13.85 / 9.87    | 14.00 / 9.30    | 14.29 / 9.64    | 13.83 / 10.54 |
| `mute`   | 6.10 / 7.85   | 5.66 / 7.04   | 6.74 / 6.14   | 5.66 / 5.29     | 5.74 / 5.96   | 5.59 / 6.20   | 5.66 / 5.57     | 5.72 / 5.24     | 5.84 / 5.43     | 5.65 / 5.94   |
| `path`   | 6.17 / 8.73   | 5.72 / 7.84   | 6.80 / 6.83   | 5.71 / 5.89     | 5.80 / 6.63   | 5.65 / 6.90   | 5.72 / 6.19     | 5.78 / 5.84     | 5.90 / 6.05     | 5.71 / 6.61   |
| `out`    | 5.66 / 6.71   | 5.26 / 6.03   | 6.25 / 5.25   | 5.25 / 4.52     | 5.33 / 5.10   | 5.19 / 5.30   | 5.25 / 4.76     | **5.31 / 4.49** | 5.42 / 4.65     | 5.25 / 5.08   |
| `both`   | 5.65 / 5.98   | 5.24 / 5.36   | 6.23 / 4.67   | **5.23 / 4.03** | 5.31 / 4.54   | 5.17 / 4.72   | **5.24 / 4.24** | **5.29 / 3.99** | **5.40 / 4.14** | 5.23 / 4.52   |
| `circle` | 6.11 / 8.68   | 5.67 / 7.79   | 6.74 / 6.79   | 5.66 / 5.85     | 5.74 / 6.59   | 5.60 / 6.85   | 5.67 / 6.16     | 5.73 / 5.80     | 5.84 / 6.01     | 5.66 / 6.57   |
| `risk`   | 7.19 / 10.08  | 6.68 / 9.05   | 7.94 / 7.88   | 6.67 / 6.79     | 6.76 / 7.65   | 6.59 / 7.96   | 6.67 / 7.15     | 6.75 / 6.73     | 6.88 / 6.98     | 6.66 / 7.63   |
| `add`    | 6.66 / 10.23  | 6.18 / 9.18   | 7.34 / 8.00   | 6.17 / 6.89     | 6.26 / 7.76   | 6.10 / 8.08   | 6.17 / 7.25     | 6.24 / 6.83     | 6.37 / 7.08     | 6.16 / 7.74   |
| `del`    | 6.56 / 9.55   | 6.08 / 8.57   | 7.23 / 7.47   | 6.08 / 6.44     | 6.16 / 7.25   | 6.01 / 7.55   | 6.08 / 6.78     | 6.15 / 6.38     | 6.27 / 6.62     | 6.07 / 7.23   |

The pairs in bold are never needed: what is lit has the ground of its own direction, and a warning or a circle has its own words.

Words and signs on a filled shape are always in `bg`:

|      | `ink`         | `mute`      | `path`      |
| ---- | ------------- | ----------- | ----------- |
| `bg` | 14.93 / 13.92 | 6.10 / 7.85 | 6.17 / 8.73 |

### Frames, lines and marks need at least 3 to 1

That goes for the frame of what can be pressed, for each frame or line that shows a state, for dots, rings, ticks and arrows, and for the focus. A frame counts against both of its sides. A tint can't reach it: it has 1.00 to 1.49 to 1 against the ground around it, so it never says anything alone. A frame, a stripe or a word always says the same.

|          | `bg`          | `lane`        | `card`        | `path-bg`    | `out-bg`      | `both-bg`     | `circle-bg`  | `risk-bg`    | `add-bg`     | `del-bg`      |
| -------- | ------------- | ------------- | ------------- | ------------ | ------------- | ------------- | ------------ | ------------ | ------------ | ------------- |
| `ink`    | 14.93 / 13.92 | 13.86 / 12.49 | 16.48 / 10.88 | 13.84 / 9.38 | 14.04 / 10.57 | 13.68 / 10.99 | 13.85 / 9.87 | 14.00 / 9.30 | 14.29 / 9.64 | 13.83 / 10.54 |
| `mute`   | 6.10 / 7.85   | 5.66 / 7.04   | 6.74 / 6.14   | 5.66 / 5.29  | 5.74 / 5.96   | 5.59 / 6.20   | 5.66 / 5.57  | 5.72 / 5.24  | 5.84 / 5.43  | 5.65 / 5.94   |
| `wire`   | 3.29 / 4.66   | 3.05 / 4.18   | 3.63 / 3.64   | 3.05 / 3.14  | 3.09 / 3.53   | 3.01 / 3.68   | 3.05 / 3.30  | 3.08 / 3.11  | 3.15 / 3.22  | 3.05 / 3.52   |
| `path`   | 6.17 / 8.73   | 5.72 / 7.84   | 6.80 / 6.83   | 5.71 / 5.89  | 5.80 / 6.63   | 5.65 / 6.90   | 5.72 / 6.19  | 5.78 / 5.84  | 5.90 / 6.05  | 5.71 / 6.61   |
| `out`    | 5.66 / 6.71   | 5.26 / 6.03   | 6.25 / 5.25   | 5.25 / 4.52  | 5.33 / 5.10   | 5.19 / 5.30   | 5.25 / 4.76  | 5.31 / 4.49  | 5.42 / 4.65  | 5.25 / 5.08   |
| `both`   | 5.65 / 5.98   | 5.24 / 5.36   | 6.23 / 4.67   | 5.23 / 4.03  | 5.31 / 4.54   | 5.17 / 4.72   | 5.24 / 4.24  | 5.29 / 3.99  | 5.40 / 4.14  | 5.23 / 4.52   |
| `circle` | 6.11 / 8.68   | 5.67 / 7.79   | 6.74 / 6.79   | 5.66 / 5.85  | 5.74 / 6.59   | 5.60 / 6.85   | 5.67 / 6.16  | 5.73 / 5.80  | 5.84 / 6.01  | 5.66 / 6.57   |
| `risk`   | 7.19 / 10.08  | 6.68 / 9.05   | 7.94 / 7.88   | 6.67 / 6.79  | 6.76 / 7.65   | 6.59 / 7.96   | 6.67 / 7.15  | 6.75 / 6.73  | 6.88 / 6.98  | 6.66 / 7.63   |
| `add`    | 6.66 / 10.23  | 6.18 / 9.18   | 7.34 / 8.00   | 6.17 / 6.89  | 6.26 / 7.76   | 6.10 / 8.08   | 6.17 / 7.25  | 6.24 / 6.83  | 6.37 / 7.08  | 6.16 / 7.74   |
| `del`    | 6.56 / 9.55   | 6.08 / 8.57   | 7.23 / 7.47   | 6.08 / 6.44  | 6.16 / 7.25   | 6.01 / 7.55   | 6.08 / 6.78  | 6.15 / 6.38  | 6.27 / 6.62  | 6.07 / 7.23   |

**At the strength `further`,** laid over what is behind them. What is further on has no tint and stands on none, so there are three grounds:

|        | `bg`        | `lane`      | `card`      |
| ------ | ----------- | ----------- | ----------- |
| `path` | 3.34 / 5.01 | 3.20 / 4.62 | 3.51 / 4.18 |
| `out`  | 3.16 / 3.96 | 3.05 / 3.69 | 3.35 / 3.34 |
| `both` | 3.37 / 3.62 | 3.24 / 3.37 | 3.56 / 3.06 |

**A line under the mouse,** against the band that is behind it then. The column is the ground under the band:

|          | `bg`         | `lane`      |
| -------- | ------------ | ----------- |
| `ink`    | 10.18 / 8.96 | 9.55 / 8.04 |
| `path`   | 4.20 / 5.62  | 3.94 / 5.05 |
| `out`    | 3.86 / 4.32  | 3.62 / 3.88 |
| `both`   | 3.85 / 3.84  | 3.61 / 3.45 |
| `circle` | 4.16 / 5.58  | 3.91 / 5.01 |
| `del`    | 4.47 / 6.15  | 4.19 / 5.52 |

**What lies on the glow of a pick,** against the glow: the frame of the pick, the focus, the lines that end at it, the tick and the number of a step at its corners, and the small "Focus" below a card without a box. The column is the ground under the glow:

|        | `bg`        | `lane`      |
| ------ | ----------- | ----------- |
| `ink`  | 8.90 / 8.23 | 8.33 / 7.38 |
| `path` | 3.67 / 5.16 | 3.44 / 4.63 |
| `out`  | 3.37 / 3.97 | 3.16 / 3.56 |
| `both` | 3.36 / 3.53 | 3.15 / 3.17 |

On the tint of a section around a card in focus, where a piece can be picked, the frame has at least 5.76 to 1 and the focus 3.41. No word lies on the glow, and nothing else does: it is [cut out](#the-glow-of-a-pick) around everything that isn't part of the pick.

### Below 3 to 1, on purpose

| What              | On                          | Light | Dark | Why                                                                                                                                                                                             |
| ----------------- | --------------------------- | ----- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `line`            | `bg`                        | 1.40  | 1.98 | It only separates two parts, or frames what is dimmed                                                                                                                                           |
| `line`            | `lane`                      | 1.30  | 1.77 | The frame of a card or file that is dimmed                                                                                                                                                      |
| `line`            | `card`                      | 1.54  | 1.54 | It only separates two parts                                                                                                                                                                     |
| `line`            | `path-bg`                   | 1.29  | 1.33 | It only separates the bar of an open link from the code below it                                                                                                                                |
| `line`            | `circle-bg`                 | 1.30  | 1.40 | It only separates the bar of a circle from the code below it                                                                                                                                    |
| `del` at `faint`  | `bg`                        | 1.51  | 1.58 | A line between two folders that only the old code has, on today’s map by folder. On the new map it is `wire` like the others while something is picked                                          |
| `del` at `faint`  | `lane`                      | 1.49  | 1.58 | A line that only the old code has, on today’s map by story. On the new map it is `wire` like the others while something is picked                                                               |
| `path` at `faint` | `bg`                        | 1.46  | 1.55 | The band behind a line under the mouse. The line on it has 3 to 1 against it, as above, but for the two below                                                                                   |
| `path` at `faint` | `lane`                      | 1.45  | 1.55 | The band behind a line under the mouse. The line on it has 3 to 1 against it, as above, but for the two below                                                                                   |
| `wire`            | `path` at `faint` on `bg`   | 2.25  | 2.99 | An ordinary line under the mouse, until it turns `ink` with DT-055 (#106). The band says which line it is. Today's page has the band over the line and not behind it, which gives 2.67 and 3.43 |
| `wire`            | `path` at `faint` on `lane` | 2.11  | 2.69 | The same on a box. On today's page 2.50 and 3.08                                                                                                                                                |
| `wire` at `faint` | `bg`                        | 1.28  | 1.31 | A line that has nothing to do with the pick                                                                                                                                                     |
| `wire` at `faint` | `lane`                      | 1.27  | 1.32 | A line that has nothing to do with the pick                                                                                                                                                     |
| `ink`             | `path`                      | 2.42  | 1.59 | The frame of the main button under the mouse, against the button itself. Against the page around it, it has more than 13                                                                        |
| `ink` at `glow`   | `bg`                        | 1.67  | 1.69 | The glow itself. The thickest frame says the same, and a stronger glow would be too strong for the lines that end at the pick                                                                   |
| `ink` at `glow`   | `lane`                      | 1.66  | 1.69 | The glow itself. The thickest frame says the same, and a stronger glow would be too strong for the lines that end at the pick                                                                   |
| `lane`            | `bg`                        | 1.07  | 1.11 | Two grounds. A box also has a frame in `wire`                                                                                                                                                   |

What is dimmed can still be pressed, although its frame or its line is this faint. That is what dimmed means: it has nothing to do with the pick. Its words keep 4.5 to 1, and under the mouse or with the focus it looks as strong as everything else.

Not in these tables, because there is nothing to see: a filled shape against a frame in its own color, the gap between the two frames of a circle, and the sign of an empty tick.

### When colors look alike

With red-green blindness, two of the three directions can look almost the same. Their distance is then 2 to 5, where it is 13 to 21 for other readers (in OKLab, times 100). That is why each of them also has an arrowhead and a word.

## The states

Each state looks the same on everything that has it. The names in the last column are a proposal: the ticket that builds a component may choose better ones, but a state is always in the page's structure and not only in its colors, so that a screen reader and a test can tell it.

| State                         | Look                                                                                                                                                                                                                                                                                                                                                                                                                                                     | In high contrast colors                                                              | What carries it                                                                                                                                                  |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normal                        | `card` behind, a `frame` in `wire`, words in `ink`. A box has `lane` behind                                                                                                                                                                                                                                                                                                                                                                              | Frame and words in the color of text                                                 | —                                                                                                                                                                |
| Under the mouse               | The frame turns `ink`, as wide and as dashed as it was. What is on turns `mute`. A row gets `lane` behind it, and the arrow of one that opens turns `ink`. The underline of a link gets as thick as `lit`, in the color of its words. A line on the map has a band in `path` at `faint` behind it. It has full strength then, is one step wider, and turns `ink` if it was in `wire`, and the two things it links get a frame as thick as `lit` in `ink` | The frame and the arrow get the color of a selection. An underline only gets thicker | `:hover`                                                                                                                                                         |
| Focus                         | A frame as thick as `strong` in `path`, `hair` outside the outermost frame, or inside it where it would be cut off. A line on the map has it along both sides in place of the band, and otherwise looks as under the mouse                                                                                                                                                                                                                               | The same, in the color of a selection                                                | `:focus-visible`. On a card and on the title of a box `:focus`: after a press of the mouse the map moves the focus there itself, and the reader has to see where |
| Held down                     | As under the mouse, with `lane` in place of `card`. The main button turns `ink`                                                                                                                                                                                                                                                                                                                                                                          | As under the mouse                                                                   | `:active`                                                                                                                                                        |
| On                            | `ink` behind, words in `bg`                                                                                                                                                                                                                                                                                                                                                                                                                              | The colors of a selection, words and ground                                          | `aria-pressed`, in a switch `aria-checked`, on "+ 3 more" `aria-expanded`                                                                                        |
| Here, a section tab           | `card` behind, a frame in `wire`, weight 600                                                                                                                                                                                                                                                                                                                                                                                                             | A frame as thick as `lit`                                                            | `aria-current="page"`                                                                                                                                            |
| Picked, on the map            | A frame as thick as `strong` in `ink` with [the glow](#the-glow-of-a-pick) around it, `card` behind, and the name in weight 600. The box around it has a frame as thick as `lit` in `ink`, and no glow. A line turns `ink`, one step wider, with the glow along both its sides, and the two things it links get a frame as thick as `lit` in `ink`. Its dashes stay                                                                                      | The same frames, without the glow. A line is the only one at full strength           | `data-is-picked`, and "picked" in its name. Not `aria-pressed`: that promises that a second press lets go of it, and here Enter on it is "Focus"                 |
| Shown by "Show only"          | A frame as thick as `lit` in `ink`. A file and a box say how many of their cards: "3 of 22"                                                                                                                                                                                                                                                                                                                                                              | The same                                                                             | `data-has-fact`, as today, and the fact in its name                                                                                                              |
| Open beside the map           | A frame in `path`, with a `stripe` in its place at the left, and `path-bg` behind                                                                                                                                                                                                                                                                                                                                                                        | The stripe                                                                           | `aria-current="true"`                                                                                                                                            |
| Lit                           | A frame as thick as `lit` and a tint, both in the color of the direction, and "in", "out" or "in + out" in that color and in weight 600. A box has the frame, but no tint                                                                                                                                                                                                                                                                                | The frame and the word, in one color                                                 | `data-lit="in"`, `"out"` or `"both"`, and the word in its name                                                                                                   |
| Further on                    | A frame as thick as `link` in the same color at `further`. No tint, and the word in `mute`                                                                                                                                                                                                                                                                                                                                                               | The same, fainter                                                                    | `data-is-further` beside `data-lit`, and "further on, 2 steps away" in its name                                                                                  |
| In a story                    | Lit in `path`, with the number of its step, or on a file "20 of 22". The step the reader is at is the pick, and looks like it. Where only its file can be seen, that has the number                                                                                                                                                                                                                                                                      | As lit                                                                               | `data-lit="story"`, and "step 7 of the story" in its name                                                                                                        |
| In a circle                   | A `frame` in `circle`, a gap of `hair`, and around it a second one as thick as `lit`. `circle-bg` behind                                                                                                                                                                                                                                                                                                                                                 | Both frames                                                                          | `data-lit="circle"`, and "circular" in its name                                                                                                                  |
| Dimmed                        | Words in `mute`, `lane` behind, the frame in `line`. A chip has a frame in `line` in place of its ground, dots and rings are in `wire`, a tick in `mute`. A line on the map keeps its width and its dashes, in `wire` at `faint`                                                                                                                                                                                                                         | Words, dots and frame in the gray of the system                                      | `data-is-dimmed`. Its name says nothing about it, because the others say what they are                                                                           |
| Unchanged code                | `lane` behind, words in `mute`, a dashed frame as thick as `link` in `wire`                                                                                                                                                                                                                                                                                                                                                                              | The dashed frame                                                                     | `data-kind="unchanged"`, and "unchanged" in its name                                                                                                             |
| Removed code                  | `del-bg` behind, and the name in `del` with a line through it                                                                                                                                                                                                                                                                                                                                                                                            | The line through the name                                                            | `data-kind="removed"`, and "removed" in its name                                                                                                                 |
| Reviewed                      | A tick at the top left. On a file of which only some cards are, "✓ 7"                                                                                                                                                                                                                                                                                                                                                                                    | The tick, in the colors of a selection                                               | "reviewed" in its name, on a file "7 of 22 reviewed"                                                                                                             |
| With a warning                | A ring in place of its dot, and chips where it shows its details. A file and a box have the ring when one of their cards has a warning                                                                                                                                                                                                                                                                                                                   | The ring, in the color of text                                                       | The warnings in its name                                                                                                                                         |
| A line only the old code has  | In `del`, with the dashes `old`. While something is picked it has the color and strength of the pick, and only the dashes tell                                                                                                                                                                                                                                                                                                                           | The dashes                                                                           | "only in the old code" in its name                                                                                                                               |
| A line through unchanged code | The dashes `through`                                                                                                                                                                                                                                                                                                                                                                                                                                     | The dashes                                                                           | "through unchanged code" in its name                                                                                                                             |
| Off                           | A dashed frame in `wire`, words in `mute`. It stays where it is, can be reached, and says why                                                                                                                                                                                                                                                                                                                                                            | Words and dashed frame in the gray of the system                                     | `aria-disabled`, with `aria-describedby` for the reason                                                                                                          |

**More than one at once**

A card can be removed, lit, reviewed and under the mouse at the same time. Each part of its look then has an order, and the first state that holds decides:

| Part                       | Order                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ground of a card or a file | Dimmed `lane`; further on `card`, or `lane` for unchanged code; removed `del-bg`; picked `card`; lit, in a story or in a circle its tint; open `path-bg`; unchanged `lane`; and else `card` |
| Frame                      | Picked; around what is picked; in a circle; lit or in a story; further on; shown by "Show only"; dimmed; open; unchanged; and else the normal one                                           |
| Color of the name          | Dimmed `mute`; removed `del`; unchanged `mute`; and else `ink`                                                                                                                              |

- **These always stay:** the dashes of unchanged code, the line through a removed name, the word of a direction, the tick, the number of a step, and the ring of a warning.
- **Under the mouse** only the color of the frame changes, so what is lit can still be told by its width, its tint and its word. While it is held down it keeps its tint too. A frame that has the color already, as that of a pick, stays as it is, and only the pointer tells. In high contrast colors that goes for what is lit.
- **Only the pick glows,** and only one thing in a view. The box around it, the two ends of a picked line, and what "Show only" shows have a frame in `ink` too. So the glow is what tells at a glance which one was picked. It is the same on a box, a file, a card and a line. While a circle is lit nothing glows, because no single card of it was picked.
- **Where the picked card can't be seen,** what stands for it looks picked, with the glow: its file on the map with boxes, its folder while that is closed, and its group beside the one in focus. Where the card can be seen, its file and its folder are only the box around it.
- **A card in focus** has the glow until a piece in a section around it is picked. Then that piece has it, and the card in focus a frame as thick as `lit` in `ink`. A group in focus that is the pick itself has no frame that could glow: its title names it, and it looks as with nothing picked.
- **A picked line** takes the place of what was picked before: everything but the line and its two ends is dimmed. By folder, a line between two folders lights the links behind it too, as today, and only the line itself glows. With the focus, there is a gap of `hair` at both its sides, and then the frame of the focus. The glow lies below all of that, and is seen in the gap.
- **Picked and open** is the usual case on the new map, because picking a card opens its code. It then looks picked, without the stripe. The stripe is for code that is open while something else is picked.
- **Lit, further on or in a circle, and shown by "Show only" too:** it keeps its frame, and gets a second one around it, as thick as `lit` in `ink`.
- **Picked or lit, but without the fact of "Show only":** it keeps its look, as today. While something is picked, the pick says what is dimmed.
- **A box and "+ 34 more"** always have `lane` behind.
- **The focus** lies outside of every frame, also of the second one of a circle. The gap between them tells the two apart, in high contrast colors too, where they have one color.
- **Dashed means "not part of this":** on a card that its code didn't change, on a button that there is nothing to press.

## Components

Those in the first two tables are shared, and so is the frame of a card and of a box with its states: DT-048 (#97) builds each once, in `packages/web/src/ui/`. What stands in a card or a box, and the rest of the map, stays with the map. So does the glow of a pick, which lies below the lines. All that can be pressed also have the states normal, under the mouse, focus and held down, so the tables only name the others.

**With its styles in a file next to it:** the section tab, in `section-tabs.tsx`. The styles of the others are in `packages/web/src/app/styles.css`. How such a component is written is in [`packages/web/README.md`](../../packages/web/README.md#how-a-shared-component-is-written).

### Things to press

| Component                    | When to use it                                                                                                                                                                                                                                                                                                                                                         | Role and name                                                                                         | Other states    | Takes the place of                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Main button**              | The next step a view asks for: "Open the map", and "Focus" as long as a box, a file or a card is picked that isn't in focus already. "Focus" stands in the bar right after the label of the pick, and small beside the pick itself: in the title of its box, or `tight` below a card that has no box, at its right end. For a piece in a section it is only in the bar | `button`, or `a` when it leads to another section                                                     | Off             | "Open the map" in the overview, which looks like every button                                                     |
| **Button**                   | Every other action, and what is on or off by itself: "Other links", "Reviewed"                                                                                                                                                                                                                                                                                         | `button`                                                                                              | On, off         | `.button` in `tool.tsx` and what is made of it                                                                    |
| **Small button**             | The same where a row is low: on a card, in a box, and in the head of the panel when the window is low                                                                                                                                                                                                                                                                  | `button`. Its name says more where its words are short, as "Path of story 3"                          | On, off, dimmed | `.path-button`, `.use-row`, and `.button` in `.panel-head` when the window is low                                 |
| **Switch**                   | One of two to four choices, when exactly one holds: "Boxes of files", "Every card", "By folder"                                                                                                                                                                                                                                                                        | `radiogroup` with a title, and a `radio` for each choice: one stop for Tab, and the arrow keys choose | On              | "Compact" and "Detailed", and "One column" and "Side by side", which are two buttons each. "By folder" on the map |
| **Section tab**              | The sections of the page                                                                                                                                                                                                                                                                                                                                               | `a` in a `nav` with the name "Sections"                                                               | Here            | `.section-links a`                                                                                                |
| **Link in a text**           | A place that a sentence or a list leads to                                                                                                                                                                                                                                                                                                                             | `a`, or `button` when it opens something on the same page                                             | —               | `.text-link`, also in `.story h3` and `.hidden-lines`                                                             |
| **Row that opens**           | A line of a list that holds more, and the title of a box that opens                                                                                                                                                                                                                                                                                                    | `summary`, or `button` with `aria-expanded`                                                           | Open            | `summary.row`, `.text-link[aria-expanded]`, `.story-box h2 button`                                                |
| **Row that leads somewhere** | A line of a list that is a way to another place: a section, from the overview, and each piece in the reading order                                                                                                                                                                                                                                                     | `a`, or `button` when it opens something on the same page                                             | —               | `a.row`, `button.row`                                                                                             |
| **Chip to press**            | A fact on a card that does something: "circular" lights the circle. On a card without chips the word is a link                                                                                                                                                                                                                                                         | `button`, with the whole circle in its name                                                           | On, dimmed      | `.circle-button`                                                                                                  |

**What shows that it can be pressed**

- A button, a switch, a card, a file and a box: their frame in `wire`. It has 3 to 1 against what is around it and against its own ground.
- The main button: its filled shape. A chip to press: a frame in the color of its words.
- A link: its underline. A row that opens: its arrow. A row that leads somewhere: its name, underlined as a link. A section tab: its place in the row at the top, and the frame of the one that is open.

### Marks and small parts

| Component            | What it is for                                                                                                                                                | Role and name                                                             | States                                        | Takes the place of                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Dot**              | A piece of changed code, larger for more changed lines. As a ring: it has a warning                                                                           | Not read out (`aria-hidden`): what holds it says it in words              | Normal, warning, dimmed                       | `.dot`, `.dot-warned`                                                                                       |
| **Tick**             | Reviewed, on the corner at the top left. On a file of the new map also "✓ 7", when only some of its cards are                                                 | Not read out, as above                                                    | Normal, dimmed; on a button also empty        | `.reviewed-sign`                                                                                            |
| **Number of a step** | Which step of the story a card is, on the corner at the top right. It has the shape of a tick                                                                 | Not read out: "step 7 of the story" is in the name of what holds it       | In `path`; the step the reader is at in `ink` | New                                                                                                         |
| **Count on a box**   | How much of a story or a folder is reviewed: "2 of 5 reviewed", on the edge of its box. Its frame is in `line`, because it can't be pressed                   | Words that describe the title of the box                                  | —                                             | `.reviewed-count`                                                                                           |
| **Chip**             | A short fact or warning on a card or in a list                                                                                                                | Words, in a list with a name such as "Warnings in this story"             | Fact, warning, dimmed                         | `.chips li`, `.chip`, `.chip-plain`, `.story-warnings li`                                                   |
| **Line counts**      | Lines added and removed: "+31 −0"                                                                                                                             | Not read out: "31 lines added, 0 removed" is in the name of what holds it | Normal, dimmed                                | `.line-counts`, `.lines-added`, `.lines-removed`                                                            |
| **Note**             | A few sentences about the code beside it, and what to do when something failed                                                                                | `note`; when something failed `alert`                                     | Plain, warning, failed                        | `.code-notes > li`, `p[role=note]`, the page of `failure.tsx`                                               |
| **Code in a text**   | A name, a path or a piece of code inside a sentence                                                                                                           | Words                                                                     | Normal, quiet for a path                      | `.code-name`, `.place`, `.source`, a bare `code` in two files, and the code font written out in five places |
| **Group of tools**   | Buttons and switches that belong together, with their title                                                                                                   | `group`, named by its title                                               | —                                             | `.tools`                                                                                                    |
| **Legend**           | What the signs on this view mean, and only those that are on it. What is picked isn't one of them, because the bar names it, but in a story "You are here" is | A section with a title and a list. The samples aren't read out            | —                                             | `.legend`, `.map-legend`, `.card-sample`                                                                    |

### On the map

**The line between two boxes** is in `packages/web/src/map/boxes/box-line.tsx`, with its styles next to it. The page doesn't show it yet: that comes with the map with boxes of files, DT-054 (#105), and its colors for a pick with DT-055 (#106).

| Component                     | What it is for                                                                                                                                                                                                                                      | Role and name                                                                                                                                                                                                     | Other states                                                                                                                                                                                                                                  | Takes the place of                                                                    | Ticket                                     |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------ |
| **Card**                      | One piece of code                                                                                                                                                                                                                                   | `button`. Its name has the code, its file, what changed, its warnings, and each state in words. A button can't hold another one or a list, so a chip to press lies over the card, beside it in the page, as today | Picked, open, lit, further on, in a story, in a circle, shown, dimmed, unchanged, removed, reviewed, with a warning. Round where it stands for code of another story, until DT-059 (#110)                                                     | `.card`                                                                               | DT-048 (#97), DT-055 (#106)                |
| **File in a box**             | One file, with its number of cards                                                                                                                                                                                                                  | `button`, named like a card                                                                                                                                                                                       | The same, but never round                                                                                                                                                                                                                     | New                                                                                   | DT-054 (#105), DT-055 (#106)               |
| **Box**                       | A group of files, a file of a group in focus, a folder. Their titles tell them apart: a group has a name and "37 cards", a file its file name and a bare number, a folder an arrow and its path, and a story of today's map an arrow and its number | `group`, named by its title and its kind: "group", "file", "folder". The title is a `button` that picks it, or opens a folder                                                                                     | Picked, around what is picked, lit, further on, in a story, in a circle, shown, dimmed, reviewed, with a warning; a file in focus also unchanged and removed. Lit both ways it says "4 in" in `in` and "1 out" in `out`, in a frame in `both` | `.story-box`, `.folder-box`                                                           | DT-048 (#97), DT-054 (#105), DT-055 (#106) |
| **Line**                      | The links between two boxes or cards                                                                                                                                                                                                                | `button`, as "Folder and MapState, 15 links"                                                                                                                                                                      | One of four widths; picked, lit, further on, in a circle, dimmed; old code only, through unchanged code. The link that is pressed is the pick, so it stays lit                                                                                | `.line`, `.path-lines`, `.line-head`, `.pressable-line`, `.line-ring`, `.lines-other` | DT-054 (#105), DT-055 (#106)               |
| **Label of the pick**         | What is picked, in focus or read. It stands first in the bar above the map, or right after "Back to the map"                                                                                                                                        | `status`. It looks like something that is on, but it isn't a button and is no stop for Tab                                                                                                                        | —                                                                                                                                                                                                                                             | `.map-status`                                                                         | DT-055 (#106)                              |
| **Story button**              | One for each story that fits in a row above the bar, and always one for the story that is read. The last button says how many more there are and opens them: "+ 3 more"                                                                             | A button with the number and the name of the story                                                                                                                                                                | On; "+ 3 more" also open                                                                                                                                                                                                                      | New                                                                                   | DT-059 (#110)                              |
| **Title of a group in focus** | Its name, what it is, and what it holds. It stays while the view is dragged                                                                                                                                                                         | A heading. It gets the focus when the group opens                                                                                                                                                                 | —                                                                                                                                                                                                                                             | New                                                                                   | DT-056 (#107)                              |
| **Group beside it**           | A group that is linked with the one in focus. Those at one side stand under a title in `label`, weight 600 and `mute`, such as "Groups that mostly use it"                                                                                          | `button`, which picks it                                                                                                                                                                                          | Picked, lit, further on, or dimmed with "no link found". With nothing picked it is lit by how it is linked with the group in focus                                                                                                            | New                                                                                   | DT-056 (#107)                              |
| **Section**                   | What uses a card in focus, what it uses, and what goes both ways. Three dots before the name of a file say that the link runs through unchanged code without a card                                                                                 | `group`, named by its title: "Outgoing: uses 2"                                                                                                                                                                   | One for each direction                                                                                                                                                                                                                        | New                                                                                   | DT-057 (#108)                              |
| **"+ 34 more"**               | How much is further on behind a section, and how far                                                                                                                                                                                                | `button`                                                                                                                                                                                                          | Its frame is that of further on                                                                                                                                                                                                               | New                                                                                   | DT-057 (#108)                              |

### Parts with one place

Their styles move next to them with DT-050 (#99).

| Part                          | How it looks                                                                                                                                                                                                                                                                                  | Today                                                                                         |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Column of text, and its lists | At most 860 wide, with `section` above and below and `part` at its sides. The words below its title are in `lead` and `mute`, and the size of the change is in `heading`. Each entry of a list has a `line` above, and `inside` above and below its words                                     | `.column`, `.intro`, `.size`, `.entries`, `.column > details`                                 |
| Story in the overview         | Its name in `lead`, its size and its chips, with a `line` above. Its dots stand on a line in `wire` as thick as `lit`, each 130 wide with its name in `caption` below. A long story has only the dots                                                                                         | `.story`, `.named-dots`, `.dot-cell`, `.bare-dots`                                            |
| Quieter words                 | In `mute`, and as large as the words around them                                                                                                                                                                                                                                              | `.note`, `.count`, `.name-part`, `.card-row-place`, `.card-row-words`, `.number`, `.line-end` |
| Head of the page              | The name of the app in `lead`, the section tabs, and a `line` below                                                                                                                                                                                                                           | `.app-header`, `.app-name`                                                                    |
| Frame of the map              | A `frame` in `line` with the corner `box`. It only separates                                                                                                                                                                                                                                  | `.react-flow`                                                                                 |
| Code panel                    | A box in `card`. Its head has buttons, small ones when the window is low, and a `line` below                                                                                                                                                                                                  | `.code-panel`, `.panel-head`, `.panel-tools`, `.code-tools`                                   |
| Bar of a link, or of a circle | `path-bg` or `circle-bg` behind, `near` above and below, `apart` at its sides, and a `line` below                                                                                                                                                                                             | `.link-bar`                                                                                   |
| Circle, written out           | A line in `wire` as thick as `lit` at the left of its names. In the panel its steps have numbers, each with its line of code                                                                                                                                                                  | `.circle`, `.circle-steps`                                                                    |
| Grip of the panel             | A line in `wire` that turns `path` under the mouse. The area to press is as wide as `press-small`. A `separator` that says the width of the panel                                                                                                                                             | `.panel-grip`, 12 wide                                                                        |
| Marks in code                 | Added lines on `add-bg` and removed ones on `del-bg`, with `+` and `−`. A gap has `risk-bg` and an underline. The place of a link has `path-bg` and a frame, the link that is open is filled with `path`, and its line has a `stripe`. What can't be printed is written out, in `bg` on `ink` | `.code-table`, `.sign`, `mark[data-place]`, `mark[data-gap]`, `.opened-line`, `.escape`       |
| Words between lines of code   | A row on `lane` in `mute`; for a gap on `risk-bg` in `risk`; for the place of a link on `path-bg` in `ink`, with a `stripe` when it is open                                                                                                                                                   | `.label-row`, `.gap-row`, `.place-row`                                                        |
| Lines that aren't shown       | `lane` behind words in `mute`, with a link that shows them                                                                                                                                                                                                                                    | `.hidden-lines`                                                                               |

The other classes of today's styles only put these parts in their places, and have no look of their own.

## The rules

### Color never stands alone

Who can't tell two colors apart, or sees the page in the colors of their system, still sees every difference (R15).

| What                          | Color                                                                | What else says it                                                               |
| ----------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Incoming, outgoing, both ways | `in`, `out`, `both`                                                  | The arrowhead, and the word "in", "out" or "in + out"                           |
| Further on                    | The same three, at `further`                                         | A thinner frame and a thinner line. A box says "20 further on, in"              |
| In a circle                   | `circle`                                                             | Two frames, long dashes on its lines, and "Circular dependency"                 |
| A warning                     | `risk`                                                               | A ring in place of a dot, and words                                             |
| Lines added and removed       | `add`, `del`                                                         | `+` and `−`                                                                     |
| Removed code                  | `del`                                                                | A line through the name                                                         |
| A link only the old code has  | `del`; while something is picked, the color and strength of the pick | Dashes                                                                          |
| Unchanged code                | `mute`                                                               | A dashed frame                                                                  |
| Dimmed                        | `mute`, `line`                                                       | No word such as "in", and a line that is hardly there                           |
| Picked                        | `ink`                                                                | The thickest frame on the map, or both ends of a line framed, and the only glow |
| Open beside the map           | `path`                                                               | The stripe                                                                      |
| On                            | `ink`                                                                | Light and dark change places                                                    |
| Focus                         | `path`                                                               | A gap between the frame and the thing                                           |

### Which button when

- **Main button:** the one next step a view asks for. At most one step in a view, and often none. "Focus" is one step, although it stands in the bar and beside the pick. Never for going back, for letting go of something, or for changing how things look.
- **Button:** every other action, and what can be on or off by itself.
- **Small button:** the same, where a row is too low for a button.
- **Switch:** when exactly one of two to four things holds. The map has four until "By story" goes with DT-059 (#110). When more than one can hold, each is a button that is on or off.
- **Link:** in a sentence or a list, when it leads to a place.
- **Off:** when an action can't be done now. It stays where it is, can be reached with Tab, and says why. What can never be done in this change isn't there at all.

### The smallest size of something that can be pressed

- **`press-small`, both ways,** is the least, as WCAG 2.2 asks for (2.5.8): on the map at 100 %, in the head of the panel when the window is low, and for a link on a line of its own. Everything else is as high as `press`.
- **"circular" on a card** is lower than that to look at, like every chip. What can be pressed is its whole row on the card, 24 high, as today.
- **A link inside a sentence** is as high as its line, and needs no more.
- **A line on the map** can be pressed 14 pixels wide, as today, and 32 when the map is zoomed far out. Its links are in the code panel too, which is what WCAG asks for then.
- **On a map that is zoomed out** things get smaller than that. WCAG allows it as long as a circle of 24 around the middle of each touches neither another thing to press nor its circle. Two files in a box are 36 apart from middle to middle, so that holds from a zoom of 67 % on. With detailed files it holds from 54 % on: there the first file is nearest to the title of its box, 45 apart. For that the title has to be a button as high as `press-small`, and not the whole strip.
- **Below that zoom** the lists of the page and of the code panel open the same code, which WCAG allows as well, and zooming in helps. The biggest change tried here is just below it when the row of stories stands above its map.
- **Smaller today:** the grip of the panel, 12 pixels wide, and links that stand alone in a list, about 22 high.

### Signs

- There are few: the arrow of a row, the tick, the dot and the ring, the head of a line, the small dot where a line between two boxes starts, the three dots of a link through unchanged code, and `+` and `−`. A new one needs a word that is no shorter than itself.
- The page draws them itself, each in the color of what it says: a ring in `risk`, the head of a line in the color of its line, the arrow of a row in `mute`. There is no icon font and no icon package.
- An arrow is as large as `icon-arrow`, a tick as large as `icon-sign`, and both are drawn as thick as `lit`.
- A sign is never alone: there is a word beside it, or it has a name for a screen reader.

### Words

- **Short and plain,** in American spelling, with a capital only at the start and in names. Today's page still says "analysed" in two places, `overview.tsx` and `words.ts`.
- **A button starts with what it does:** "Open the map", "Show only this code". A choice is named after what it shows: "Compact", "By folder".
- **No period** on a button, a label, a heading or a chip. A sentence has one.
- **The same thing has the same word everywhere:** a piece of code, a story, a link, a gap, a warning, incoming and outgoing, further on.
- **Numbers are digits** and say what they count: "38 cards", "2 of 5 reviewed". A percent sign follows its number at once: "69%". Lines removed have a real minus sign.
- **Quotes and apostrophes are curly:** “ ” and ’.
- **Honest about what is missing:** "not given", "at least 14", "no link found". Never "none" when it isn't known.
- **No blame, and always a next step:** say what happened, then what to do. "DiffThread doesn’t answer", and below it which command to run again.

### What moves

- Only two things move: the arrow of a row that opens (`quick`), and the view of the map (`move` or `far`). For something that is in sight already, the map stays where it is.
- Sizes, colors and places of cards change at once, and so does the map when the reader drags it, scrolls, or moves it with the arrow keys. The glow of a pick is there at once too, and stays still.
- For a reader who asked their system for less motion, everything happens at once, also what React Flow moves.
- A movement of the map stops where it is when the reader drags, scrolls, zooms or moves the map with a key. A step to another place in the middle of one ends where the same step ends after it, so nothing depends on how fast the reader goes on. DT-051 (#100) builds this.

### High contrast colors

Some readers let their system choose all colors. The page then has only five, so each name points to one of them:

| Names                                                   | Color of the system                         |
| ------------------------------------------------------- | ------------------------------------------- |
| `bg`, `lane`, `card` and the ground of every tint       | `Canvas`                                    |
| `ink`, `mute`, `wire`, `risk`, `add`, `del`             | `CanvasText`                                |
| `line`, and the words and dots of what is dimmed or off | `GrayText`                                  |
| `path`, `in`, `out`, `both`, `circle`                   | `Highlight`                                 |
| Words and signs on a filled shape                       | `HighlightText`, on a ground of `Highlight` |

- **Filled shapes** (what is on, a tick, the open place in code) need `forced-color-adjust: none`. Without it the browser puts a black box behind the words.
- **The main button** is a normal button there, with a frame as thick as `lit`.
- **A character that is written out** isn't filled there. It has the color of text on `Canvas`, with an outline.
- **Tints and shadows are gone,** so a chip, a note and a changed line of code get a frame of their own. The open line of code has an outline as thick as `lit` just inside its edge, in `Highlight`, in place of its ground and its stripe. The glow of a pick needs nothing in its place: its frame is the thickest one, and a picked line is the only one at full strength, with both its ends framed.
- **A row and a link have no frame** that could change its color under the mouse. The arrow of a row takes the color of a selection there, and an underline gets as thick as `lit`.
- **No frame there changes a size,** so the sums of the map hold in these colors too. What can be pressed gets a border, which takes its width off the padding beside it, because the outline belongs to the focus. What can't be pressed, such as a chip, a note or a line of code, gets an outline just inside its edge. The second frame of a circle, and that of "Show only" around something lit, are drawn as shapes of their own around the thing, so they stay when it has the focus.

## How the map keeps working

The map works out the size of every card and box before it draws anything, from the sizes of text and the spaces around them ([0092 The map of the stories](../decisions/0092-the-map-of-the-stories.md)). Nothing is measured in the browser, so the same change always gives the same map.

That means most of these sizes stand in two places: in the styles, which draw them, and in the TypeScript, which counts with them. When only one of the two changes, names are cut in the wrong place, or words lie on top of each other. **So a changed value has to reach the sum too.** From DT-047 (#96) on, both read the same values, or a test fails when they differ.

### The sums

| Size                                    | Made of                                                                                                                         | Today | New    | File                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----- | ------ | ---------------------- |
| `NAME_LINE_HEIGHT`                      | line of `label`                                                                                                                 | 18    | **20** | `map/card-text.ts`     |
| `CARD_SIDE`                             | `inside`                                                                                                                        | 12    | 12     | `map/card-text.ts`     |
| `[RowKind.place]`                       | line of `caption` + `tight`                                                                                                     | 18    | **20** | `map/card-text.ts`     |
| `[RowKind.change]`                      | line of `caption` + `tight`                                                                                                     | 20    | 20     | `map/card-text.ts`     |
| `[RowKind.words]`                       | line of `caption` + `tight`                                                                                                     | 18    | **20** | `map/card-text.ts`     |
| `[RowKind.fact]`                        | line of `caption` + 2 × `hair` + `tight`                                                                                        | 24    | 24     | `map/card-text.ts`     |
| `[RowKind.warning]`                     | line of `caption` + 2 × `hair` + `tight`                                                                                        | 24    | 24     | `map/card-text.ts`     |
| compact padding                         | `tight`                                                                                                                         | 6     | **4**  | `map/card-text.ts`     |
| detailed padding                        | `near`                                                                                                                          | 10    | **8**  | `map/card-text.ts`     |
| `LOWEST_CARD`                           | line of `label` + line of `caption` + 3 × `tight`                                                                               | 48    | 48     | `map/card-text.ts`     |
| `NAME_FONT_SIZE`                        | size of `label`                                                                                                                 | 13    | 13     | `map/card-text.ts`     |
| `SMALL_FONT_SIZE`                       | size of `caption`                                                                                                               | 12    | 12     | `map/card-text.ts`     |
| `CIRCLE_LINE_HEIGHT`                    | line of `caption`                                                                                                               | 16    | 16     | `map/circle-text.ts`   |
| `FONT_SIZE`                             | size of `caption`                                                                                                               | 12    | 12     | `map/circle-text.ts`   |
| `TITLE_LINE_HEIGHT`                     | line of `body`                                                                                                                  | 20    | **22** | `map/box-text.ts`      |
| `TITLE_FONT_SIZE`                       | size of `body`                                                                                                                  | 14    | **15** | `map/box-text.ts`      |
| `SIZE_LINE_HEIGHT`                      | line of `label`                                                                                                                 | 20    | 20     | `map/box-text.ts`      |
| `WARNING_LINE_HEIGHT`                   | line of `caption` + 2 × `hair` + `tight`                                                                                        | 24    | 24     | `map/box-text.ts`      |
| `PATH_BUTTON_SIZE`, height              | `press-small`                                                                                                                   | 24    | 24     | `map/box-text.ts`      |
| `SIDES_AND_NUMBER`                      | 2 × `inside` + `icon-arrow` + `near` + 4 × 0.63 × size of `body`, rounded; the last is for a number of three digits and a space | 76    | **78** | `map/box-text.ts`      |
| `PATH_BUTTON_SIZE`, width               | 30 + 2 × `near` + 2 × `frame`; 30 is for "Path" in `caption`                                                                    | 48    | 48     | `map/box-text.ts`      |
| `ROOM_FOR_GAP_WORDS`                    | 28 + 2 × `near` + `tight`; 28 is for "Gap:" in `caption`                                                                        | 48    | 48     | `map/card-text.ts`     |
| `PATH_BUTTON_ROOM`                      | 48 + `near`; 48 is the width above                                                                                              | 56    | 56     | `map/box-text.ts`      |
| `CLOSED_PADDING`                        | `inside`                                                                                                                        | 12    | 12     | `map/box-text.ts`      |
| raise beside a title                    | (`press-small` − line of `body`) / 2                                                                                            | 2     | **1**  | `map/box-text.ts`      |
| raise beside the size of a closed story | (`press-small` − line of `label`) / 2                                                                                           | 2     | 2      | `map/box-text.ts`      |
| `USE_BUTTON_HEIGHT`                     | `press-small`                                                                                                                   | 24    | 24     | `map/folder-text.ts`   |
| `USE_ROW_HEIGHT`                        | `press-small` + `tight`                                                                                                         | 28    | 28     | `map/folder-text.ts`   |
| `FOLDER_INDENT`                         | `frame` + `inside` + `icon-arrow` + `near`                                                                                      | 31    | **29** | `map/folder-text.ts`   |
| `USE_FONT_SIZE`                         | size of `caption`                                                                                                               | 12    | 12     | `map/folder-text.ts`   |
| `USE_BUTTON_SIDES`                      | `near`                                                                                                                          | 8     | 8      | `map/folder-text.ts`   |
| `ABOVE_CARDS`                           | `part`                                                                                                                          | 24    | 24     | `map/folder-text.ts`   |
| `ROW_GAP`                               | `apart`                                                                                                                         | 16    | 16     | `map/layout.ts`        |
| `BOX_TOP`                               | `inside` + line of `body` + `part`                                                                                              | 56    | **58** | `map/layout.ts`        |
| `BOX_EDGE`                              | `part`                                                                                                                          | 24    | 24     | `map/layout.ts`        |
| `BOX_GAP`                               | `part`                                                                                                                          | 20    | **24** | `map/layout.ts`        |
| `MARGIN`                                | `part`                                                                                                                          | 24    | 24     | `map/view.ts`          |
| `ZOOM_TOOLS_HEIGHT`                     | `press` + `inside`                                                                                                              | 48    | 48     | `map/use-map-moves.ts` |
| `LINE_HEIGHT`                           | line of `label`                                                                                                                 | 20    | 20     | `code/file-view.tsx`   |
| beside a line number                    | 2 × `near`                                                                                                                      | 14    | **16** | `code/code-table.tsx`  |

- **A card** is as high as the padding above and below, its name (`NAME_LINE_HEIGHT` for each line) and its rows, and at least `LOWEST_CARD`. With one line of name a detailed card is 76 high, and 100 with a chip.
- **A chip** is the line of `caption` and `hair` above and below it, and has `tight` below it.
- **A letter** of the code font counts as 0.63 of the size of its text (`WIDEST_CHARACTER`). That belongs to the font, so it is measured again only when `--font-code` changes.
- **The heights of the map and the panel** in the styles hold sums too: what stands above the map, for three widths of the window, and how much of the page stays visible around it (96 and 93 today, 88 and 85 with the new values). They follow from the sizes of the buttons and the spaces between them, so they change with those. Above the map are 267, 311 and 331 pixels today, and 261, 305 and 325 with the new values: the second has one more row of buttons (`press` + `near`), and the third also one more line of words (line of `label`).

### Sizes that the styles repeat

These stood in the styles as plain numbers before DT-047 (#96), and are the same sums again. It gives them the values as well:

| In the styles                                    | Today       | The same as                                                                                                                                          |
| ------------------------------------------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.story-box[data-open='true'] h2 button`, height | 44          | 2 × `CLOSED_PADDING` + `TITLE_LINE_HEIGHT`                                                                                                           |
| `.story-box h2`, text                            | 14 / 20     | `TITLE_FONT_SIZE` and `TITLE_LINE_HEIGHT`                                                                                                            |
| `.story-size, .story-warnings`, text and padding | 13 / 20, 46 | `SIZE_LINE_HEIGHT`. The padding is only in the styles: `inside` + `icon-arrow` + `near` + 16 for the number of the story, which makes 44 from now on |
| The same in a folder, padding                    | 30          | `FOLDER_INDENT` without its frame                                                                                                                    |
| `.chip`, line, and `.story-warnings li`, margin  | 22, 2       | `WARNING_LINE_HEIGHT`                                                                                                                                |
| `.path-button`, height                           | 24          | `PATH_BUTTON_SIZE`                                                                                                                                   |
| `.use-row`, text and padding                     | 12 / 20, 7  | `USE_FONT_SIZE`, `USE_BUTTON_HEIGHT` and `USE_BUTTON_SIDES`, without frames                                                                          |
| `.card`, padding                                 | 11          | `CARD_SIDE` without its frame                                                                                                                        |
| `.card-top`, text, and padding beside a dot      | 13 / 18, 28 | `NAME_FONT_SIZE`, `NAME_LINE_HEIGHT` and `ROOM_FOR_DOT`                                                                                              |
| `.card-row`, `.card .chip`, text                 | 12          | `SMALL_FONT_SIZE`                                                                                                                                    |
| `.circle-button`, text                           | 12 / 16     | `CIRCLE_LINE_HEIGHT` and `FONT_SIZE` in `circle-text.ts`                                                                                             |
| `.map-zoom`, bottom, and the height of a button  | 12, 36      | `ZOOM_TOOLS_HEIGHT`                                                                                                                                  |
| `.code-table`, text                              | 13 / 20     | `LINE_HEIGHT` in `file-view.tsx`                                                                                                                     |
| `.code-tools > .button[title]`, widest           | 50 % − 3    | Half of the row, without half of the gap between two buttons. The gap is `near` from now on, so the 3 becomes 4                                      |

### Sizes on the new map

Its boxes are made of the same values, and its lines and words have the colors and strengths above. Once Jj approves them, these sizes take the place of those in [the agreed design](DS-001-map-layout.md#the-numbers). Its other numbers stay.

| Size                                                 | Made of                                                                          | In the agreed design | New      |
| ---------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------- | -------- |
| Title of a box                                       | 2 × `inside` + line of `body`                                                    | 46                   | 46       |
| Row of a compact file or card                        | line of `label` + 2 × `tight`                                                    | 28                   | 28       |
| Row of a detailed one                                | line of `label` + line of `caption` + 2 × `tight`                                | 46                   | **44**   |
| Between rows and columns                             | `near`                                                                           | 8                    | 8        |
| At the sides of a box                                | `inside`                                                                         | 14                   | **12**   |
| Below the last row                                   | `inside`                                                                         | 6                    | **12**   |
| Room for a letter of a name in a row                 | 0.63 × size of `label`                                                           | 7.6                  | **8.19** |
| Room for a letter of words                           | 0.545 × size of `caption`                                                        | Not said             | **6.54** |
| Beside the name of a compact file                    | 3 × `near` + `apart`; `apart` is for its number of cards                         | 46                   | **40**   |
| The same with a ring                                 | 3 × `near` + `apart` + 12 + `tight`; 12 is the ring                              | 64                   | **56**   |
| Room for a letter of the name of a box               | 0.63 × size of `body`                                                            | 9.1                  | **9.45** |
| Beside the name of a box                             | 2 × `inside` + `apart` + 84; 84 is for the words at its end                      | 130                  | **124**  |
| Title of a group in focus                            | 2 × `near` + line of `lead`                                                      | 44                   | **40**   |
| Group beside it                                      | 2 × `near` + line of `label` + line of `caption`                                 | Not said             | **52**   |
| Section around a card, from its top to its first row | `inside` + line of `body` + `near`                                               | Not said             | **42**   |
| The same with a line of words below its title        | `inside` + line of `body` + line of `caption` + `near`                           | Not said             | **58**   |
| Card in focus                                        | 2 × `inside` + line of `lead` + line of `caption` + `tight`                      | Not said             | **68**   |
| The same, detailed                                   | 2 × `inside` + line of `lead` + 2 × line of `caption` + 2 × `tight`              | Not said             | **88**   |
| The same, with chips                                 | 2 × `inside` + line of `lead` + 3 × line of `caption` + 3 × `tight` + 2 × `hair` | Not said             | **112**  |
| "+ 34 more"                                          | 2 × `inside` + line of `body` + line of `caption`                                | Not said             | **62**   |

**Widths are counted too, and never measured,** so that the same change gives the same map on every computer. For words in the system font that needs a number of their own: 0.545 of the size for each letter. Where words turn out wider, because a system has another font, the box stays as it is, and the name beside them is cut with "…". The same goes for words that need more than the room that is counted for them: beside a file that is a number of two digits, and beside the name of a box twelve letters. "in + out" and "20 further on, in" take the rest from the name, so nothing changes its size when it is picked or lit. The widths that the agreed design doesn't say:

| Width of                           | Made of                                                                                                                                                                                                                |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A detailed file                    | The wider of its two rows: its name + 2 × `near`, or the 9 letters of "999 cards" + its lines + 3 × `near`. With a warning the second one has `near` + 2 letters of code + 12 + `tight` more                           |
| A card in a group, compact         | Its name + 2 × `near`, and with a warning 12 + `tight` more                                                                                                                                                            |
| The same, detailed                 | The wider of its two rows: its name + 2 × `near` + 12 + `tight`, or its words + its lines + 3 × `near`, and for each fact `near` + its words more                                                                      |
| A piece in a section around a card | Its name + the name of its file, as words, + 2 × `near` + `apart` + 12 + `tight`, and 28 more when dots stand before the file. Detailed the wider of that and its words + its lines + 3 × `near` + `apart` + its facts |
| A column of a section              | Its widest piece, its title or the words below it, and at least 190                                                                                                                                                    |
| A card in focus                    | Its name in `lead` + 2 × `inside` + 12 + `tight`, and at least 216, detailed 280                                                                                                                                       |
| A group beside the one in focus    | 186                                                                                                                                                                                                                    |
| "+ 34 more"                        | 150                                                                                                                                                                                                                    |

12 is the ring or the dot. Its lines are those added and removed, such as "+31 −0", in the code font, with the space counted too. A name has the size of `label` where nothing else is said. All files of a box are as wide as the widest one, and so are the cards of a file and the pieces of a column. The title of a box is a button as high as `press-small`, in the middle of its strip of 46, and nothing else of the box can be pressed. The small "Focus" at the end of that strip is 60 wide, and the title ends `near` before it. A name is cut after 34 letters, in a section after 30, on a card in focus after 26, and on a group beside it after 20.

For example, `folder-box.tsx` with +191 −0 and a warning is 170.66 wide, and detailed 174.9.

A line has one of [four widths](#line-widths) in place of one that grows with every link. The weight that the places are worked out with stays as it is.

**With these sizes the trial reaches every limit of the agreed map,** and those that DT-056 (#107) adds for a group in focus. The sizes had to give way for that, not the limits:

| On the big change                         | Has to be     | Is         |
| ----------------------------------------- | ------------- | ---------- |
| Groups, and lines between them            | 9 and 29      | 9 and 29   |
| The whole map fits at                     | at least 69 % | 71.4 %     |
| The same with detailed files              | at least 59 % | 68.6 %     |
| Pairs of lines that cross                 | at most 13    | 13         |
| The same with detailed files              | at most 14    | 14         |
| The group `Folder` in focus fits at       | at least 72 % | 73.0 %     |
| Lines in that group, and pairs that cross | 8 and none    | 8 and none |
| Lines on top of another, behind a box     | None          | None       |

- **There is little room.** Of 192 combinations of three widths (the room for a ring, for a number, and for the words beside the name of a box) nine reach every limit. The one taken here lies in the middle of what works: the words beside a name can have 6 pixels more or less. But a letter that counts as 0.635 of its size, in place of 0.63, already costs two more crossings. So whoever changes a size measures again.
- **The nine boxes stand in four columns,** where the agreed pictures have three: `PickedKind` and `MapLegendProps`; `MapState` and `MapByFolder`; `countWithFact`, `Folder` and `PathLineKind`; `AnyLayout` and `MapLayout`. The agreed design asks for its limits, and leaves the places open.
- **The row of stories** above the map, which DT-059 (#110) adds, isn't in the room that the limits are for. It takes `press` + `near` = 44 pixels of the height. The big change then fits at 66.1 %, and with detailed files at 64.2 %. The agreed design expects about 63 % and 54 % there.
- **The other change of the trial** fits a little smaller than before, at 85 % in place of 87 %, and with detailed files a little larger, at 80 % in place of 77 %. Nothing in it lies on top of anything else.

The tickets of the new map still name sizes of the agreed design: the third criteria of DT-054 (#105) and DT-056 (#107), and three notes. That of DT-053 (#104) sends the tests on places to the agreed sizes, that of DT-054 (#105) gives the row of stories about 50 pixels, and that of DT-056 (#107) takes off 44 for a title that is 40 high here. They are changed once Jj approves these sizes.

### The glow of a pick

- **It is only drawn.** No size, place or line of the map counts with it, so nothing moves when something is picked.
- **The map draws it,** with DT-055 (#106), as a shape of its own. The shadow of a card won't do: it lies above the lines, as the card does. The glow lies on the ground that the pick stands on, which is the map, a box or a folder, and below every line, frame and word there.
- **Its shape** is that of the pick, `near` larger on each side, filled with `ink` at `glow`. Its edge is made soft with `filter: blur()` by half of `tight`. For a line it is a solid stroke behind it, wider than the line by 2 × `near`, also when the line has dashes.
- **What isn't part of the pick keeps a `hair` of its own ground around itself:** there the glow is cut out. That goes for the things beside the pick, for a line that passes by or crosses the glow, and its arrowhead, for the band of a line under the mouse, for the frame of a folder that a picked line runs over, and for words. It is needed most on the map by folder, where the cards of a column stand `apart` from each other, and a line can run right along the edge of the picked one. Without that ground a softer line could fall to 2.24 to 1, and the name of a folder to 3.40.
- **There is room for it.** It ends before the frame of the box around it, which is `inside` away from a file. Files stand `near` apart, so between the pick and the next file about half of it can be seen. Around the map there is a margin of `part`.
- **It grows and shrinks with the map,** as the frames do. On the big change with every card it was looked at down to a zoom of 20 %, on a normal and on a sharp screen: it is about 2 pixels wide there, and the pick can still be found at a glance.

### Sizes that are no values

These stay as they are, because they don't come from text or from a space of the list. A value that changes doesn't change them:

- **Widths that the content needs:** a card (216 and 280), a closed story (340), the room for a dot (28), the text columns of the page (860, 1320, 560, 400 and 320), a named dot (130), the smallest map (440) and code panel (340), and a button or words beside the code (`11rem`, `14rem` and `16rem`).
- **Room for lines:** between columns (64) and folders (72), and how they bend (`BEND`, `LEAN`, `LOOP`, `LOOP_BACK`, `HEAD_LENGTH`, `OTHERS_LOWER_BY`), and the ring halfway on a line of today's map through code without a card (5).
- **The corners and ends of a line between two boxes:** a corner is round from 9 before it to 9 after it, or from the middle of a piece that is shorter than 18. A head is 10 long and 5.5 to each side on a line as thick as `link`, and the small dot at an end that isn't used has a radius of 3. Both grow with the line, up to 14, 7.5 and 4 for `stripe`: by 16 % for each pixel more than 1.6, as in the approved pictures, rounded to halves. The line ends 7 before the tip of a head, so that it doesn't stick out there. Beside a slanted piece, 9 is counted across or down, whichever is longer.
- **Dots,** which grow with the lines they stand for: from 12 to 48, and to 28 on a card.
- **Least heights** of the map and the panel (420, 300, 200, 180 and 320), and the widths and heights of the window at which the page changes (1079, 1039, 879 and 759 wide, 870, 800 and 610 high).
- **Places of small signs** on the edge of what they belong to, and the samples in a legend (26 × 16, and 32 × 14 for a line).
- **The area to press of a line** on the map (14, and 32 when it is zoomed far out).
- **Limits:** the zoom of the map (10 to 200 %, and 60 % for names that can be read), the width of the panel (25 to 75 % of the row, at first 40 %), a step with the arrow keys (80 on the map, 40 for the panel), and a word that is too long to stay in one piece (30 letters).

## What the page has now

Counted in `packages/web/src` at commit `07458cc`. The styles are one file, `styles.css`, with 304 rules. Only the colors have a name there. Every other value is written out where it is used.

### Today's values

| Kind                       | How many                    | Which, and how often                                                                                                                                                                                                                  |
| -------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colors                     | 17, each for light and dark | `bg`, `lane`, `card`, `ink`, `mute`, `line`, `wire`, `path`, `circle`, `risk`, `add`, `del`, and the grounds of the last five                                                                                                         |
| Text sizes                 | 11                          | 13 and 12 (7 times each), 17 and 14 (4), 22 and 15 (2), 34, 19, 18 and 11, and 0.9em for code inside a text, which gives 16.2, 15.3, 13.5, 12.6 and 11.7. The name of React Flow in the corner of the map has 10, from its own styles |
| Line heights               | 8                           | 20 (4 times), 16 (3), 22, 18, and 1, 1.15, 1.45 and 1.5 times the size                                                                                                                                                                |
| Weights                    | 4                           | 400, 500, 600, 700                                                                                                                                                                                                                    |
| Fonts                      | 2                           | One for words and one for code. A command in `failure.tsx` and in `code/editor-words.tsx` has a third, the one that the browser gives to code                                                                                         |
| Paddings, gaps and margins | 29                          | 8 (21 times), 6 (18), 12 (13), 10 (12), 2 (8), 4 and 14 (7), 16 (6), 7, 20 and 24 (4), 9 and 22 (3), 18, 28 and 32 (2), and once each 11, 17, 30, 36, 44, 46, 48, 56, 64, 1.6em, −1, −8 and −16                                       |
| Corners                    | 12                          | 12 (5 times), 8 (3), 7, 6, 5 and 50 % (2), 24, 10, 9, 4, 3, 2                                                                                                                                                                         |
| Widths of lines and frames | 7                           | 1, 1.5, 2, 2.5, 3, 4, 5, and in high contrast colors 8                                                                                                                                                                                |
| Dashes                     | 4                           | `7 4`, `10 4`, `1 6`, `2 4`                                                                                                                                                                                                           |
| Times                      | 1                           | 0.12 s, for the arrow of a row. The map moves at once                                                                                                                                                                                 |
| Strengths                  | 2                           | 0.4 for lines that aren't on the path, 0.3 for the band under the mouse                                                                                                                                                               |
| Least heights to press     | 5                           | 48, 44, 36, 28, 24                                                                                                                                                                                                                    |
| Sizes in TypeScript        | 40                          | In nine files. Counted are those that follow from a text or a space, listed under "The sums". The others are under "Sizes that are no values"                                                                                         |

### Today's states

| State                | How it looks                                                                                                                                                  | What is missing, or differs                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Normal               | Buttons and cards have `card` behind and a frame in `line`. A box has only `lane` behind, a link an underline, and "circular" the color of its words          | The frame is hard to see, between 1.29 and 1.98 to 1, and a box has none                                             |
| Under the mouse      | A button gets a frame in `ink`, a row `lane` behind it, a tab an underline, "circular" on a card a ring, a line a faint band in `path`, the grip turns `path` | A card, the title of a box and a link that is a `button` show nothing. A link that is an `a` gets a darker underline |
| Focus                | A frame of 3 in `path`. On a card and on the title of a box also after a press of the mouse, when the map moved the focus there                               | It lies 2, 1 or 0 outside, or 3 inside                                                                               |
| Held down            | —                                                                                                                                                             | Nothing shows it, anywhere                                                                                           |
| On                   | A button turns `ink`. The button for a path and the uses of a folder turn `path`. "Circular" on a card gets a ring in `circle`                                | Three looks for the same thing                                                                                       |
| Here, a section tab  | `card` behind, a frame in `line`, weight 600                                                                                                                  | The frame is hard to see                                                                                             |
| Shown by "Show only" | A second frame of 2 in `ink`                                                                                                                                  | —                                                                                                                    |
| On a path            | A second frame of 1 in `path`. In a circle a gap of 2, then a frame of 2 in `circle`                                                                          | One strength and one color for both directions                                                                       |
| Open beside the map  | A stripe of 5 in `path` at the left, `path-bg` behind                                                                                                         | In code the stripe is 4                                                                                              |
| Dimmed               | Words in `mute`, `lane` behind, dots in `wire`, lines at 0.4                                                                                                  | —                                                                                                                    |
| Unchanged code       | A dashed frame of 1.5 in `wire`, `lane` behind                                                                                                                | —                                                                                                                    |
| Removed code         | Only words: "in the old code" beside its place in the overview, the lists and the panel, and on a detailed card, which also says "function, removed"          | It has no look of its own                                                                                            |
| Off                  | A dashed frame in `line`, words in `mute`, and why                                                                                                            | The frame is hard to see                                                                                             |
| Warning              | A ring in place of a dot, and a chip                                                                                                                          | —                                                                                                                    |
| Reviewed             | A tick on the card, and "2 of 5 reviewed" on the edge of its box, open or closed                                                                              | —                                                                                                                    |

### Today's components

| Component                                    | Where                                                                                                                                          | States it shows                                                                                                                                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button, group of tools                       | `tool.tsx`                                                                                                                                     | Under the mouse, focus, on, off                                                                                                                                                        |
| Section tabs                                 | `review-page.tsx`, in `header.tsx`                                                                                                             | Under the mouse, focus, here                                                                                                                                                           |
| Links                                        | `map-link.tsx`, `code-link.tsx`, and a `button` with the class `text-link` in seven files                                                      | Focus, and under the mouse when it is an `a`                                                                                                                                           |
| Name that opens its code                     | `openable-entry.tsx`                                                                                                                           | Focus, open                                                                                                                                                                            |
| Row                                          | `overview.tsx`, `fact-details.tsx`, `set-aside-section.tsx`, `code/reading-order.tsx`                                                          | Under the mouse, focus, open                                                                                                                                                           |
| Dot, and its legend                          | `dot.tsx`, `dot-legend.tsx`                                                                                                                    | Warning, dimmed                                                                                                                                                                        |
| Tick, and the count on a box                 | `reviewed-sign.tsx`, `map/story-box.tsx`, `map/folder-box.tsx`                                                                                 | Empty on a button                                                                                                                                                                      |
| Line counts                                  | `line-counts.tsx`                                                                                                                              | Dimmed                                                                                                                                                                                 |
| Chips                                        | `story-list.tsx`, `story-warnings.tsx`, `map/card.tsx`, `map/story-box.tsx`, `map/folder-box.tsx`                                              | Warning, fact, dimmed                                                                                                                                                                  |
| Notes                                        | `p.note` in most files, `code/code-notes.tsx`                                                                                                  | Plain, warning                                                                                                                                                                         |
| A story, with its dots                       | `story-list.tsx`                                                                                                                               | —                                                                                                                                                                                      |
| A circle, written out                        | `circle.tsx`, `code/opened-circle.tsx`                                                                                                         | —                                                                                                                                                                                      |
| Names and code in a text                     | `code-text.tsx`, `source-text.tsx`, `map/cut.tsx`                                                                                              | —                                                                                                                                                                                      |
| Failure                                      | `failure.tsx`, `drawing-boundary.tsx`                                                                                                          | —                                                                                                                                                                                      |
| Card                                         | `map/card.tsx`                                                                                                                                 | Focus, open, on a path, in a circle, shown, dimmed, unchanged, reviewed, and a round one that stands for code of another story                                                         |
| "circular" on a card                         | `map/circle-button.tsx`                                                                                                                        | Under the mouse, focus, on, dimmed                                                                                                                                                     |
| Box of a story, of a folder                  | `map/story-box.tsx`, `map/folder-box.tsx`, `map/box-title.tsx`, `map/box-size.tsx`, `map/name-lines.tsx`                                       | Focus, open, on a path, in a circle, shown, dimmed                                                                                                                                     |
| Button for a path, uses of a folder          | `map/story-box.tsx`, `map/folder-box.tsx`                                                                                                      | Under the mouse, focus, on, dimmed                                                                                                                                                     |
| Lines                                        | `map/story-lines.tsx`, `map/path-lines.tsx`                                                                                                    | Under the mouse, on a path, in a circle, dimmed, old code only, "other links", from a round card to the card that it stands for (dotted), through code without a card (a ring halfway) |
| Bar above the map, zoom                      | `map/map-toolbar.tsx`, `map/map-status.tsx`, `map/folder-tools.tsx`, `map/zoom-tools.tsx`                                                      | Those of their buttons                                                                                                                                                                 |
| Frame of the map                             | `map/map-view.tsx`                                                                                                                             | Focus                                                                                                                                                                                  |
| Legend of the map                            | `map/map-legend.tsx`, `map/path-marks.tsx`                                                                                                     | —                                                                                                                                                                                      |
| Code panel, its head and its grip            | `code/code-panel.tsx`, `code/panel-head.tsx`, `code/panel-button.tsx`, `code/reviewed-tool.tsx`, `code/editor-tool.tsx`, `code/panel-grip.tsx` | Under the mouse, focus, on, off                                                                                                                                                        |
| Bar of a link, of a circle                   | `code/link-bar.tsx`, `code/circle-bar.tsx`, `code/bar-tools.tsx`                                                                               | Those of their buttons                                                                                                                                                                 |
| Code, with its marks and rows of words       | `code/file-view.tsx`, `code/code-table.tsx`, `code/line-cells.tsx`, `code/label-rows.tsx`, `code/code-links.tsx`                               | Added, removed, gap, place of a link, open, not shown                                                                                                                                  |
| Lists of gaps and of code that was set aside | `gaps-section.tsx`, `set-aside-section.tsx`                                                                                                    | —                                                                                                                                                                                      |

The other components have no look of their own. They put these together, as `app.tsx`, `map/map-section.tsx` and `code/code-view.tsx` do.

### The same thing, done in different ways

| What                                  | How it is done today                                                                                                                                                        |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A button lower than 36 pixels         | Four looks: `.path-button` (24 high, corner 12), `.use-row` (24, corner 6), `.button` in the panel of a low window (28, corner 8) and `.circle-button` (no frame, corner 5) |
| A button that is on                   | Filled with `ink`, filled with `path`, or only a ring in `circle`                                                                                                           |
| One of two choices                    | Two separate buttons that are on or off: "Compact" and "Detailed", "One column" and "Side by side". Nothing says that one turns the other off                               |
| The next step of a view               | "Open the map" looks like every other button, and sticks to the sentence above it                                                                                           |
| The arrow of a row                    | Drawn twice in the styles. In a list it turns in 0.12 s, on a box at once                                                                                                   |
| A row to press                        | `summary.row`, `a.row` and `button.row`. Only the last two have an underline                                                                                                |
| A chip                                | 13 in a list and 12 on a card, and "circular" is a word without a ground                                                                                                    |
| A warning about code                  | A box above the code, a row between its lines, or an underline in it                                                                                                        |
| The frame of a state                  | A border, one of seven shadows that are drawn as a frame, or in high contrast colors an outline                                                                             |
| The focus                             | Four distances from what has it                                                                                                                                             |
| What is open                          | A stripe of 5 on a card, of 4 in code, and of 8 in high contrast colors                                                                                                     |
| Headings of the same level            | An `h2` is 18, 22 or 14, an `h3` 15 or 17                                                                                                                                   |
| Text sizes that hardly differ         | 19, 18 and 17, then 15, 14, 13, 12 and 11                                                                                                                                   |
| The code font                         | Written out in five places, and forgotten in two. Words between lines of code have a shorter list of fonts than all other words                                             |
| Words on a filled shape               | In `bg`, but in `card` on the open place of a link and on a sign that can't be printed                                                                                      |
| A button that isn't off, but looks so | "Clear the path" has gray words, because it takes the color of the sentence beside it                                                                                       |

## Not settled yet

What stands above is a recommendation. Until Jj approves it, the numbers of [the agreed map](DS-001-map-layout.md#the-numbers) count.

- **The pictures.** Jj hasn't approved them yet, which is a criterion of DT-046 (#95). That what is picked has a steady glow is settled: Jj chose it on 2026-12-25, over a glow with one movement and over the thick frame alone. There was no picture of it then, so how strong it is belongs to what the pictures are for.
- **Which frames need 3 to 1.** Here it is every frame that says "this can be pressed" or shows a state. Two things stay below it, and are measured: a line that only separates two parts, which is as faint as today, and what is dimmed while something is picked, although it can be pressed. If they need 3 to 1 too, `line` becomes as strong as `wire`, and the page gets busier. Dimmed things could then only be told apart by their words.
- **Buttons at 13 pixels.** Today they have 14. With 13 they share `label` with names, notes and code. Keeping 14 means a seventh text size.
- **Blue only for the main button.** On the agreed pictures of the new map the label of what is picked is blue too. Here it is `ink`, like everything that is on, so that blue on a button always means the next step.
- **"in", "out" and "in + out" on files and cards.** The agreed design asks for them, but its pictures don't have them yet. They are in the pictures here.
- **Numbers of the agreed map that change:** the strengths, the widths of lines, some sizes in a box, and the colors. With them the nine boxes stand in four columns in place of three. They are marked in [its table](DS-001-map-layout.md#the-numbers).
- **The dotted line on a small map.** At 20 % it can be told from a solid one, but only just on a normal screen. DT-054 (#105) looks at it on the real map.
- **A decision record** follows once this is approved, before it is merged: a short one that points here. It also takes the place of one part of [0092](../decisions/0092-the-map-of-the-stories.md), that "Compact" and "Detailed" are two buttons: here they are one switch. Until then nothing is decided that it could hold.

## How it was measured

- **The page** with the trial styles, opened in a real browser (Chromium) with three reviews of this repo's own changes: every word, frame, line and mark, in 158 pairs of color and ground with light and dark counted apart, in every section, with the panel open, a path, a circle, a story, a fact and a folder picked.
- **A second opinion** on the words from axe, the checker that the page's browser test uses: no broken rule in 24 views of the page and on the drawings of the components. It also allows every role and attribute that this file asks for.
- **The states,** one by one: each thing at rest, under the mouse, with the focus, held down, on and off. And every mix of states that a card, a file or a box can have at once: 2,280 of them.
- **The components and the new map** from their drawings: 270 and 130 pairs.
- **The glow of a pick,** read from the pixels of the drawings, of two scenes of the map by folder where lines run closest to a pick, and of a page on which a box, a file, a card and a line were picked one after the other: no word lies on it, and nothing that isn't part of the pick. The lines that end at the pick have at least 3.15 to 1 against it, and the frame of the pick more than 7 on the map and in a box.
- **High contrast colors,** the components with the dark and the light set that the browser gives, and the new map with a second dark one: words have at least 6.69 to 1, frames at least 6.12, and a dimmed line at least 3.36. Other sets weren't tried.
- **Room:** with the same reviews, a fourth one that lists changed tests, and one that is made up and has every kind of card. At 1440, 1280 and 480 pixels wide, and at the widths between where the page changes. Nothing overlaps or is cut off that isn't cut off today.
- **The new map** with the trial of its layout, on two of the seven changes that the agreed design was tried on, both of this repo.
- **Lines at 20 %,** on a normal and on a sharp screen: of a solid line's strength a dashed one keeps about two thirds, and it goes up and down by 40 to 64 %. A dotted one goes up and down by 19 to 26 % on a normal screen, and by 58 to 86 % on a sharp one.
- **The ratios in the tables** are worked out from the table of colors. A script read them back out of this file and worked them out again, with the sums of the map.

Not tried: the new sizes on the other five of those changes, Safari, Firefox and Windows, a screen reader, and a person with red-green blindness.

## Change Log

| Date       | Who                       | Change                                                                                                                                |
| ---------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-25 | Jj Van Stone (jjvanstone) | Created with DT-046 (#95)                                                                                                             |
| 2026-12-26 | Jj Van Stone (jjvanstone) | Where the values are, since DT-047a (#120)                                                                                            |
| 2026-12-26 | Jj Van Stone (jjvanstone) | Sizes in TypeScript, since DT-047b (#121)                                                                                             |
| 2026-12-26 | Jj Van Stone (jjvanstone) | The colors on the page, since DT-047c (#122): pictures, what it doesn't have yet, five pairs below 3 to 1, gray dots in high contrast |
| 2026-12-26 | Jj Van Stone (jjvanstone) | The sizes on the page, since DT-047d (#123): new pictures, and what refuses a value that isn't on the list                            |
