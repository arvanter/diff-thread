# Design: The design system

**Design:** [DS-001 (#42)](https://github.com/arvanter/diff-thread/issues/42)
**Epic:** [EP-002 (#44)](https://github.com/arvanter/diff-thread/issues/44)
**Tickets:** [DT-046 (#95)](https://github.com/arvanter/diff-thread/issues/95), which chose it, and [DT-045 (#94)](https://github.com/arvanter/diff-thread/issues/94), the Feature that builds it
**Decision:** [0100 The design system](../decisions/0100-the-design-system.md). It keeps the look of [0067 Page tools on Node 20](../decisions/0067-page-tools-on-node-20.md): system fonts and neutral colors, light and dark
**Status:** `Agreed, partly built`: chosen from measurements, and approved by Jj on 2026-12-26 from pictures, with a new look for what is picked, new words for what is lit, and one place for the frame of a press, of the focus and of a pick, which Jj chose on pages of their own. The pictures below are drawn with those answers. The page has the values since DT-047 (#96), but [the glow has its first ones there](#how-to-use-it). The shared components come with DT-048 (#97), and the new map with DT-053 (#104). "Today" means the page before DT-047 (#96), and ["On the page"](#on-the-page) says what still looks like that
**Author:** Jj Van Stone (jjvanstone)
**Created:** 2026-12-25
**Updated:** 2026-12-26

---

## Summary

The page gets one short list of values, one set of shared components and a few written rules. The look stays as it is: calm, code first. What changes is that the same thing looks the same everywhere, that every state can be seen, and that what can be pressed stands out from the page around it.

| What                                   | Today                                                | With the design system                                                                                  |
| -------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Text sizes                             | 10, and five more for code inside a text             | 7                                                                                                       |
| Spaces                                 | 29 different lengths in paddings, gaps and margins   | 7                                                                                                       |
| Corners                                | 12                                                   | 4                                                                                                       |
| Line widths                            | 7                                                    | 5                                                                                                       |
| Frame of what can be pressed           | Between 1.29 and 1.98 to 1 against what is behind it | At least 3 to 1                                                                                         |
| Looks of a button lower than 36 pixels | 4, with four different corners                       | 2: the small button, and the chip to press                                                              |
| Looks of a button that is on           | 3: filled with `ink`, filled with `path`, or a ring  | 1, filled with `ink`                                                                                    |
| The button for the next step of a view | Looks like every other one                           | The main button, in blue                                                                                |
| Under the mouse                        | Cards, titles of boxes and most links show nothing   | Everything that can be pressed answers, unless it has the frame of a pick, or one in `ink` already      |
| While it is held down                  | Nothing                                              | What can be picked on the map has the frame of a pick. A button turns `lane`, and the main button `ink` |

Every value has a name that says what it is for, such as `near`, and its number stands in one table of this file. The rest of the file uses the name, so a change is one row here, and one line in the page's list of values.

## In pictures

Today's page is above, and the page with the new values below. Both show a change of this repo, the one that marks changed code no changed test imports ([#82](https://github.com/arvanter/diff-thread/pull/82)). The new looks come from trial styles, and [the page itself](#on-the-page) has their values since. Styles alone can't show all of it:

- A switch is still two buttons in them.
- What is lit on the map by story keeps the look of today, without a tint and without words on its lines, until stories are read on the new map with DT-059 (#110).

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

- **A card and the title of a box** show nothing under the mouse, nothing shows that something is held down, and the focus of a card lies outside of it. That comes with DT-048 (#97).
- **An ordinary line under the mouse** stays `wire`, which is [too faint on its band](#below-3-to-1-on-purpose). It turns `ink` with DT-055 (#106).
- **In what is dimmed,** the small buttons keep their frame in `wire` and a tick its `ink`, until DT-048 (#97) builds them with their states.
- **In high contrast colors** the open tab is filled until DT-048 (#97). What is lit or shown by "Show only" has a frame of 3 in `Highlight`, and the open card a stripe of 8, as long as today's map is there. That goes with DT-059 (#110).

### A narrow window

With the new values, 480 pixels wide: the overview, the map and the code panel.

![The overview, the map and the code panel in a narrow window, light](design-system/narrow-light.png)

![The overview, the map and the code panel in a narrow window, dark](design-system/narrow-dark.png)

### The components

Every component of [the list](#components) but one, each state by itself, and some of the ways in which two or more hold at once. "Moving light" isn't drawn: it looks like a button that is on or off.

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

**A card picked:** `PageMemory`, in the file `page-memory.ts`. Three colors, three strengths of lines and frames, and on each line that is lit how many pieces of code use the pick and how many it uses. A lit file shows the end of a line: a dot when it uses the pick, an arrowhead when the pick uses it. The file of the card has the glow of a pick, because the card itself can't be seen on this map. "Focus" stands in the bar, and small on the box of the pick:

![The card PageMemory is picked, and its file page-memory.ts has a thick blue frame with a soft blue glow around it. Incoming is blue, outgoing teal, both ways violet, and what is further on is softer. Lines say 4 use it, or it uses 1. The bar above says how many use it, beside the buttons Focus and Clear](design-system/new-map-pick.png)

**What is picked:** the glow around a file among all that is lit, around a box, and around a file with the focus of the keyboard, which adds a thin line inside the frame. Below them is [the light](#the-light-on-a-pick) that passes over a pick, stopped at two moments:

![The file page-memory.ts with a thick blue frame and a soft blue glow, between files with thinner blue frames. Beside it the same glow around a whole box, and a file with a thin blue line just inside its thick frame. Below, a bright place on the frame of a card and on the lines beside it, first moving away from the card and then toward it](design-system/new-map-glow.png)

**A group in focus,** with its title and the groups it is linked with, and `Folder` picked:

![Four of the five files of the group Folder are lit as boxes with their cards, the card Folder in one of them has a thick blue frame with a soft glow, the lines between the files say how many use it, and linked groups stand at both sides, with words such as 2 use it below their names](design-system/new-map-group.png)

**Removed and unchanged code:**

![A group with removed cards in red with a line through their names, and unchanged ones with a dashed frame](design-system/new-map-removed.png)

**A card in focus:**

![The card Folder in the middle, with a thick blue frame and a soft glow, with sections for incoming, outgoing and both ways, and boxes for what is further on](design-system/new-map-card.png)

**A story is read,** at its seventh step. The row of stories always has the one that is read, and the bar below it leads through its steps:

![The files of story 11 are lit in blue, and the one of step 7 has a thick blue frame, a soft glow and the number. Above the map the button of the story is on, and the bar has Focus, Previous, Next and Stop reading](design-system/new-map-story.png)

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
- **The glow still has its first values in the code:** `--strength-glow` is 0.25 in light and 0.18 in dark colors there, for a glow in `ink`. `--strength-glow-near` and the four sizes under ["The glow of a pick"](#the-glow-of-a-pick) aren't there yet. Nothing uses them so far, so the page looks the same. DT-055 (#106), which draws the glow, brings the final values of this file, and the pairs that `contrast.test.ts` measures with them.

## The values

Sizes are in pixels. The last column says which of today's values each one takes the place of.

### Text

| Name      | Size | Line | What it is for                                                                                        | Today                                        |
| --------- | ---- | ---- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `title`   | 34   | 40   | The title of a review                                                                                 | 34                                           |
| `heading` | 20   | 28   | The heading of a section or of a part of it                                                           | 22, 19, 18                                   |
| `lead`    | 17   | 24   | A name that leads something: the app, a story, a row of the longer lists, a group in focus            | 17                                           |
| `body`    | 15   | 22   | Words to read, and the title of a box on the map                                                      | 15, and 14 for the title of a box            |
| `control` | 14   | 20   | The words on a button as high as `press`, on a switch and on the label of the pick, and notes on code | 14                                           |
| `label`   | 13   | 20   | Names on cards, code, and the quieter words beside tools and in a legend                              | 14, 13                                       |
| `caption` | 12   | 16   | Small facts: chips, paths, counts, signs, and the words on a small button                             | 12, 11, and 13 on chips and under named dots |

- **Weights:** 400 for words to read, 500 for buttons, chips and the names in a box, and 600 for headings, the name on a card and what is picked. Today's 700 becomes 600. A button keeps its weight when it is on, so that nothing moves.
- **Code** and paths have the code font. Code inside a text takes the next smaller size of the list (`--text-code`), because code fonts look larger: `body` in a `lead` text, `label` in a `body` or `control` text, and `caption` in a `label` or `caption` text. The name on a story button is `label` too.
- `title` is set a little tighter, by 0.015 of its size, as today.

| Name         | Fonts                                                      | What it is for        | Today                                                        |
| ------------ | ---------------------------------------------------------- | --------------------- | ------------------------------------------------------------ |
| `font-words` | `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` | Everything but code   | The same, and a shorter list for words between lines of code |
| `font-code`  | `ui-monospace, 'SF Mono', Menlo, Consolas, monospace`      | Names, paths and code | The same, written out in five places                         |

### Spaces

| Name      | Pixels | What it is for                                                                                                                                 | Today              |
| --------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `hair`    | 2      | Inside a chip, between the frame or line of the focus and what is next to it, and the plain ground around what stands in one box with the pick | 2                  |
| `tight`   | 4      | Between lines that belong together                                                                                                             | 4                  |
| `near`    | 8      | Between things in a row, and at the sides of small things                                                                                      | 6, 7, 8, 9         |
| `inside`  | 12     | From a frame to what is in it                                                                                                                  | 10, 11, 12         |
| `apart`   | 16     | Between things of one kind                                                                                                                     | 14, 16, 17, 18     |
| `part`    | 24     | Between the parts of a section, and around the map                                                                                             | 20, 22, 24, 28, 32 |
| `section` | 40     | Between sections                                                                                                                               | 36, 44, 48, 56, 64 |

A few of today's lengths have no place in the list, because they are something else: 30 and 46 are sums (see "How the map keeps working"), −8 and −16 pull something out by a space, 1.6em is the room for the numbers of a list, and −1 hides words that only a screen reader needs.

### Corners

| Name      | Pixels | What it is for                                              | Today                                        |
| --------- | ------ | ----------------------------------------------------------- | -------------------------------------------- |
| `mark`    | 4      | Chips, and marks in code                                    | 3, 4, 5                                      |
| `control` | 8      | Buttons, rows, cards, notes                                 | 6, 7, 8, 10, and 12 on the button for a path |
| `box`     | 12     | Boxes, panels, the map. Twice this, so 24, for a round card | 12, and 24 on a round card                   |
| `round`   | 999    | Dots, ticks, counts and the bar of the grip                 | 2, 9, 50 %                                   |

**A round card** stands for code that another story of today's map shows. Its corners are twice `box`, 24 pixels, as today, and not `round`. With `round` the first letters of a long name, and the words "in story 1", would lie on its frame or outside of it, by up to 9 pixels. With a short name on one line it is 48 high, and looks the same with both. Jj chose this on 2026-12-26. The new map has no such card.

### Line widths

| Name     | Pixels | What it is for                                                                                                | Today                               |
| -------- | ------ | ------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `frame`  | 1      | Every frame, every line that separates, and the line of the focus inside the frame of what can be picked      | 1                                   |
| `link`   | 1.5    | A line for one link, the dashed frame of unchanged code, and what is further on                               | 1.5, and 1 for "Other links"        |
| `lit`    | 2      | What is lit, a line for 2 to 7 links, the arrow of a row, the underline of a link under the mouse             | 2, 2.5                              |
| `strong` | 3      | The focus, what is picked, or can be picked and is held down, the ring of a warning, a line for 8 to 31 links | 3                                   |
| `stripe` | 4      | What is open, and a line for 32 links or more                                                                 | 4, 5, and 8 in high contrast colors |

- **A line on the map** has one of these widths, by how many links it stands for, those of both ways together.
- **One that is lit** counts only the links that are lit, as its color and its arrowheads do, and is one step wider than that, up to `stripe`. So it can be thinner than it was before the pick. What is further on is always `link`.
- **A thicker frame grows inward,** so that no word moves. Three things lie outside: the second frame of a circle, that of "Show only" around what is lit, and the focus on all that has no frame of a pick, such as a button.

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

| Name    | Milliseconds | What it is for                                                                                                                  | Today   |
| ------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `quick` | 120          | The arrow of a row that opens                                                                                                   | 120 ms  |
| `move`  | 240          | The map slides to something close by that is out of sight, and zooms with the zoom buttons                                      | At once |
| `far`   | 480          | The map zooms out, moves over to something further away, and zooms in again. Also "Whole map", "Focus" and the way back from it | At once |

That the map zooms on the way to something further away is new: record [0093](../decisions/0093-the-code-panel.md) and [the design of the map](DS-001-map-layout.md) say that it only moves. DT-051 (#100) builds it, and writes the record that changes them.

Every movement has the same curve, `--ease`: `cubic-bezier(0.3, 0, 0.2, 1)`. It starts gently, is fastest before the middle, and ends softly. React Flow, which moves the map, takes a curve as a function, so DT-051 (#100) needs the same one in TypeScript too.

### Strength

Full strength needs no name. The others are never for words.

| Name        | Light | Dark | High contrast | What it is for                                                              | Today                           |
| ----------- | ----- | ---- | ------------- | --------------------------------------------------------------------------- | ------------------------------- |
| `further`   | 0.7   | 0.7  | 0.7           | What is linked with the pick through other code                             | New                             |
| `faint`     | 0.25  | 0.2  | 0.45          | The lines of all that is dimmed, and the band behind a line under the mouse | 0.4 for lines, 0.3 for the band |
| `glow`      | 0.24  | 0.2  | None          | The wide fade around what is picked                                         | New                             |
| `glow-near` | 0.1   | 0.1  | None          | The narrow band close to its frame                                          | New                             |

`further` is 0.7 where the trial of the map had 0.5: at 0.5 nearly all of its lines and frames fall below 3 to 1, some to 2.1.

**The glow** lies in `path` around what is picked, and tells it from all that is lit with it. It starts right at the frame, without a gap, and has two parts: a narrow band at `glow-near`, and a wide, soft fade at `glow`. The fade could have 0.37 in light colors and 0.22 in dark ones at most: above that, a line that ends at the pick has less than 3 to 1 against it. How both are drawn stands under ["The glow of a pick"](#the-glow-of-a-pick).

### Sizes to press, and signs

| Name          | Pixels | What it is for                                                                                                             | Today      |
| ------------- | ------ | -------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `press`       | 36     | The least height of a button, a row and a section tab                                                                      | 36, 44, 48 |
| `press-small` | 24     | The least height and width on the map, in the head of the panel when the window is low, and of a link on a line of its own | 24, 28     |
| `icon-arrow`  | 8      | The arrow of a row                                                                                                         | 7          |
| `icon-sign`   | 16     | The tick                                                                                                                   | 16         |

### Colors

| Name        | Light        | Dark         | What it is for                                                                                                       |
| ----------- | ------------ | ------------ | -------------------------------------------------------------------------------------------------------------------- |
| `bg`        | `#f2f4f5`    | `#1a2026`    | The page                                                                                                             |
| `lane`      | `#e8ecee`    | `#212930`    | A quieter ground: boxes on the map, rows under the mouse, what is dimmed or unchanged                                |
| `card`      | `#ffffff`    | `#2a333b`    | Cards, buttons, panels and code                                                                                      |
| `ink`       | `#16202a`    | `#e8edf0`    | Words, what is on, and the frame of what "Show only" shows                                                           |
| `mute`      | `#515d68`    | `#a9b5be`    | Quieter words, and the arrow of a row                                                                                |
| `line`      | `#c9d1d6`    | `#43505a`    | Lines that separate, and the frame of what is dimmed                                                                 |
| `wire`      | `#7b8892`    | `#7a8b96`    | The frame of what can be pressed, and lines on the map                                                               |
| `path`      | `#2b50c8`    | `#a6bbff`    | "Here", and what leads here: what is picked or pressed on the map, the focus, what is open, a story, the main button |
| `path-bg`   | `#e6ebfb`    | `#2d3a63`    | The ground behind it                                                                                                 |
| `in`        | As `path`    | As `path`    | Incoming: what uses it                                                                                               |
| `in-bg`     | As `path-bg` | As `path-bg` | The ground behind it                                                                                                 |
| `out`       | `#006c6b`    | `#22b8b5`    | Outgoing: what it uses                                                                                               |
| `out-bg`    | `#dcf1f1`    | `#1e383b`    | The ground behind it                                                                                                 |
| `both`      | `#7d2ae8`    | `#b981ff`    | Both ways                                                                                                            |
| `both-bg`   | `#f0e6fd`    | `#352b52`    | The ground behind it                                                                                                 |
| `circle`    | `#a81f74`    | `#f7a3d0`    | A circular dependency                                                                                                |
| `circle-bg` | `#fae6f1`    | `#55294a`    | The ground behind it                                                                                                 |
| `risk`      | `#744700`    | `#f2c46d`    | A warning, a gap                                                                                                     |
| `risk-bg`   | `#fbebcb`    | `#4a3a1c`    | The ground behind it                                                                                                 |
| `add`       | `#15632f`    | `#8fdda9`    | Lines added                                                                                                          |
| `add-bg`    | `#e2f3e7`    | `#23402f`    | The ground behind it                                                                                                 |
| `del`       | `#a02e1b`    | `#ffb3a2`    | Lines removed, removed code, links only the old code has                                                             |
| `del-bg`    | `#fbe7e2`    | `#4b2c27`    | The ground behind it                                                                                                 |

- **They keep their meaning.** The 17 colors of today have the same names, and all but one the same values. `wire` is a little lighter in dark colors than today's `#74848f`, which fell below 3 to 1 on a card that is lit. New are the four for outgoing and both ways.
- **`in` and `in-bg` have no value of their own.** They point to `path` and `path-bg`, so incoming is the blue of the page, and one row can part the two later.
- **Blue means "here, and what leads here".** The things that are blue can be told apart by their shape: what is picked has a thick frame and a glow; the focus is a frame with a gap, or a thin line inside the frame of what can be picked; what is open has a stripe at its left; what is lit has a thinner frame and a tint; and the main button is filled.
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

That goes for the frame of what can be pressed, for each frame or line that shows a state, for dots, rings, ticks and arrows, and for the focus. A frame counts against both of its sides. The line of the focus inside the frame of what can be picked counts against the ground of that thing, where it has at least 5.65 to 1 at a zoom of 100 %. A tint can't reach it: it has 1.00 to 1.49 to 1 against the ground around it, so it never says anything alone. A frame, a stripe or a word always says the same.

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

**What lies on the glow of a pick,** against the glow right at the frame of a long side, where it is strongest: the frame of the pick, the lines that end at it, the tick and the number of a step at its corners, and the small "Focus" below a card without a box. The focus of that button and of such a line lies there too, in `path`. That of the pick itself doesn't, because it is inside its frame. The column is the ground under the glow:

|        | `bg`        | `lane`      |
| ------ | ----------- | ----------- |
| `path` | 4.08 / 5.09 | 3.86 / 4.59 |
| `out`  | 3.75 / 3.92 | 3.54 / 3.53 |
| `both` | 3.74 / 3.49 | 3.53 / 3.14 |
| `ink`  | 9.89 / 8.12 | 9.35 / 7.32 |

On the tint of a section around a card in focus, where a piece can be picked, its frame has at least 3.63 to 1. The words on the pick itself stand on `card`, so they have what the first table says. Words in `mute` beside it have 4.5 to 1 from 5 pixels away, and in none of the drawings one stands on the glow at all. A softer line can pass right by a pick: that is under "Below 3 to 1, on purpose".

### Below 3 to 1, on purpose

| What                                                         | On                          | Light | Dark  | Why                                                                                                                                                                                             |
| ------------------------------------------------------------ | --------------------------- | ----- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `line`                                                       | `bg`                        | 1.40  | 1.98  | It only separates two parts, or frames what is dimmed                                                                                                                                           |
| `line`                                                       | `lane`                      | 1.30  | 1.77  | The frame of a card or file that is dimmed                                                                                                                                                      |
| `line`                                                       | `card`                      | 1.54  | 1.54  | It only separates two parts                                                                                                                                                                     |
| `line`                                                       | `path-bg`                   | 1.29  | 1.33  | It only separates the bar of an open link from the code below it                                                                                                                                |
| `line`                                                       | `circle-bg`                 | 1.30  | 1.40  | It only separates the bar of a circle from the code below it                                                                                                                                    |
| `del` at `faint`                                             | `bg`                        | 1.51  | 1.58  | A line between two folders that only the old code has, on today’s map by folder. On the new map it is `wire` like the others while something is picked                                          |
| `del` at `faint`                                             | `lane`                      | 1.49  | 1.58  | A line that only the old code has, on today’s map by story. On the new map it is `wire` like the others while something is picked                                                               |
| `path` at `faint`                                            | `bg`                        | 1.46  | 1.55  | The band behind a line under the mouse. The line on it has 3 to 1 against it, as above, but for the two below                                                                                   |
| `path` at `faint`                                            | `lane`                      | 1.45  | 1.55  | The band behind a line under the mouse. The line on it has 3 to 1 against it, as above, but for the two below                                                                                   |
| `wire`                                                       | `path` at `faint` on `bg`   | 2.24  | 2.99  | An ordinary line under the mouse, until it turns `ink` with DT-055 (#106). The band says which line it is. Today's page has the band over the line and not behind it, which gives 2.66 and 3.43 |
| `wire`                                                       | `path` at `faint` on `lane` | 2.10  | 2.68  | The same on a box. On today's page 2.50 and 3.07                                                                                                                                                |
| `wire` at `faint`                                            | `bg`                        | 1.28  | 1.31  | A line that has nothing to do with the pick                                                                                                                                                     |
| `wire` at `faint`                                            | `lane`                      | 1.27  | 1.32  | A line that has nothing to do with the pick                                                                                                                                                     |
| `ink`                                                        | `path`                      | 2.42  | 1.59  | The frame of the main button under the mouse, against the button itself. Against the page around it, it has more than 13                                                                        |
| The glow, right at the frame                                 | `bg`                        | 1.51  | 1.71  | The label in the bar names what is picked, and its frame is thick too. A stronger glow would be too strong for the lines that end at the pick                                                   |
| The glow, right at the frame                                 | `lane`                      | 1.48  | 1.70  | The label in the bar names what is picked, and its frame is thick too. A stronger glow would be too strong for the lines that end at the pick                                                   |
| A line at `further` that runs right along the pick           | The glow                    | 2.39  | 2.28  | It only passes by. From 22 pixels away it has 3 to 1 again, and so has the rest of it                                                                                                           |
| The middle of the light, on a line                           | `bg`, `lane`                | 1.52  | 10.38 | For half a second at one place. The rest of the line keeps its color, and the light says nothing that the line doesn’t say                                                                      |
| The same, on the frame of the pick                           | `bg`, `lane`                | 1.17  | 14.74 | For a second at one place. The other parts of the frame stay `path`                                                                                                                             |
| The same, on the frame of what is linked                     | `bg`, `lane`                | 1.01  | 14.06 | For a second and a half, around the place where the line ends                                                                                                                                   |
| A line that ends at the pick, while the light is on the glow | The glow in the light       | 2.37  | 1.42  | For a second at one place, and only on the last 7 pixels of the line                                                                                                                            |
| `lane`                                                       | `bg`                        | 1.07  | 1.11  | Two grounds. A box also has a frame in `wire`                                                                                                                                                   |

**The softer line beside a pick stays as it is.** Jj saw it beside two other ways: a glow so faint that the line has 3 to 1 everywhere, and a gap in the glow along the line. For the first, only 4 % of the glow could stay in light colors, and 32 % in dark ones.

**The line of the focus inside a frame gets weak on a small map.** From which zoom on stands under ["One frame from the press to the pick"](#one-frame-from-the-press-to-the-pick).

What is dimmed can still be pressed, although its frame or its line is this faint. That is what dimmed means: it has nothing to do with the pick. Its words keep 4.5 to 1, and under the mouse, held down or with the focus its frame or its line is as strong as on everything else.

Not in these tables, because there is nothing to see: a filled shape against a frame in its own color, the gap between the two frames of a circle, and the sign of an empty tick.

### When colors look alike

With red-green blindness, two of the three directions can look almost the same. Their distance is then 2 to 5, where it is 13 to 21 for other readers (in OKLab, times 100). That is why the lines also have arrowheads and words, and what is lit shows the end of a line.

## The states

Each state looks the same on everything that has it. The names in the last column are a proposal: the ticket that builds a component may choose better ones, but a state is always in the page's structure and not only in its colors, so that a screen reader and a test can tell it.

| State                         | Look                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | In high contrast colors                                                                                                                                                                                                                                                        | What carries it                                                                                                                                                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normal                        | `card` behind, a `frame` in `wire`, words in `ink`. A box has `lane` behind                                                                                                                                                                                                                                                                                                                                                                                                                     | Frame and words in the color of text                                                                                                                                                                                                                                           | —                                                                                                                                                                                                                                  |
| Under the mouse               | The frame turns `ink`, as wide and as dashed as it was. What is on turns `mute`. A row gets `lane` behind it, and the arrow of one that opens turns `ink`. The underline of a link gets as thick as `lit`, in the color of its words. A line on the map has a band in `path` at `faint` behind it. It has full strength then, is one step wider, and turns `ink` if it was in `wire`, and the two things it links get a frame as thick as `lit` in `ink`. What has the frame of a pick keeps it | The frame and the arrow get the color of a selection, but the frame of what is picked keeps the color of text. An underline only gets thicker                                                                                                                                  | `:hover`                                                                                                                                                                                                                           |
| Focus                         | What can be picked and has a frame, such as a card, a file or a box: [the frame of a pick](#one-frame-from-the-press-to-the-pick), without its glow. The keyboard adds a line as thick as `frame` in `path` inside it, with a gap of `hair` between them. Everything else: a frame as thick as `strong` in `path`, `hair` outside of the thing, or inside where it would be cut off. A line on the map has it along both sides in place of the band, and otherwise looks as under the mouse     | The same, in the color of a selection. On a pick only the line inside has that color, and its frame keeps the color of text                                                                                                                                                    | `:focus-visible`. But the frame of a pick is already there with `:focus`: after a press of the mouse the map can move the focus there itself, and the reader has to see where. The line inside it comes only with `:focus-visible` |
| Held down                     | What can be picked and has a frame: the frame of a pick, without its glow. Its ground stays. What has that frame already, because it is picked or has the focus, doesn't change. Everything else: as under the mouse, with `lane` in place of `card`. The main button turns `ink`                                                                                                                                                                                                               | As under the mouse, and as thick as `strong` on what can be picked. A pick keeps the color of text                                                                                                                                                                             | `:active`                                                                                                                                                                                                                          |
| On                            | `ink` behind, words in `bg`                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | The colors of a selection, words and ground                                                                                                                                                                                                                                    | `aria-pressed`, in a switch `aria-checked`, on "+ 3 more" `aria-expanded`                                                                                                                                                          |
| Here, a section tab           | `card` behind, a frame in `wire`, weight 600                                                                                                                                                                                                                                                                                                                                                                                                                                                    | A frame as thick as `lit`                                                                                                                                                                                                                                                      | `aria-current="page"`                                                                                                                                                                                                              |
| Picked, on the map            | A frame as thick as `strong` in `path` with [the glow](#the-glow-of-a-pick) around it, `card` behind, and the name in weight 600. The box around it has a frame as thick as `lit` in `path`, and no glow. A line turns `path` and one step wider, without a glow, and the two things it links get a frame as thick as `lit` in `path`, without a tint. When those two are boxes, the files or cards in them that hold the code of its links get that frame too. Its dashes stay                 | The frame of the pick and that of the box around it have the color of text, without the glow: everything that is lit has the color of a selection there, and so has the focus. A line and its two ends have the color of a selection, and it is the only line at full strength | `data-is-picked`, and "picked" in its name. Not `aria-pressed`: that promises that a second press lets go of it, and here Enter on it is "Focus"                                                                                   |
| Shown by "Show only"          | A frame as thick as `lit` in `ink`. A file and a box say how many of their cards: "3 of 22"                                                                                                                                                                                                                                                                                                                                                                                                     | The same                                                                                                                                                                                                                                                                       | `data-has-fact`, as today, and the fact in its name                                                                                                                                                                                |
| Open beside the map           | A frame in `path`, with a `stripe` in its place at the left, and `path-bg` behind                                                                                                                                                                                                                                                                                                                                                                                                               | The stripe                                                                                                                                                                                                                                                                     | `aria-current="true"`                                                                                                                                                                                                              |
| Lit                           | A frame as thick as `lit` and a tint, both in the color of the direction. A box has the frame, but no tint. A file or a card in a box shows [the end of a line](#words-and-ends-of-lines) in that color: a dot when it uses the pick, an arrowhead when the pick uses it, and both when both. The line at its box says how many: "4 use it", "it uses 1"                                                                                                                                        | The frame, the end of a line, and the words on the line, in one color                                                                                                                                                                                                          | `data-lit="in"`, `"out"` or `"both"`, and "incoming", "outgoing" or "both ways" in its name                                                                                                                                        |
| Further on                    | A frame as thick as `link` in the same color at `further`, and so is the end of a line. No tint. A box with nothing direct says "4 further on" in `mute`                                                                                                                                                                                                                                                                                                                                        | The same, fainter                                                                                                                                                                                                                                                              | `data-is-further` beside `data-lit`, and "further on, 2 steps away" in its name                                                                                                                                                    |
| In a story                    | Lit in `path`, with the number of its step, on a file "20 of 22", and on a box "20 in it", both in `path` and weight 600. The step the reader is at is the pick, and looks like it. Where only its file can be seen, that has the number                                                                                                                                                                                                                                                        | As lit                                                                                                                                                                                                                                                                         | `data-lit="story"`, and "step 7 of the story" in its name                                                                                                                                                                          |
| In a circle                   | A `frame` in `circle`, a gap of `hair`, and around it a second one as thick as `lit`. `circle-bg` behind, but not in a box. How many of its cards are in it stands in `circle` and weight 600: "2" on a file, "2 in it" on a box                                                                                                                                                                                                                                                                | Both frames                                                                                                                                                                                                                                                                    | `data-lit="circle"`, and "circular" in its name                                                                                                                                                                                    |
| Dimmed                        | Words in `mute`, `lane` behind, the frame in `line`. A chip has a frame in `line` in place of its ground, dots and rings are in `wire`, a tick in `mute`. A line on the map keeps its width and its dashes, in `wire` at `faint`                                                                                                                                                                                                                                                                | Words, dots and frame in the gray of the system                                                                                                                                                                                                                                | `data-is-dimmed`. Its name says nothing about it, because the others say what they are                                                                                                                                             |
| Unchanged code                | `lane` behind, words in `mute`, a dashed frame as thick as `link` in `wire`                                                                                                                                                                                                                                                                                                                                                                                                                     | The dashed frame                                                                                                                                                                                                                                                               | `data-kind="unchanged"`, and "unchanged" in its name                                                                                                                                                                               |
| Removed code                  | `del-bg` behind, and the name in `del` with a line through it                                                                                                                                                                                                                                                                                                                                                                                                                                   | The line through the name                                                                                                                                                                                                                                                      | `data-kind="removed"`, and "removed" in its name                                                                                                                                                                                   |
| Reviewed                      | A tick at the top left. On a file of which only some cards are, "✓ 7"                                                                                                                                                                                                                                                                                                                                                                                                                           | The tick, in the colors of a selection                                                                                                                                                                                                                                         | "reviewed" in its name, on a file "7 of 22 reviewed"                                                                                                                                                                               |
| With a warning                | A ring in place of its dot, and chips where it shows its details. A file and a box have the ring when one of their cards has a warning                                                                                                                                                                                                                                                                                                                                                          | The ring, in the color of text                                                                                                                                                                                                                                                 | The warnings in its name                                                                                                                                                                                                           |
| A line only the old code has  | In `del`, with the dashes `old`. While something is picked it has the color and strength of the pick, and only the dashes tell                                                                                                                                                                                                                                                                                                                                                                  | The dashes                                                                                                                                                                                                                                                                     | "only in the old code" in its name                                                                                                                                                                                                 |
| A line through unchanged code | The dashes `through`                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | The dashes                                                                                                                                                                                                                                                                     | "through unchanged code" in its name                                                                                                                                                                                               |
| Off                           | A dashed frame in `wire`, words in `mute`. It stays where it is, can be reached, and says why                                                                                                                                                                                                                                                                                                                                                                                                   | Words and dashed frame in the gray of the system                                                                                                                                                                                                                               | `aria-disabled`, with `aria-describedby` for the reason                                                                                                                                                                            |

**More than one at once**

A card can be removed, lit, reviewed and under the mouse at the same time. Each part of its look then has an order, and the first state that holds decides:

| Part                       | Order                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ground of a card or a file | Dimmed `lane`; further on `card`, or `lane` for unchanged code; removed `del-bg`; picked `card`; lit, in a story or in a circle its tint; open `path-bg`; unchanged `lane`; and else `card` |
| Frame                      | Picked, held down or with the focus; around what is picked; in a circle; lit or in a story; further on; shown by "Show only"; dimmed; open; unchanged; and else the normal one              |
| Color of the name          | Dimmed `mute`; removed `del`; unchanged `mute`; and else `ink`                                                                                                                              |

- **These always stay:** the dashes of unchanged code, the line through a removed name, the end of a line, the tick, the number of a step, the ring of a warning, and the stripe of code that is open. There are two exceptions. A pick has no stripe. And in the title of a box the ring stands beside the number of cards, so it goes with it: the small "Focus", "20 in it", "3 of 37" and "4 further on" take the place of both. The files in the box still have their rings.
- **Under the mouse** only the color of the frame changes, so what is lit can still be told by its width, its tint and the end of its line. What is picked or has the focus keeps its blue frame: the mouse is still on it right after the press, and a dark frame would hide what the press did. One that has the color already stays as it is too, as that of "Show only": only the pointer tells. In high contrast colors that goes for what is lit too.
- **Only the pick glows,** and only one thing in a view. The box around it and what comes in have a frame in `path` too. So the glow tells at a glance which one was picked: its thick frame alone can also mean that something is held down or has the focus. It is the same on a box, a file and a card. A picked line has none: its color, its width, and the frames at its two ends tell. Outside the map nothing is picked today: a section, a link or a line of code is open, and has a mark of its own. If something is picked there one day, it gets the same frame and glow. While a circle is lit nothing glows, because no single card of it was picked.
- **Where the picked card can't be seen,** what stands for it looks picked, with the glow: its file on the map with boxes, its folder while that is closed, and its group beside the one in focus. Where the card can be seen, its file and its folder are only the box around it.
- **In a box that is picked,** the files and cards look as with nothing picked, because all of them were picked with it.
- **A card in focus** has the glow until a piece in a section around it is picked. Then that piece has it, and the card in focus a frame as thick as `lit` in `path`. A group in focus that is the pick itself has no frame that could glow: its title names it, and it looks as with nothing picked.
- **A picked line** takes the place of what was picked before: everything but the line and what is at its two ends is dimmed. By folder, a line between two folders lights the links behind it too, as today. With the focus, there is a gap of `hair` at both its sides, and then the frame of the focus.
- **Picked and open** is the usual case on the new map, because picking a card opens its code. It then looks picked, without the stripe. The stripe is for code that is open while something else is picked.
- **Lit, further on or in a circle, and shown by "Show only" too:** it keeps its frame, and gets a second one around it, as thick as `lit` in `ink`.
- **Picked or lit, but without the fact of "Show only":** it keeps its look, as today. While something is picked, the pick says what is dimmed.
- **A box and "+ 34 more"** always have `lane` behind.
- **Dashed means "not part of this":** on a card that its code didn't change, on a button that there is nothing to press.

### One frame from the press to the pick

These things on the map can be picked and have a frame: a card, also as a piece around a card in focus; a file; a box, but not a folder; and a group beside the one in focus. "In focus" is what the button "Focus" has opened. "With the focus" is where the keyboard is.

Their frame is the same while they are held down, while they have the focus, and while they are picked: as thick as `strong`, in `path`, on the thing's own edge. So the blue frame neither moves nor shrinks when something is picked. The glow comes with the pick, and the rest turns into the look of a pick: `card` behind a card or a file, and no stripe. A pick has no second frame either, so that of a circle, or of "Show only" around something lit, goes at that moment.

- **For a box, its title is the button,** but the frame and the line of the focus are those of the box. Only a press on the title counts, not one on a file in the box or on the small "Focus".
- **What can't be picked** keeps the focus outside: buttons, chips, links and "+ 34 more". So does the title of a folder, and of a story on today's map: it only opens the box, as every row that opens. And so does a round card, because a press on it goes to the card that it stands for.
- **A line on the map** can be picked, but has no frame, so it has the focus at its two sides. The title of a group in focus has it inside, because the edge of the map would cut it off.
- **After a press of the mouse** the line inside isn't there. The focus is there all the same, and the next key shows the line. That was tried in Chromium only.
- **A press that picks nothing,** because it was let go beside the thing or moved the map, leaves the focus on the thing, as today. So the frame stays there without a glow until the focus moves on.
- **In high contrast colors** the frame is in the same place too, but it changes its color with the pick, from that of a selection to that of text. All that is lit has the color of a selection there.

The blue frame takes the place of the thing's own one, and all else stays:

| The thing is                      | What stays, and still tells                                                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lit, or in a story                | Its tint, the end of its line, and the number of its step                                                                                            |
| Further on                        | The end of its line, as soft as before. The blue frame has its full strength                                                                         |
| Around what is picked             | The small "Focus" in its title, and the pick in it                                                                                                   |
| Dimmed                            | `lane` behind, and its words in `mute`                                                                                                               |
| Unchanged code                    | The dashes: the blue frame has them too, as it has when the thing is picked. The line inside is solid                                                |
| Open beside the map               | The stripe, which is there in place of the frame at the left, and `path-bg`. Beside the stripe the gap to the line inside is only as wide as `frame` |
| In a circle                       | The second frame around it, and the tint of a card or a file                                                                                         |
| Shown by "Show only"              | "3 of 22" on a file and a box. On a card only its name says it for that time, because a second frame around it would be the jump that Jj didn't want |
| Lit, and shown by "Show only" too | The second frame in `ink` around it                                                                                                                  |
| Picked                            | All that a pick has, with the glow                                                                                                                   |

- **The thin line is all that tells the focus on a pick.** On what has a blue frame already it tells most: what comes in, what is in a story, and the box around a pick only get a frame that is one step wider. In high contrast colors that goes for all that is lit. On everything else the blue frame itself tells.
- **The line gets thinner with the map.** At a zoom of 100 % it is clear on every screen. On a sharp screen it stays clear down to 50 %, is weaker than 3 to 1 at 35 %, and has run into the frame at 20 %. On a normal screen it is weaker than 3 to 1 at 71 %, in light colors and on some grounds in dark ones, and has run into the frame at 50 %. Then nothing on a pick shows that it has the focus too. That is under ["Not settled yet"](#not-settled-yet).
- **It comes close to the words of a file.** In one 28 high there are 2 pixels between the line and the tallest letters, and 1.25 below a "g". In a detailed one the ring of a warning touches it. Only an accent on a capital letter lies on it. The heights stay as they are, because the line is there only while somebody uses the keyboard.

## Components

Those in the first two tables are shared, and so is the frame of a card and of a box with its states: DT-048 (#97) builds each once, in `packages/web/src/ui/`. What stands in a card or a box, and the rest of the map, stays with the map. So does the glow of a pick, which lies below the lines. All that can be pressed also have the states normal, under the mouse, focus and held down, so the tables only name the others.

**With its styles in a file next to it:** the section tab, in `section-tabs.tsx`. The styles of the others are in `packages/web/src/app/styles.css`. How such a component is written is in [`packages/web/README.md`](../../packages/web/README.md#how-a-shared-component-is-written).

### Things to press

| Component                    | When to use it                                                                                                                                                                                                                                                                                                                                                         | Role and name                                                                                         | Other states    | Takes the place of                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Main button**              | The next step a view asks for: "Open the map", and "Focus" as long as a box, a file or a card is picked that isn't in focus already. "Focus" stands in the bar right after the label of the pick, and small beside the pick itself: in the title of its box, or `tight` below a card that has no box, at its right end. For a piece in a section it is only in the bar | `button`, or `a` when it leads to another section                                                     | Off             | "Open the map" in the overview, which looks like every button                                                     |
| **Button**                   | Every other action, and what is on or off by itself: "Other links", "Reviewed"                                                                                                                                                                                                                                                                                         | `button`                                                                                              | On, off         | `.button` in `tool.tsx` and what is made of it                                                                    |
| **Small button**             | The same where a row is low: on a card, in a box, and in the head of the panel when the window is low. Its words are in `caption`, and only in the head of the panel they stay as they are on the button it was before                                                                                                                                                 | `button`. Its name says more where its words are short, as "Path of story 3"                          | On, off, dimmed | `.path-button`, `.use-row`, and `.button` in `.panel-head` when the window is low                                 |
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

| Component            | What it is for                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Role and name                                                             | States                                        | Takes the place of                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Dot**              | A piece of changed code, larger for more changed lines. As a ring: it has a warning                                                                                                                                                                                                                                                                                                                                                                                                       | Not read out (`aria-hidden`): what holds it says it in words              | Normal, warning, dimmed                       | `.dot`, `.dot-warned`                                                                                       |
| **Tick**             | Reviewed, on the corner at the top left. On a file of the new map also "✓ 7", when only some of its cards are                                                                                                                                                                                                                                                                                                                                                                             | Not read out, as above                                                    | Normal, dimmed; on a button also empty        | `.reviewed-sign`                                                                                            |
| **Number of a step** | Which step of the story a card is, on the corner at the top right. It has the shape of a tick                                                                                                                                                                                                                                                                                                                                                                                             | Not read out: "step 7 of the story" is in the name of what holds it       | In `path`; the step the reader is at in `ink` | New                                                                                                         |
| **Count on a box**   | How much of a story or a folder is reviewed: "2 of 5 reviewed", on the edge of its box. Its frame is in `line`, because it can't be pressed                                                                                                                                                                                                                                                                                                                                               | Words that describe the title of the box                                  | —                                             | `.reviewed-count`                                                                                           |
| **Chip**             | A short fact or warning on a card or in a list                                                                                                                                                                                                                                                                                                                                                                                                                                            | Words, in a list with a name such as "Warnings in this story"             | Fact, warning, dimmed                         | `.chips li`, `.chip`, `.chip-plain`, `.story-warnings li`                                                   |
| **Line counts**      | Lines added and removed: "+31 −0"                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Not read out: "31 lines added, 0 removed" is in the name of what holds it | Normal, dimmed                                | `.line-counts`, `.lines-added`, `.lines-removed`                                                            |
| **Note**             | A few sentences about the code beside it, and what to do when something failed                                                                                                                                                                                                                                                                                                                                                                                                            | `note`; when something failed `alert`                                     | Plain, warning, failed                        | `.code-notes > li`, `p[role=note]`, the page of `failure.tsx`                                               |
| **Code in a text**   | A name, a path or a piece of code inside a sentence                                                                                                                                                                                                                                                                                                                                                                                                                                       | Words                                                                     | Normal, quiet for a path                      | `.code-name`, `.place`, `.source`, a bare `code` in two files, and the code font written out in five places |
| **Group of tools**   | Buttons and switches that belong together, with their title                                                                                                                                                                                                                                                                                                                                                                                                                               | `group`, named by its title                                               | —                                             | `.tools`                                                                                                    |
| **Legend**           | What the signs on this view mean, and only those that are on it. For a pick they are lines, each with a dot and an arrowhead at its ends: "Uses it", "It uses", "Both ways", "Further on, in the same colors". What is picked isn't one of them, because the bar names it, but in a story "You are here" is. For a pick it also says that the numbers on the lines count the pieces of code with a link that was found. The drawings above show only the signs that each of them is about | A section with a title and a list. The samples aren't read out            | —                                             | `.legend`, `.map-legend`, `.card-sample`                                                                    |

### On the map

**The line between two boxes** is in `packages/web/src/map/boxes/box-line.tsx`, with its styles next to it. The page doesn't show it yet: that comes with the map with boxes of files, DT-054 (#105), and its colors for a pick with DT-055 (#106).

| Component                     | What it is for                                                                                                                                                                                                                                      | Role and name                                                                                                                                                                                                     | Other states                                                                                                                                                                                                                                        | Takes the place of                                                                    | Ticket                                     |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------ |
| **Card**                      | One piece of code                                                                                                                                                                                                                                   | `button`. Its name has the code, its file, what changed, its warnings, and each state in words. A button can't hold another one or a list, so a chip to press lies over the card, beside it in the page, as today | Picked, open, lit, further on, in a story, in a circle, shown, dimmed, unchanged, removed, reviewed, with a warning. Round, with corners of 24, where it stands for code of another story, until DT-059 (#110)                                      | `.card`                                                                               | DT-048 (#97), DT-055 (#106)                |
| **File in a box**             | One file, with its number of cards                                                                                                                                                                                                                  | `button`, named like a card                                                                                                                                                                                       | The same, but never round                                                                                                                                                                                                                           | New                                                                                   | DT-054 (#105), DT-055 (#106)               |
| **Box**                       | A group of files, a file of a group in focus, a folder. Their titles tell them apart: a group has a name and "37 cards", a file its file name and a bare number, a folder an arrow and its path, and a story of today's map an arrow and its number | `group`, named by its title and its kind: "group", "file", "folder". The title is a `button` that picks it, or opens a folder                                                                                     | Picked, around what is picked, lit, further on, in a story, in a circle, shown, dimmed, reviewed, with a warning; a file in focus also unchanged and removed. Lit it still says how many cards it has, and with nothing direct in it "4 further on" | `.story-box`, `.folder-box`                                                           | DT-048 (#97), DT-054 (#105), DT-055 (#106) |
| **Line**                      | The links between two boxes or cards                                                                                                                                                                                                                | `button`, as "Folder and MapState, 15 links"                                                                                                                                                                      | One of four widths; picked, lit, further on, in a circle, dimmed; old code only, through unchanged code. The link that is pressed is the pick, so it stays lit                                                                                      | `.line`, `.path-lines`, `.line-head`, `.pressable-line`, `.line-ring`, `.lines-other` | DT-054 (#105), DT-055 (#106)               |
| **Words on a line**           | How many pieces of code at its other end use the pick, and how many the pick uses: "4 use it", "it uses 1", or both. "It" is the pick. On a line that is lit in full, and [not in every view](#words-and-ends-of-lines)                             | Not read out: the name of the line says it                                                                                                                                                                        | In `in`, in `out`, or one of each                                                                                                                                                                                                                   | New                                                                                   | DT-055 (#106)                              |
| **End of a line**             | On a lit file or card in a box: a dot when it uses the pick, an arrowhead when the pick uses it. The line itself ends at the box around it                                                                                                          | Not read out: "incoming", "outgoing" or "both ways" is in the name of what holds it                                                                                                                               | One for each direction; softer when it is further on                                                                                                                                                                                                | New                                                                                   | DT-055 (#106)                              |
| **Moving light**              | A button above the map, beside its switches, that stops [the light on a pick](#the-light-on-a-pick) and starts it again. It is on at first, the page remembers it as long as it is open, and it isn't there for a reader who has no light           | `button` with `aria-pressed`                                                                                                                                                                                      | On, off                                                                                                                                                                                                                                             | New                                                                                   | DT-055 (#106)                              |
| **Label of the pick**         | What is picked, in focus or read. It stands first in the bar above the map, or right after "Back to the map"                                                                                                                                        | `status`. It looks like something that is on, but it isn't a button and is no stop for Tab                                                                                                                        | —                                                                                                                                                                                                                                                   | `.map-status`                                                                         | DT-055 (#106)                              |
| **Story button**              | One for each story that fits in a row above the bar, and always one for the story that is read. The last button says how many more there are and opens them: "+ 3 more"                                                                             | A button with the number and the name of the story                                                                                                                                                                | On; "+ 3 more" also open                                                                                                                                                                                                                            | New                                                                                   | DT-059 (#110)                              |
| **Title of a group in focus** | Its name, what it is, and what it holds. It stays while the view is dragged                                                                                                                                                                         | A heading. It gets the focus when the group opens                                                                                                                                                                 | —                                                                                                                                                                                                                                                   | New                                                                                   | DT-056 (#107)                              |
| **Group beside it**           | A group that is linked with the one in focus. Those at one side stand under a title in `label`, weight 600 and `mute`, such as "Groups that mostly use it"                                                                                          | `button`, which picks it                                                                                                                                                                                          | Picked, lit with "3 use it", "it uses 1" or both below its name, further on with "20 further on", or dimmed with "no link found". With nothing picked it is lit by how it is linked with the group in focus                                         | New                                                                                   | DT-056 (#107)                              |
| **Section**                   | What uses a card in focus, what it uses, and what goes both ways. Three dots before the name of a file say that the link runs through unchanged code without a card                                                                                 | `group`, named by its title: "Outgoing: uses 2"                                                                                                                                                                   | One for each direction                                                                                                                                                                                                                              | New                                                                                   | DT-057 (#108)                              |
| **"+ 34 more"**               | How much is further on behind a section, and how far                                                                                                                                                                                                | `button`. It opens more, and can't be picked                                                                                                                                                                      | Its frame is that of further on                                                                                                                                                                                                                     | New                                                                                   | DT-057 (#108)                              |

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

| What                          | Color                                                                | What else says it                                                                                               |
| ----------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Incoming, outgoing, both ways | `in`, `out`, `both`                                                  | The arrowheads, the words on the lines, "4 use it" and "it uses 1", and on each file and card the end of a line |
| Further on                    | The same three, at `further`                                         | A thinner frame and a thinner line. A box says "4 further on"                                                   |
| In a circle                   | `circle`                                                             | Two frames, long dashes on its lines, and "Circular dependency"                                                 |
| A warning                     | `risk`                                                               | A ring in place of a dot, and words                                                                             |
| Lines added and removed       | `add`, `del`                                                         | `+` and `−`                                                                                                     |
| Removed code                  | `del`                                                                | A line through the name                                                                                         |
| A link only the old code has  | `del`; while something is picked, the color and strength of the pick | Dashes                                                                                                          |
| Unchanged code                | `mute`                                                               | A dashed frame                                                                                                  |
| Dimmed                        | `mute`, `line`                                                       | No end of a line on it, and lines that are hardly there                                                         |
| Picked                        | `path`                                                               | A thick frame and the only glow, or both ends of a line framed. The label in the bar names it                   |
| Open beside the map           | `path`                                                               | The stripe                                                                                                      |
| On                            | `ink`                                                                | Light and dark change places                                                                                    |
| Focus                         | `path`                                                               | A gap between the frame and the thing, or a thin line inside the frame of what can be picked                    |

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
- **The same thing has the same word everywhere:** a piece of code, a story, a link, a gap, a warning, incoming and outgoing for the two directions, "uses it" and "it uses" for what a line says, further on.
- **Numbers are digits** and say what they count: "38 cards", "2 of 5 reviewed". A percent sign follows its number at once: "69%". Lines removed have a real minus sign.
- **Quotes and apostrophes are curly:** “ ” and ’.
- **Honest about what is missing:** "not given", "at least 14", "no link found". Never "none" when it isn't known.
- **No blame, and always a next step:** say what happened, then what to do. "DiffThread doesn’t answer", and below it which command to run again.

### What moves

- Only three things move: the arrow of a row that opens (`quick`), the view of the map (`move` or `far`), and [the light on a pick](#the-light-on-a-pick). For something that is in sight already, the map stays where it is.
- Sizes, colors and places of cards change at once, and so does the map when the reader drags it, scrolls, or moves it with the arrow keys. The glow of a pick is there at once too, and stays still: only the light moves over it.
- **The light keeps going** as long as something is picked, because Jj wants to see the direction of the links whenever they look. WCAG 2.2 asks that anything that moves by itself for more than five seconds can be stopped (2.2.2), so a button beside the switches of the map does that, and the page remembers it as long as it is open.
- **Nothing is told by the light alone.** The arrowheads, the colors and the words say the same without it.
- For a reader who asked their system for less motion, everything happens at once, also what React Flow moves, and there is no light.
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
- **Tints and shadows are gone,** so a chip, a note and a changed line of code get a frame of their own. The open line of code has an outline as thick as `lit` just inside its edge, in `Highlight`, in place of its ground and its stripe. The glow of a pick and the light need nothing in their place: the frame of the pick is as thick as `strong` and has the color of text, where that of all that is lit with it, and of the focus, has the color of a selection, and a picked line is the only one at full strength, with both its ends framed, all in the color of a selection.
- **A row and a link have no frame** that could change its color under the mouse. The arrow of a row takes the color of a selection there, and an underline gets as thick as `lit`.
- **No frame there changes a size,** so the sums of the map hold in these colors too. What can be pressed gets a border, which takes its width off the padding beside it, because the outline belongs to the focus, outside of a button and inside the frame of what can be picked. What can't be pressed, such as a chip, a note or a line of code, gets an outline just inside its edge. The second frame of a circle, and that of "Show only" around something lit, are drawn as shapes of their own around the thing, so they stay when it has the focus.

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
- **The heights of the map and the panel** in the styles hold sums too: what stands above the map, for three widths of the window, and how much of the page stays visible around it (96 and 93 today, 88 and 85 with the new values). They follow from the sizes of the buttons and the spaces between them, so they change with those. Above the map are 267, 311 and 331 pixels today, and 261, 305 and 325 with the new values: the second has one more row of buttons (`press` + `near`), and the third also one more line of words (line of `label`). The button "Moving light" needs no row of its own from a window of 960 pixels up: it was tried on the trial page, by story and by folder.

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

Its boxes are made of the same values, and its lines and words have the colors and strengths above. Since 2026-12-26 these sizes take the place of the ones that [the map's own design](DS-001-map-layout.md#the-numbers) began with, and its table says the same. Its other numbers stay.

| Size                                                 | Made of                                                                          | In the trial | New      |
| ---------------------------------------------------- | -------------------------------------------------------------------------------- | ------------ | -------- |
| Title of a box                                       | 2 × `inside` + line of `body`                                                    | 46           | 46       |
| Row of a compact file or card                        | line of `label` + 2 × `tight`                                                    | 28           | 28       |
| Row of a detailed one                                | line of `label` + line of `caption` + 2 × `tight`                                | 46           | **44**   |
| Between rows and columns                             | `near`                                                                           | 8            | 8        |
| At the sides of a box                                | `inside`                                                                         | 14           | **12**   |
| Below the last row                                   | `inside`                                                                         | 6            | **12**   |
| Room for a letter of a name in a row                 | 0.63 × size of `label`                                                           | 7.6          | **8.19** |
| Room for a letter of words                           | 0.545 × size of `caption`                                                        | Not said     | **6.54** |
| Beside the name of a compact file                    | 3 × `near` + `apart`; `apart` is for its number of cards                         | 46           | **40**   |
| The same with a ring                                 | 3 × `near` + `apart` + 12 + `tight`; 12 is the ring                              | 64           | **56**   |
| Room for a letter of the name of a box               | 0.63 × size of `body`                                                            | 9.1          | **9.45** |
| Beside the name of a box                             | 2 × `inside` + `apart` + 84; 84 is for the words at its end                      | 130          | **124**  |
| Title of a group in focus                            | 2 × `near` + line of `lead`                                                      | 44           | **40**   |
| Group beside it                                      | 2 × `near` + line of `label` + line of `caption`                                 | Not said     | **52**   |
| Section around a card, from its top to its first row | `inside` + line of `body` + `near`                                               | Not said     | **42**   |
| The same with a line of words below its title        | `inside` + line of `body` + line of `caption` + `near`                           | Not said     | **58**   |
| Card in focus                                        | 2 × `inside` + line of `lead` + line of `caption` + `tight`                      | Not said     | **68**   |
| The same, detailed                                   | 2 × `inside` + line of `lead` + 2 × line of `caption` + 2 × `tight`              | Not said     | **88**   |
| The same, with chips                                 | 2 × `inside` + line of `lead` + 3 × line of `caption` + 3 × `tight` + 2 × `hair` | Not said     | **112**  |
| "+ 34 more"                                          | 2 × `inside` + line of `body` + line of `caption`                                | Not said     | **62**   |

**Widths are counted too, and never measured,** so that the same change gives the same map on every computer. For words in the system font that needs a number of their own: 0.545 of the size for each letter. Where words turn out wider, because a system has another font, the box stays as it is, and the name beside them is cut with "…". The same goes for words that need more than the room that is counted for them: beside a file that is a number of two digits, and beside the name of a box twelve letters. "20 further on" takes the rest from the name of its box, so nothing changes its size when it is picked or lit. The widths that the agreed design doesn't say:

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
- **The row of stories** above the map, which DT-059 (#110) adds, isn't in the room that the limits are for. It takes `press` + `near` = 44 pixels of the height. The big change then fits at 66.1 %, and with detailed files at 64.2 %. With the sizes of the trial it was about 63 % and 54 %.
- **The other change of this repo** fits a little smaller than before, at 85 % in place of 87 %, and with detailed files a little larger, at 80 % in place of 77 %. Nothing in it lies on top of anything else.
- **The five changes of repo A** fit at most 2 points smaller than before, and with detailed files as large or larger. No line runs behind a box or on top of another, and a pick lights as many crossings as before.

### Words and ends of lines

While a box, a file or a card is picked, each line that is lit in full says how the code at its other end is linked with the pick: "4 use it", "it uses 1", or both. "It" is always the pick. With only one it is "1 uses it". A group beside the one in focus says the same below its name, and with nothing picked "it" is the group in focus.

- **The numbers count pieces of code,** each once, and only those with a link that was found. The legend says so, and the bar says "at least" where some may be missing. How thick the line is says how many links there are. So a thick line can say "1 uses it".
- **They look like this:** `body` in weight 600, "4 use it" in `in` and "it uses 1" in `out`, `near` apart. They have the ground of the map behind them, or that of the folder they are in, and stand in the way of their line, with `tight` at both sides and the corner `mark`.
- **Each stands on a straight piece of its own line,** as near to the middle of the line as it can, and clear of the boxes, of the files, cards and titles in a folder, of the other lines that are lit in full, and of their words. It keeps 9 pixels away from a bend and 13 from an end, so that the arrowhead can be seen. A softer or a faint line may run below it, when there is no better place.
- **When both don't fit side by side,** one stands above the other. On a piece of line that goes down, the words can move to a side as long as the line still runs through them. A level line that is too short for them has them right above it, 6 pixels away.
- **One that finds no place is left out.** That was so for 28 of 2,274, with every card and every whole box of the seven changes picked, compact and detailed, all of them in a group in focus. On the map with boxes every one had its place. What is left out can still be read: a press on the line lists its links, and its name says how many there are.
- **What is further on has no words on its line.** A box with nothing direct in it says "4 further on".
- **A lit file or card in a box shows the end of a line** at the middle of its edge, half of it inside: a dot `icon-arrow` across at the right when it uses the pick, and an arrowhead as long, and `hair` higher than that, at the left when the pick uses it. So it can be told which files of a box the line is about. Those in the same box as the pick have it too, where no line says it. It is at `further` when it is only linked further on.
- **Where there are words, ends of lines, and [the light](#the-light-on-a-pick):**

| What is shown                                  | Words                                                                             | Dot and arrowhead                                       | The light                                      |
| ---------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------- |
| Something picked on the map with boxes         | On each line that is lit in full                                                  | On each lit file                                        | Yes                                            |
| Something picked in a group in focus           | The same, but a group beside it says them below its name, and not on its line     | On each lit card                                        | Yes                                            |
| The group in focus itself is the pick          | Below the names of the groups beside it                                           | None                                                    | None, because nothing in the view has the glow |
| Something picked by folder, or with every card | On each line that is lit in full. [Not tried yet](#not-settled-yet)               | None: the line ends at the card itself, and has its own | Yes                                            |
| A card in focus                                | None: the title of a section says it                                              | None                                                    | Yes, along the lines to its sections           |
| A line that is picked                          | None: its links are listed in the code panel                                      | None                                                    | Along that line                                |
| A story, or a circle                           | None: a line is lit there because it belongs to them, and not because of the pick | None                                                    | None                                           |

- **None of it takes room from a name,** so no name is cut when it is lit, and nothing changes its size or its place.

### The glow of a pick

- **It is only drawn.** No size, place or line of the map counts with it, so nothing moves when something is picked.
- **The map draws it,** with DT-055 (#106), as a shape of its own. The shadow of a card won't do: it lies above the lines, as the card does. The glow lies on the ground that the pick stands on, which is the map, a box or a folder, and below every line, frame and word there.
- **It is two soft shapes,** one on the other. Each has the shape of the pick, is a little larger on every side, and is made soft with `filter: blur()`. The numbers are Jj's choice from pictures, and belong to nothing else, so they aren't in the list of spaces. In the styles they are `--glow-near-out`, `--glow-near-blur`, `--glow-far-out` and `--glow-far-blur`:

| Part     | Larger than the pick, on each side | `blur()` | Color and strength    |
| -------- | ---------------------------------- | -------- | --------------------- |
| The band | 3                                  | 1.5      | `path` at `glow-near` |
| The fade | 7                                  | 9        | `path` at `glow`      |

- **There is no gap** between the frame and the glow, and no edge where it ends.
- **Lines run over it.** In the drawings one that ends at the pick has at least 3.49 to 1 against it. One that is further on and passes right along the pick had as little as 2.45 to 1 there, on a short piece of the line, and only by folder and with every card. What both have where the glow is strongest is under ["Contrast"](#contrast).
- **What stands in the same box as the pick** keeps a `hair` of plain ground around itself, so its own frame stays as clear as before. A title or a line of words right above the pick has the ground of its box behind it. Files stand `near` apart, so between the pick and the next one there is glow to be seen.
- **It ends softly before or behind the frame of the box around it,** which is `inside` away from a file. Around the map there is a margin of `part`.
- **It grows and shrinks with the map,** as the frames do.

### The light on a pick

A soft light passes over what is picked and along its lines, in the direction of the use. It shows at a glance which way a link goes, and which of many frames is the pick. Jj chose it on 2026-12-26 from a page on which it moves. DT-055 (#106) builds it.

- **Two waves take turns.** The first goes out: across the pick from left to right, and along each line to what the pick uses. A line starts when the light on the pick has come as far to the right as the place where that line begins, and at once when that place lies further left than the pick. The second comes in, with a timer of its own: along each line from what uses the pick, all at once. A line that goes both ways is in both.
- **On the map with boxes** a line begins at the box around the pick, and not at the pick itself. The same rule holds there, as if the light went on across the box, but nothing of it is seen between the two.
- **Only what is linked directly** takes part. What is further on stays still.
- **What a line leads to catches the light:** its frame lights up for a moment around the place where the line ends, when the light arrives there or starts from there. When the light comes in, that is also so for the pick, at the end of each line. On the map with boxes and in a group in focus a line ends at a box, so the box catches the light, also the one around the pick, and the files or cards in it stay as they are. What is in the same box as the pick has no line, and no light.
- **When a line was picked,** the light runs along that line in the direction of the use, and its two ends catch it. When it goes both ways, the light runs one way in the first wave and the other way in the second.
- **When nothing uses the pick,** there is no second wave, and the next round follows the first wave. When the pick uses nothing, the first wave only crosses the pick.
- **A story and a circle have no light,** as the table under ["Words and ends of lines"](#words-and-ends-of-lines) says.
- **It keeps going** as long as something is picked.

| What                                | Number                                                                                                                                                                                                                                             |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Speed, everywhere                   | 190 pixels of the screen a second, at every zoom. All lengths below are pixels of the map, and grow with it as the frames do                                                                                                                       |
| The light of the second wave leaves | 0.2 s after the last light of the first one has arrived                                                                                                                                                                                            |
| The next round leaves               | 0.2 s after the last light has arrived. But a round takes at least 2.4 s, and a wave never leaves again sooner than 1.6 s after its own last light has arrived, so that all that caught it is as before                                            |
| The light on a line                 | Eight dashes laid over each other, 90, 78, 66, 54, 42, 30, 18 and 8 long, each at 0.2, as wide as the line. Their color is a quarter the color of the line and three quarters white                                                                |
| The light on the pick               | A soft band 190 wide, strongest in its middle. On the frame in `#cddaff` in light and `#ffffff` in dark colors. On the glow, in a shape 3 larger than the pick with a blur of 5, in `#4f7dff` at 0.75 in light and `#d3deff` at 0.5 in dark colors |
| The light at the end of a line      | White, 3 wide, on the frame, up to 95 pixels from the place where the line ends, at most at 0.95. It takes 1.5 s, starts 0.4 s before the light is there, and is strongest after a third of that time                                              |

- **These colors and numbers have no names in the lists above,** because nothing else may use them. DT-055 (#106) gives them one place in the page's code.
- **These times are the ones to be seen.** On the page on which Jj chose them each wave has half a second before its light leaves. So its button "most often" stands for 0.3 s before the last light arrives, and the light leaves 0.2 s after it.
- **On a dashed line** the light fills the gaps while it passes. The dashes beside it can still be seen.
- **It can be stopped** with the button "Moving light" beside the switches of the map. It is on at first, and the page remembers the choice as long as it is open, as it does with the other choices on the map. "What moves" says why the button is there.
- **There is no light** for a reader who asked their system for less motion, nor in high contrast colors. The button isn't there then either.
- **Nothing of the light stays when it is off,** neither after a press on the button nor for such a reader: its shapes are gone, and not only their movement. On a trial page a still piece of light stayed on the frame of the pick.
- **In light colors the light is brighter than the line,** so the line is hard to see right where it passes. The numbers are under ["Below 3 to 1, on purpose"](#below-3-to-1-on-purpose). It is a short piece of the line, for half a second. On the glow the end of a line is hard to see for about a second, but only its last 7 pixels.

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

## What the page had before

This is the page before DT-047 (#96), which this file calls "today". It was counted in `packages/web/src` at commit `07458cc`, and the files have folders of their own since. The styles were one file, `styles.css`, with 304 rules. Only the colors had a name there. Every other value was written out where it was used.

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

- **The dotted line on a small map.** At 20 % it can be told from a solid one, but only just on a normal screen. DT-054 (#105) looks at it on the real map.
- **The focus on a pick while the map is small.** The line that tells it is part of the map, so it gets thinner with it. The big change fits its room at 66 to 71 %, and there the line is weak on a normal screen. From 50 % down it can't be seen there. DT-055 (#106) tries it on the real map. One way is a line and a gap that never get thinner than one pixel of the screen, which then come closer to the words of a file.
- **Long lines, and many at one pick.** The light was drawn with five lines at a card, 122 to 241 pixels long. On the big change half of the picks light a line of 780 pixels or more, and the longest one has 2,208. Where that map fits its room, one light takes 2.9 and 8.3 s for them. With lines that long in both waves a round takes 6 and 17 s, and on the page on which Jj chose it, it took 3.7 s. DT-055 (#106) shows Jj the light on the real map, and tries it with the pick that has the most lines: there the map still has to move and zoom as smoothly as without it. If it is too slow, the speed is the one number to change.
- **Words on the lines by folder and with every card.** They were only tried on the map with boxes and in a group in focus. By folder there are 64 pixels between two columns, about as much as "4 use it" needs. DT-055 (#106) looks at both, and at whether a line that stands for one link needs the words there.

## How it was measured

- **The page** with the trial styles, opened in a real browser (Chromium) with three reviews of this repo's own changes: every word, frame, line and mark, in 158 pairs of color and ground with light and dark counted apart, in every section, with the panel open, a path, a circle, a story, a fact and a folder picked.
- **A second opinion** on the words from axe, the checker that the page's browser test uses: no broken rule in 24 views of the page and on the drawings of the components. It also allows every role and attribute that this file asks for.
- **The states,** one by one: each thing at rest, under the mouse, with the focus, held down, on and off. And every mix of states that a card, a file or a box can have at once: 3,120 of them.
- **The components and the new map** from their drawings: 274 and 130 pairs.
- **The glow of a pick,** read from the pixels of the drawings, of two scenes of the map by folder where lines run closest to a pick, and of a page on which a box, a file, a card and a line were picked one after the other, in 8,434 places. The lines that end at the pick have at least 3.49 to 1 against it, and the frame of the pick 4.01. The only words on it are in `ink`, with at least 11.51 to 1. The table under "Contrast" is worked out for the strongest place there is.
- **The focus of a card, a file and a box,** from pictures of the frame and the line inside it, on every ground that they can have, at a zoom of 100, 71, 50, 35 and 20 %, on a normal and on a sharp screen. Its distance to the words, from pictures too. And with the mouse and the keyboard on a page where a file, a box and a card were held down, picked and reached with Tab: the frame stays in its place, and nothing changes its size.
- **The light,** worked out from its colors, for the middle of it. It was looked at in the page on which Jj chose it, not in code of the real page. The lengths of the lines are those that each single card and each whole box of the seven changes lights on the map with boxes.
- **The words on the lines,** with every card and every whole box of the seven changes picked in turn, on the map with boxes and in a group in focus, compact and detailed.
- **High contrast colors,** the components with the dark and the light set that the browser gives, and the new map with a second dark one: words have at least 6.69 to 1, frames at least 6.12, and a dimmed line at least 3.36. Other sets weren't tried.
- **Room:** with the same reviews, a fourth one that lists changed tests, and one that is made up and has every kind of card. At 1440, 1280 and 480 pixels wide, and at the widths between where the page changes. Nothing overlaps or is cut off that isn't cut off today.
- **The new map** with the trial of its layout, on the seven changes that the agreed design was tried on. Its pictures and colors are from the big one, the map by folder.
- **Lines at 20 %,** on a normal and on a sharp screen: of a solid line's strength a dashed one keeps about two thirds, and it goes up and down by 40 to 64 %. A dotted one goes up and down by 19 to 26 % on a normal screen, and by 58 to 86 % on a sharp one.
- **The ratios in the tables** are worked out from the table of colors. A script read them back out of this file and worked them out again, with the sums of the map.

Not tried: Safari, Firefox and Windows, a screen reader, and a person with red-green blindness.

## Change Log

| Date       | Who                       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-25 | Jj Van Stone (jjvanstone) | Created with DT-046 (#95)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-26 | Jj Van Stone (jjvanstone) | Where the values are, since DT-047a (#120)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-26 | Jj Van Stone (jjvanstone) | Sizes in TypeScript, since DT-047b (#121)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-26 | Jj Van Stone (jjvanstone) | Approved by Jj, with these answers: the new look "as pictured"; lines that only separate, and what is dimmed, may stay below 3 to 1; the new sizes of the map; blue on a button only for the next step; 14 pixels for the words on buttons, so `control` is a size of its own; one switch for "Compact" and "Detailed"; a softer blue glow around what is picked, none on a line, and a light that passes over the pick and its direct links; "4 use it" and "it uses 1" on the lines in place of "in" and "out" on files and cards |
| 2026-12-26 | Jj Van Stone (jjvanstone) | The colors on the page, since DT-047c (#122): pictures, what it doesn't have yet, five pairs below 3 to 1, gray dots in high contrast                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-26 | Jj Van Stone (jjvanstone) | A round card has corners of 24 pixels, twice `box`, as today. The table of corners had it under `round`. Jj decided it for DT-047 (#96)                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-26 | Jj Van Stone (jjvanstone) | The sizes on the page, since DT-047d (#123): new pictures, and what refuses a value that isn't on the list                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-26 | Jj Van Stone (jjvanstone) | Jj looked at four things. The new map, drawn with the answers, "looks right". The frame around a thing got smaller when it was picked, because that of the focus lay outside. So a card, a file and a box now have one frame in one place while they are held down, have the focus or are picked, and the keyboard adds a thin line inside it, as Jj chose on a trial page. The softer line beside a pick stays an exception, and the button "Moving light" stays, "for now"                                                        |
| 2026-12-26 | Jj Van Stone (jjvanstone) | What DT-047 (#96) brought to the page and what Jj chose since are together in this file. The code still has the first values of the glow                                                                                                                                                                                                                                                                                                                                                                                            |
