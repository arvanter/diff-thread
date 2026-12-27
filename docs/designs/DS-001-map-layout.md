# Design: The map, laid out by what uses what

**Design:** [DS-001 (#42)](https://github.com/arvanter/diff-thread/issues/42)
**Epic:** [EP-002 (#44)](https://github.com/arvanter/diff-thread/issues/44)
**Tickets:** [DT-035 (#83)](https://github.com/arvanter/diff-thread/issues/83), the trial, and [DT-053 (#104)](https://github.com/arvanter/diff-thread/issues/104), the Feature that builds it
**Decision:** [0098 The map, laid out by what uses what](../decisions/0098-the-map-laid-out-by-what-uses-what.md)
**Status:** `Agreed, partly built` (the boxes of files are a choice beside the map by story and by folder, where a box or a file can be picked): picked by Jj from pictures on 2026-12-24, tried on seven real changes and changed on four points the same day, then agreed with the new wording for DS-001. Its sizes, strengths and colors, and the look and words of a pick, changed with the design system on 2026-12-26. Until all its stories are built, the rest of the page works as the older records say
**Mockups:** <https://claude.ai/artifact/52fZoZNZ9y9HewwADMpMBG> (private to Jj; the pictures that count are in this file)
**Author:** Jj Van Stone (jjvanstone)
**Created:** 2026-12-24
**Updated:** 2026-12-26

---

## Summary

The map shows which code uses which, in place of one tree for each story. On a big change it shows boxes of whole files, with lines only between the boxes. Picking something shows what comes in and what goes out, with what is further on softer, and without moving anything. A **Focus** button then opens a closer view of a group or a card. A small change shows all its cards at once, and a switch changes between the two views.

## Why

On a large change today's map is a long, thin column, and the lines of a much-used piece of code run on top of each other. The example in this file is this repo's own change for the map by folder (PR 89, `packages/web`): 293 cards in 43 files, with 671 direct links. With the 86 links through unchanged code without a card they are 757.

| Today, first look                                                                            | Today, every story open and `Folder` picked                                                          |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| ![Twelve closed stories without a line between them](DS-001-map-layout/today-first-look.png) | ![The whole map at 6 %, a thin strip with unreadable names](DS-001-map-layout/today-card-picked.png) |

- At first look there are 12 closed stories and no links. One story holds 245 of the 278 changed pieces.
- With every story open the whole map fits at 6 % in that picture, and at 4.6 % in the smaller room of the trial. No name can be read.
- Picking `Folder` lights 178 cards.

## The views

The pictures are drawings, 1390 pixels wide, in dark colors. Under each stands if it is a mockup from before the trial, or was drawn by the trial with the rules of this file. Names, links, line counts and warnings of the big change are real. The small change is made up.

### 1. A big change: boxes of files

![Nine boxes with the names of 43 files, and lines between the boxes](DS-001-map-layout/map-compact.png)

_Mockup: four columns at 74 %, and no rings for warnings yet. With the rules of this file it has three columns at 69 % with the sizes of the trial, and four at 71.4 % with those of the design system._

- A box is a group of files that mostly use each other. A file is never split over two boxes.
- A box is named after its most used piece of code, and says how many cards it holds. Each file says how many are its own.
- Lines run between the boxes. Only one that finds no free way runs behind a box, and a list names it (see "Lines" under "Rules"). Two boxes share one line, thicker when it stands for more links. It has an arrowhead at the end that is used, and at both ends when each uses the other.
- The stories stand above the map as buttons, so that a story can still be read in order.

### 2. Something is picked

![The Folder box is picked: incoming lines are blue, outgoing lines teal, lines both ways violet](DS-001-map-layout/map-detailed-group-picked.png)

_Trial. The bar counts one piece twice: 106 are further on, not 107._

- A pick only picks. The view, the places and the zoom stay as they are.
- **Incoming** (what uses it) is blue, **outgoing** (what it uses) is teal, **both ways** is violet. The files that take part are lit inside their boxes. Each line that is lit in full says how many pieces of code at its other end use the pick, and how many the pick uses: "4 use it", "it uses 1". Words that find no free place are left out. A lit file or card in a box shows the end of a line, a dot when it uses the pick and an arrowhead when the pick uses it. [Which view has which](design-system.md#words-and-ends-of-lines) stands in the design system. The pictures here are older: they have the numbers in the boxes, "7 in". [The design system](design-system.md#the-new-map) has newer ones.
- **What is picked** has the thickest frame and a soft glow, both blue, and a light passes over it and along its lines in the direction of the use. The light can be switched off ([the glow](design-system.md#the-glow-of-a-pick), [the light](design-system.md#the-light-on-a-pick)).
- There are three strengths. Direct links have the full color. What is **further on**, linked through other code, stays visible but softer: a thin frame and a thin line in the same colors. All other lines are very faint, and everything else is dimmed. A line or a file that is both direct and further on looks direct.
- The bar says how much is further on, and so does each box that has nothing direct. Following never turns around on the way: from a user to its users, and from what is used to what that uses.
- It works the same on every map, also on the one by folder, where a picked card has the Focus button too.
- **Focus** appears on what is picked. "Clear" lets go of it.

![FolderUse is picked on the compact map: 2 lines in full, and the lines to 141 pieces further on softer](DS-001-map-layout/map-card-picked.png)

_Trial._

### 3. A group in focus

![The Folder group with its title, its five files and the code in them, and the linked groups at the sides](DS-001-map-layout/group-in-focus.png)

_Trial._

- The frame has a title: the name of the group, what it is ("5 files that mostly use each other"), and its cards, lines and warnings. It stays when the view is dragged.
- The files are boxes now, with their code inside. Lines run between files.
- Groups that mostly use this one stand on the left, groups it mostly uses on the right. A title says that they are groups. Each says "3 use it" or "it uses 1" below its name.
- Picking a card works as on the map, and its Focus button opens the next view.
- "Back to the map" returns to the same place and zoom.

### 4. A card in focus

![Folder in the middle, with sections for the 25 pieces that use it, the 2 it uses and the 1 that goes both ways](DS-001-map-layout/card-in-focus.png)

_Mockup, in the older colors: outgoing is teal now, and both ways violet._

- What uses the card stands in one section on the left, what it uses in one on the right, and what goes both ways in one below. A piece of code is in one section only.
- One line links each section to the card, not one line for each piece.
- "+ 34 more, 2 steps away" stands for what is further on. It is linked to its section and can be opened.
- Each piece says which file it is in.

Beside the code panel there is less room, so the boxes for what is further on stand above the section:

![The same view, narrower, with the code panel next to it](DS-001-map-layout/card-beside-code.png)

_Mockup, in the older colors too._

### 5. A small change: every card

![21 cards in five columns from left to right, with Order picked](DS-001-map-layout/small-change-card-picked.png)

_Trial, with the change that is made up._

- There are no groups. Each piece of code has one card, to the right of all that uses it, with its file on the card.
- Picking, the colors, the three strengths and Focus work as on a big change. There are no groups, so Focus opens the card.

### The switch between the two views

One switch has three choices: **Boxes of files** (view 1), **Every card** (view 5) and **By folder**.

- A change opens with the view that fits its size, and the reviewer can switch at any time. What is picked stays picked, and the choice stays while the page is open.
- When every card fits below 60 %, the view opens at 60 % around what is picked, or at the first card of the first story. "Whole map" shows all of it.
- By folder, every folder starts closed above 20 changed pieces, as today.

![The big change with every card, at 60 % around FolderUse](DS-001-map-layout/big-change-every-card.png)

_Trial._

| Change                       | Every card fits at, compact / detailed | Boxes of files fit at, compact |
| ---------------------------- | -------------------------------------- | ------------------------------ |
| This repo, the map by folder | 9 % / 7 %                              | 69 %                           |
| This repo, an older change   | 27 % / 23 %                            | 87 %                           |
| Repo A, large (three)        | 27 to 35 % / 16 to 22 %                | 73 to 87 %                     |
| Repo A, medium               | 44 % / 27 %                            | 100 %                          |
| Repo A, small                | 85 % / 71 %                            | 100 %                          |

Working out every card takes about 30 milliseconds on the largest change.

### Removed and unchanged code

![A file with ten removed pieces in red and two unchanged ones with a dashed frame](DS-001-map-layout/removed-and-unchanged.png)

_Trial._

- **Removed code** has a red tint and a line through its name. A file looks that way when all its cards were removed.
- **Unchanged code** has quieter words and a dashed frame, so that it isn't taken for code that is dimmed because of a pick.
- A link through unchanged code without a card is one of the old code only when every way through that code is, in whatever order the ways are found.
- A line that stands only for links of the old code is red and dashed. While something is picked it has the color and the strength of the pick.

### Compact and detailed

The switch stays one choice for all cards, and zooming never changes it.

| Where                                                   | Compact               | Detailed                                                                                                                             |
| ------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| File on the map                                         | Name, number of cards | Also lines added and removed, and how many cards have a warning                                                                      |
| Card in a group, or in a section around a card in focus | Name                  | Also kind and change, lines, by how many it is used, and short words: "callers not updated", "circular", "2 gaps", "no changed test" |
| Card in focus, and cards in the view with every card    | Name, file            | All that a detailed card says today                                                                                                  |

![The group of 68 cards in focus, with detailed cards at 60 % around the picked one](DS-001-map-layout/group-in-focus-detailed.png)

_Trial._

A small card has short words only, because the full story is one press away: what couldn't be followed, the whole circle, and what "no changed test" doesn't mean are in the code panel and on the detailed card in focus. A compact card has only the ring of a warning.

The places are always worked out with the compact sizes, on the map and in a group in focus, whatever the switch says. With detailed cards each box with a line stays in its column, above and below the same boxes. Only the sizes change, and with them in how many columns the files or cards inside a box stand. A box without a line may change sides, below the others or beside them, where the whole map then fits larger.

## Rules

**Groups**

- Start with each file as a group. Join the two groups that gain most by it: many links between them, compared with how many each has in all. Stop when no join gains anything. Of equal gains, take the pair that comes first in reading order.
- The gain of joining two groups is 2 × all links × the links between the two, less the links at the one × the links at the other. A link inside a file counts twice at its file. One link is one piece of code that uses another, however often it does, and two pieces that use each other have two. Links that only the old code had count too. Links through unchanged code without a card don't count here.
- Groups stand in the order of their size in cards, then in reading order, and so do the files of a group. Files without a link to another file, also none through unchanged code without a card, share one box, "Files on their own", which comes last.
- The name is that of the piece with the most users, in the group or outside it, and of equal ones the first in reading order. When no piece has two users, it is that of the first piece that nothing uses, and when there is none, that of the first piece.
- The reading order is the one in which the cards come in the stories, unchanged code too: story by story, step by step. A file or a group stands where its first card does.

**Places**

- Boxes stand in columns, close to what they are linked with. A line between two boxes costs more the longer it is and the more lines it crosses. A box may have its files in one, two or three columns, whichever makes the whole cheaper. "Files on their own" can be hundreds, so that box may have more.
- Boxes without a line stand in rows below the others, or beside them, where the whole map then fits larger. The room between two of them is half the smaller of the two rooms between boxes, and to the others it is the room between boxes.
- When the lines that go one way, each with its weight, run more to the left than to the right, the columns are turned around, so that users stand on the left as in the focus views.
- The same change gives the same picture every time: no random start, no clock, nothing measured in the browser. One exception: a character in a name that an older browser doesn't know is written out there, so a box can be wider and boxes can stand elsewhere than in a newer browser. Of places or ways that cost the same, the one found first stays, and all are tried in a fixed order that starts from the order of the groups.
- Places are worked out by adding, subtracting, multiplying, dividing, rounding and taking the smallest or the largest. There is no logarithm, power, root or sine, which browsers may round differently. Lint holds the page's files for places and lines to this, and to the rules that core has: no clock, no random number, no sort without an order.

**Lines**

- A line meets a box in the middle half of an edge, as near to its center as the other lines allow. Lines at one edge stand next to each other around the center.
- Behind an arrowhead a line runs straight for a fixed length before it may bend. Head and line always point the same way. Corners are round, with one fixed radius, and with every card no curve is tighter than a fixed smallest radius.
- No line is left out. One that finds no free way, also with more room between the boxes, is drawn straight, behind the boxes that stand in its way. While there is such a line, a button in the bar says how many, as "1 line behind boxes". It opens a list in the panel beside the map, which says why and names the two boxes of each line and its number of links. Pressing one there does what pressing the line does. The same goes for the files of a group in focus. No change that was tried had such a line, so Jj sees the list before its story is done.
- Between boxes two lines never run on top of each other, with one exception: where the edge of a box that faces the other box has no place left, two lines without a free way may share their first 36 pixels. After that they part. Lines may cross. On a small change the lines that end at one card come together shortly before it and share an arrowhead.

**Every card**

- First each card gets the column right after the last card that uses it, and a card that nothing uses gets the first column. Then a card that uses others moves to the right, until it stands one column before the first of those. So a card always stands to the right of all that uses it.
- A link that closes a circle runs back to the left. It is the link that leads back to a card on the way, when the links are followed in reading order.
- A line that passes a column gets a lane of its own there. Lines to the same card share one.
- Cards without a link stand in rows below the others.

**Without color**

- Incoming, outgoing and both ways can be told apart by the arrowheads, around a card in focus by the side and the title of their section, by the words on the lines, "4 use it" and "it uses 1", and by the end of a line on each lit file or card that stands in a box: a dot, an arrowhead, or both. A link inside one file has no line, so there the dot or the arrowhead is all that tells. None of it takes room from a name, and no size or place changes.
- What is further on has thinner lines and frames, without words on the line, and its dot and arrowhead are softer. Its box says how much it is: "4 further on".
- The step that a reader of a story is at shows its number, on its file too. A circle has a double frame and long dashes, as in [0094 Following a path](../decisions/0094-following-a-path.md). Removed code has a line through its name, unchanged code a dashed frame.
- At 20 % zoom a solid, a dashed and a dotted line can still be told apart. For that, dotted lines have a dash of their own below 60 %.
- All words on cards have a contrast of at least 4.5 to 1 at each strength, checked in light, dark and high contrast colors.
- Lines, frames and marks of what is lit, directly or further on, need a contrast of at least 3 to 1. The trial didn't measure that. DT-046 (#95) did, and picked the strengths by it: [what it found](design-system.md#contrast), and the few things that [stay below it on purpose](design-system.md#below-3-to-1-on-purpose).

### The numbers

The build starts from these. They don't promise the same picture, and what a build must reach stands below them. The rows with ¹ have the numbers of the design system, DT-046 (#95), since 2026-12-26: its [sizes](design-system.md#sizes-on-the-new-map), [widths of lines](design-system.md#line-widths), [strengths](design-system.md#strength) and [colors](design-system.md#colors), where all of them stand. Those of the trial are beside them. The pictures in this file, and what was measured in the trial, rest on the older ones.

| What                                             | Number                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Room that the places are worked out for ¹        | Always 1390 × 631 pixels, with a margin of 24. For a group in focus 496 less in width, for the linked groups at its sides, and 40 less in height, for its title. In the trial 44                                                                                                                                   |
| Readable zoom (`READABLE_ZOOM`)                  | 60 %                                                                                                                                                                                                                                                                                                               |
| Grid                                             | 12 pixels for every place. The size of a box is rounded up to a multiple of 24, so that its middle is on the grid too                                                                                                                                                                                              |
| Room between boxes                               | On the map 132 across and 96 down, in a group 84 and 72. When a line finds no way, 72 and 48 more, up to four times. Of these maps the one with the fewest lines without a way stays, of equal ones the one with the least room, and a line that has none there is drawn straight                                  |
| Columns                                          | 2 to 6 of boxes, and for two boxes also 1, filled in order from left to right so that all are about as tall and none is empty. Up to 3 of files in a box, and any number in "Files on their own", up to 4 of cards in a file of a group, up to 4 in a section around a card                                        |
| Boxes without a line                             | 48 between them, 96 below the others or 132 beside. All try the same number of columns of files, and one with fewer takes its most. Rows as wide as the others or the widest box, or as one to eight of that. The map that fits largest stays, of equal ones the first: fewer columns, that order of widths, below |
| Weight of a line                                 | 1 for one link, and 1 more each time the number of links doubles, in even steps between                                                                                                                                                                                                                            |
| Width of a line ¹                                | 1.5 pixels for one link, 2 for 2 to 7, 3 for 8 to 31, and 4 from 32 on. In the trial 1.5, and 0.62 more for each weight above 1                                                                                                                                                                                    |
| Starting orders                                  | 20: five orders, each from its start, a quarter, a half and three quarters of the way. The five: that of the groups; from the most linked box on (by the weight of its lines), each time the one most linked with those before it; the same from the least linked; the most linked in the middle; every second box |
| Making them better                               | Of all orders in all numbers of columns the 24 cheapest, by swapping two boxes or moving one while that is cheaper, for at most 1,500,000 boxes and lines looked at after the 24 are chosen. The best 3 get their lines drawn. In the trial 5: the same two maps of this repo, but slower                          |
| Cost of an arrangement                           | The average over its lines of weight × length / 90, with the length measured across and down between the middles, and 60 more for one that is more than 40 off both ways and so has to bend; and 60 divided by the zoom at which the boxes fit, at most 100 %                                                      |
| Added to choose the best 3                       | 1 for each two straight lines that would cross, and 1 for each box that a straight line would pass                                                                                                                                                                                                                 |
| Added to choose the best one                     | 2 for each crossing, 1 for each 1,200 pixels of line, and 100 for a line without a way. The one with the lowest cost and guess together is drawn first, of equal ones the one found first. Of equal ones after that the first drawn stays                                                                          |
| Cost of the way of a line, per step of 12 pixels | 20 for a step, 7 more right beside another line, 100 for a bend, 600 for a crossing. The place where a way begins, 36 pixels from its box, is free of the 7 and the 600. Per step away from the middle of an edge 40 at a side and 24 at the top or bottom, and 100 right beside another line there                |
| Order in which lines are drawn                   | Those between the nearest boxes first, then all once more, then twice only those that cross another or have no way yet                                                                                                                                                                                             |
| Straight run of a line at a box                  | 36 pixels                                                                                                                                                                                                                                                                                                          |
| Where a line may meet an edge                    | The middle half of it, and never less than 18 pixels to each side of its middle. A line without a way meets it halfway between two steps of the grid, where no other one does while there is such a place                                                                                                          |
| Free room for lines around all boxes             | 72 pixels                                                                                                                                                                                                                                                                                                          |
| Sizes in a box ¹                                 | 46 for the title, or 62 for that of the files on their own, 28 for a compact and 44 for a detailed row, 8 between rows and columns, 12 at the sides and below. A name is cut after 34 letters. In the trial a detailed row had 46, the sides 14, and 6 were below                                                  |
| Widths in a box ¹                                | A compact file: 8.19 for each letter of its name, and 40, or 56 with a ring. All files of a box are as wide as the widest. A box is at least as wide as its own name, at 9.45 for each letter, and 124. In the trial 7.6, 46, 64, 9.1 and 130                                                                      |
| Most work for one line                           | A way that costs 65,536 or more is given up. After 1,048,576 places a search takes no new ones, and gives the best way it has                                                                                                                                                                                      |
| Most work for all lines                          | For the compact and the detailed map each: once they have looked at 2,000,000 places, no new round begins and no other map is drawn. The first map, and the first one with more room, get their first round all the same                                                                                           |
| Every card                                       | 124 between columns and 32 between cards, lanes of 16 with 4 between them. A line runs straight for 26 at its arrowhead and 14 at its start. 24 passes for the order in the columns and 40 for the heights, the last 9 of them looking at both sides                                                               |
| Strengths ¹                                      | Further on 0.7. All other lines 0.2 in dark and 0.25 in light colors. In the trial further on had 0.5, which is too faint for 3 to 1                                                                                                                                                                               |
| Colors, dark and light ¹                         | Incoming `in`, outgoing `out`, both ways `both`, a circle `circle`, behind removed code `del-bg`, each with [its value](design-system.md#colors). In the trial three were others: outgoing in light colors `#00727a`, both ways in dark ones `#b072ff`, and behind removed code in dark ones `#38292a`             |

**The nine groups of the big change,** each with its files and their cards. A build that follows these rules gives the same ones.

| Group            | Cards | Files                                                                                                                                                              |
| ---------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Folder`         | 68    | `folders.ts` 22, `folder-text.ts` 20, `folder-layout.ts` 12, `folder-box.tsx` 9, `box-text.ts` 5                                                                   |
| `AnyLayout`      | 41    | `view.ts` 14, `folders-on-map.tsx` 7, `both-maps.tsx` 4, `use-map-moves.ts` 4, `path-lines.tsx` 4, `page-memory.ts` 3, `story-lines.tsx` 3, `stories-on-map.tsx` 2 |
| `PathLineKind`   | 38    | `path-on-map.ts` 16, `path-ways.ts` 12, `path-on-folders.ts` 10                                                                                                    |
| `MapState`       | 37    | `map-state.ts` 25, `map-toolbar.tsx` 5, `folder-tools.tsx` 5, `review.ts` 2                                                                                        |
| `MapLayout`      | 28    | `layout.ts` 28                                                                                                                                                     |
| `MapByFolder`    | 27    | `story-map.tsx` 7, `drawn-map.ts` 6, `map-view.tsx` 4, `fit-text.ts` 3, `card.tsx` 3, `panel-actions.ts` 2, `card-text.ts` 1, `zoom-tools.tsx` 1                   |
| `PickedKind`     | 25    | `path-words.ts` 9, `paths.ts` 5, `map-status.tsx` 4, `followed-code.ts` 2, `shown-path.ts` 2, `panel-state.ts` 1, `code-words.ts` 1, `code-text.tsx` 1             |
| `countWithFact`  | 15    | `story-box.tsx` 6, `box-size.tsx` 3, `map-facts.ts` 2, `box-title.tsx` 2, `name-lines.tsx` 2                                                                       |
| `MapLegendProps` | 14    | `map-legend.tsx` 14                                                                                                                                                |

**What a build must reach** on that change, with the sizes above:

- The nine groups as listed, and 29 lines between them. This is exact.
- The whole map fits at 69 % or more, and with detailed cards at 59 % or more.
- With nothing picked, at most 13 pairs of lines cross, and at most 14 with detailed cards. Two lines that share a box don't count.
- No line runs on top of another, but for the first 36 pixels where an edge is full, and none behind a box unless it finds no free way.

The boxes may stand elsewhere than in the pictures. In the trial they stood in three columns: `MapLegendProps`, `Folder` and `MapByFolder`; `PathLineKind`, `MapLayout` and `countWithFact`; `PickedKind`, `AnyLayout` and `MapState`. With the sizes of the design system they stand in [four](design-system.md#sizes-on-the-new-map). Jj chose limits over the exact picture on 2026-12-25, because building it step by step can bring up issues or adjustments that change the outcome a little. A test keeps the places and lines of the first build, so that no later change moves them unnoticed.

## What was tried

Five rounds of pictures on 2026-12-24, all on the big change above and on the made-up small one.

| Layout                                                                 | Result                                                                                                                                   |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Today's stories side by side, a huge one folded like newspaper columns | Turned down: keeps the reading order, but on the big change lines cross more, not less                                                   |
| Stories that others use in the middle                                  | Turned down: one huge story still fills the map                                                                                          |
| Each piece of code once, the most used in the center                   | Lines by far the shortest, but they run in every direction, and cards were too small to read. Kept from it: groups around much-used code |
| Each piece of code once, in columns from user to used                  | Kept for small changes. On a big one the lines get long                                                                                  |
| Only the surroundings of the picked card                               | Kept, as the focus on a card                                                                                                             |
| Groups of single pieces of code                                        | Replaced by groups of whole files: 44 lines and 41 crossings became 27 and 13 (14 since arrows meet the middle of an edge)               |
| The view changes by itself when something is picked                    | Turned down for a Focus button                                                                                                           |
| Only direct links lit, all other lines equally faint                   | Turned down after the trial: the path further on stays visible, softer                                                                   |
| Other lines hidden while something is picked                           | Turned down for very faint lines                                                                                                         |
| Two lines between boxes that use each other                            | Turned down for one line with two arrowheads                                                                                             |

## In numbers

The big change in the mockups, in a window of 1390 × 760. The numbers of the trial are in the next part:

|                                  | Today                       | This design                            |
| -------------------------------- | --------------------------- | -------------------------------------- |
| Whole map fits at, compact       | 6 %, every story open       | 74 %, as boxes of files                |
| Whole map fits at, detailed      | Not measured                | 66 %                                   |
| Lines with nothing picked        | None between closed stories | 27, for 671 direct links; 14 crossings |
| Links that stay inside a box     | —                           | 76 %                                   |
| `Folder` picked                  | 178 cards lit               | Its 26 users and the 3 pieces it uses  |
| Biggest group in focus, 68 cards | —                           | 77 % compact, 48 % detailed            |
| `Folder` in focus, detailed      | —                           | 83 %                                   |

## Tried on more changes

On 2026-12-24 a trial outside the page drew and measured this layout next to today's map, in a fixed room of 1390 × 631 pixels. Today's map has every story open. "Crossings" are those of lit lines when each card, or on the new map each file, is picked in turn: the middle and the worst one. Today's are given with direct links only, so that they show what the layout does and not what lighting less does.

| Change                                | Cards / stories | Boxes / lines | Fits at, today | Fits at, compact / detailed | Crossings, today | Crossings, new |
| ------------------------------------- | --------------- | ------------- | -------------- | --------------------------- | ---------------- | -------------- |
| This repo, the map by folder          | 293 / 12        | 9 / 29        | 4.6 %          | 69 % / 59 %                 | 9 / 494          | 3 / 10         |
| This repo, an older change            | 135 / 30        | 7 / 9         | 6.3 %          | 87 % / 77 %                 | 2 / 28           | 0 / 1          |
| Repo A, large                         | 78 / 30         | 6 / 8         | 6.8 %          | 73 % / 62 %                 | 1 / 42           | 0 / 0          |
| Repo A, large, spread over folders    | 62 / 28         | 8 / 10        | 8.4 %          | 87 % / 75 %                 | 0 / 28           | 0 / 1          |
| Repo A, large, a third one            | 68 / 25         | 6 / 4         | 11 %           | 80 % / 71 %                 | 0 / 42           | 0 / 0          |
| Repo A, medium                        | 37 / 10         | 6 / 4         | 24 %           | 100 % / 97 %                | 0 / 7            | 0 / 0          |
| Repo A, small (every card, no groups) | 10 / 5          | 10 / 12       | 65 %           | 85 % / 71 %                 | 0 / 1            | 1 / 2          |

Line length, lines behind cards and time were measured the same way for both maps:

| Change                                | Length, today   | Length, new   | Behind cards, today | Behind cards, new | Time, today | Time, new |
| ------------------------------------- | --------------- | ------------- | ------------------- | ----------------- | ----------- | --------- |
| This repo, the map by folder          | 6,988 / 243,619 | 1,620 / 5,808 | 16 / 781            | 0 / 0             | 0.8         | 75        |
| This repo, an older change            | 3,683 / 35,998  | 276 / 984     | 6 / 180             | 0 / 0             | 0.4         | 9         |
| Repo A, large                         | 3,484 / 58,479  | 132 / 2,904   | 7 / 251             | 0 / 0             | 0.3         | 9         |
| Repo A, large, spread over folders    | 378 / 32,308    | 96 / 1,608    | 0 / 201             | 0 / 0             | 0.2         | 9         |
| Repo A, large, a third one            | 743 / 26,302    | 0 / 792       | 0 / 92              | 0 / 0             | 0.2         | 3         |
| Repo A, medium                        | 250 / 6,910     | 96 / 324      | 0 / 23              | 0 / 0             | 0.1         | 2         |
| Repo A, small (every card, no groups) | 1,336 / 3,216   | 1,219 / 2,764 | 2 / 9               | 0 / 0             | under 0.1   | 0.5       |

- **Length** is that of the lit lines in pixels at 100 %, for the same picks as the crossings: the middle and the worst one, with direct links only. It is 0 where the files that were picked mostly have links inside their own box.
- **Behind cards** counts how often a lit line runs behind a card or a box that isn't at one of its ends.
- **Time** is the middle one of 20 runs in milliseconds, for places and lines, and on the new map for the groups too. Drawing isn't in it. Today's map is much quicker to work out, as it only follows the reading order. The new one stays under the limit of 100 milliseconds.

And in short:

- No group holds more than half of the cards, no line runs behind a box, and none on top of another between boxes. The numbers count links through unchanged code too, so they differ a little from "In numbers".
- Places and lines take about 80 milliseconds on the largest change, and under 10 on the others. Two separate runs, the second with its cards and its links in reverse, gave the same places byte for byte.
- The page's own code, with the sizes of the design system, fits the map by folder at 71.4 % compact and 68.6 % detailed. 13 and 14 pairs of its 29 lines cross. Groups, places and lines take 93 milliseconds the first time in a new program, and "Detailed" 23 more.
- 60 boxes still get their places. Files without a link to another file share one box, "Files on their own", which stands last.

**Where it is weak**

- **Links inside one file aren't drawn** until a card is picked: 48 % of the links of the map-by-folder change, and 76 % of the older one, where five of the seven boxes hold one file. Such a box in focus is a list of up to 46 cards.
- **Detailed cards on the largest change:** the map fits at 59 %, just under the readable 60 %, and six of its nine groups at 48 to 58 %. The title of a group takes 44 pixels of its height. With the sizes of the design system the map fits at 68.6 %, five of the groups at 50 to 59 %, and the title takes 40. The answer is under "A big group with detailed cards".
- **Every card on the largest change** only fits at 9 %, with a line for each of its 757 links, so following a link there takes dragging.
- **The row of story buttons** takes about 50 pixels that the fixed room doesn't count. With it the largest map fits at about 63 % and 54 %. With the sizes of the design system the row takes 44, and the map fits at 66.1 % and 64.2 %. Of many stories only seven to nine buttons fit.
- **Names of groups** can say little, such as `UNGUARDED` or "top-level code of" a file.
- **A map of very many linked boxes** isn't made as good as a smaller one: from about 30 boxes on the limit for swapping and moving ends before three maps are found, and at 60 there is only one to draw. From about 150 on its lines cross as often as if nothing had been swapped. Choosing the 24 orders has no limit of its own, so 300 boxes take about 10 seconds. No real change that was tried has more than 9 boxes.
- **A group of many small files** gets busy in focus: the worst has 14 files, 22 lines and 4 crossings, or 8 with detailed cards.
- **On a small change** all lines together are longer than today, because each piece of code has one card: 5,454 pixels against 2,101 on the one that was tried. Those that a pick lights are about as long as today.

## How it works in detail

Proposed after the trial and agreed by Jj on 2026-12-24, together with the wording for DS-001. All of it was drawn on a local page, except where it says "written down only": those parts are first seen when they are built.

**What counts as small**

- A change is small when its whole map with every card, compact, fits in the fixed room of 1390 × 631 at 60 % (`READABLE_ZOOM`) or more, in width and in height. This only decides which view it opens with. Neither the size of the cards nor that of the window changes it.

**What the map shows**

- **Warnings:** a compact file, box and card each keep a ring when there is a warning in them. A detailed file says how many of its cards have one, and a detailed card says which.
- **Reading a story:** its files are lit with "20 of 22", its links have one color, and the file of the step the reader is at looks picked and shows the number of the step. In focus each card has its step number. "Previous" and "Next" go through the steps without changing the view. The bar always names the step and has the Focus button that goes to it. Picking something else lights that instead, and the next step lights the story again.
- **"Show only":** what has the fact gets a thick frame, a file says how many of its cards have it, and the rest is dimmed.
- **A circular dependency** keeps its pink and lights like a pick, with the circle written out in the bar, in the code panel, and on a detailed card with room for it.
- **Reviewed:** a tick on a card. On a file a tick when all its cards are reviewed, else a tick with their number.
- **A line** is dotted when all its links run through unchanged code without a card. Those links count like the others. In a section of a card in focus, dots before the name of a file mark such a link.
- **A big group with detailed cards:** the switch stays the reviewer's choice. A group that would fit below 60 % opens at 60 % around what was picked, and "Whole map" shows all of it. The map of the whole change always opens whole.
- **Counts that may be incomplete:** the bar and the title of a section say "at least 38 use it" where loading stopped, where a use couldn't be followed, and where unchanged code without a card is linked directly. Below a section stands why: how many weren't loaded, which uses couldn't be followed, and "and 3 unchanged without a card". A section with only such a line is there too. "+ 33 or more" says it of what is further on. The numbers on the lines count the pieces of code with a link that was found, and the legend says so. Boxes and files show how many cards they have.
- **No link found** is not the same as no link. A group beside the one in focus says "no link found" when none leads to what is picked, and the box "Files on their own" says "no link found to others on the map". The legend names the links that the map can't show: those that the change removed, unless the code at one end was removed too; uses in unchanged code around the change; and uses that couldn't be followed.
- **Two files with the same name** in one group keep as much of their folder as tells them apart.

**Colors**

- Outgoing is teal in place of orange, and both ways is violet in place of pink. Light colors and high contrast were drawn too. In high contrast the three have one color: arrowheads, the words on the lines, the dots and arrowheads on files and cards, and the side and title of a section tell them apart. The final colors are those of [the design system](design-system.md#colors), DT-046 (#95).

**What a press opens** (only the list behind a line was drawn)

- **A card** opens its code beside the map, as today.
- **A file** lists its pieces of code in reading order and opens the first.
- **A box** opens no code. Focus is the way in.
- **A line** lists the links behind it, each as "`toggleFolder` uses `Folder`", and pressing one opens the exact lines. A line that stands for one link opens it straight away. By folder it is the same, and pressing a line between two folders also lights its links, as today. The link that is pressed stays lit, with the code at both its ends.
- **Pointing at a line,** or reaching it by keyboard, makes that line and both its ends stand out.
- **"+ 34 more"** becomes a section with the pieces one step further, and what is left behind them is a new "+ more". Written down only.

**Going to a card from elsewhere**

- From the overview, a gap, "Previous" or "Next", the card's file lights up on the map, and the bar names the card and has the Focus button. The kind of view and the zoom stay. The map slides only when the file is out of sight, as today.
- In a group in focus, a card of another group is named in the bar, and Focus goes to its group. Written down only.
- Going to a story stays in the view that is shown, by folder too.

**What stays in place** (written down only)

- Picking something on the map, letting go and "Show only" move nothing. Reading a story and going to a card from elsewhere move the map only when the file of that card is out of sight: it then slides, at the same zoom, until the file is in sight.
- Focus opens a view of its own. Going back returns to the place, the zoom and the pick of the view before it.
- Switching between compact and detailed keeps the boxes with a line in their columns, and what is picked stays where it is in the window.
- The page remembers the place, the zoom and the pick of the map and of each view in focus while it is open, as it does today for the map.

**Order in the views in focus**

- The groups beside one in focus stand in the order of how many links they have with it, the most first, and then in the order of the groups. One that uses it as often as it is used by it stands on the right.
- The pieces in a section stand in the order of the paths of their files, compared by code point, and then in reading order.
- A piece further on that two sections lead to counts behind the one it is nearest to. When both are as near, it counts behind the section that goes one way, and not behind "Both ways". One that is further on in both directions counts on both sides, so those numbers together can be more than the number in the bar.

**Beside the code panel**

- A card in focus has one arrangement for an open panel and one for a closed one, whatever the width of the panel. The map and a group keep their places when the panel opens.

**Moving a box by hand**

- While a box is dragged only its own lines follow. When it is let go, all lines are drawn again, so that none runs behind a box. That takes 25 milliseconds at most on the largest change. Lines of other boxes can change with it: 11 of 29 there on average, and 1 of 8 or 9 on two others. How to move and to undo it is up to DT-043 (#92).

**Keyboard and screen reader** (written down only)

- Tab goes through the stories, the bar and the boxes in the order of their groups, each box followed by its files or cards. With every card, Tab goes through the cards in reading order. The arrow keys go to the nearest box, file or card in that direction.
- Enter picks. Enter on what is picked focuses it. Escape goes back one step: it lets go of the pick, and with nothing picked it leaves the focus.
- A line can be reached from either of its boxes. It is heard as "Folder and MapState, 15 links: MapState uses Folder 11 times, Folder uses MapState 4 times".
- What is lit says so: "incoming", "outgoing", "both ways", or "step 7 of the story".

## Decided by Jj after the trial

On 2026-12-24, with the pictures of all changes on a local page:

- **The map by story goes**, once this map can do all that it does. Reading a story in order stays.
- **A pick on the map by folder** lights its direct links in full, and the path further on softer. So does a pick on the new map.
- **A group in focus** gets a title, **a switch** changes between boxes of files and every card, and **removed and unchanged code** look different from the rest.

## What it changes in DS-001

| Agreed there                                                                               | With this design                                                                                                               |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| R2 and D8: on a big change stories start closed, and the reviewer opens the ones they want | A big change opens as boxes of files, with a switch to every card. The stories are buttons above the map                       |
| R6 and D4: selecting a card highlights its full path straight away                         | Selecting a card lights its direct links in full, and the rest of the path softer. Focus opens what is further on step by step |
| R16: the map can be grouped by folder instead of by story                                  | By folder instead of by what uses what                                                                                         |
| R8 and R9: a card names what couldn't be followed, and writes a circle out                 | A small card has short words, "2 gaps" and "circular", and the full story is one press away                                    |

These lines of DS-001 changed on 2026-12-24, after Jj had read their new wording, and R8 and R9 on 2026-12-25, together with decision record [0098 The map, laid out by what uses what](../decisions/0098-the-map-laid-out-by-what-uses-what.md).

## Change Log

| Date       | Who                       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-24 | Jj Van Stone (jjvanstone) | Created from five rounds of mockups with Jj                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-24 | Jj Van Stone (jjvanstone) | Tried on seven real changes: results, weak spots, and proposed answers in place of "Not settled yet"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-24 | Jj Van Stone (jjvanstone) | Jj's answers after the trial: the map by story goes; the path further on stays visible, softer; a title on a group in focus; a switch between the two views; a look for removed and unchanged code. Drawn on all changes, with new pictures                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-24 | Jj Van Stone (jjvanstone) | Agreed by Jj, with the new wording for DS-001. The rules with every number they rest on, the nine groups of the big change, and decision record 0098 added                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-24 | Jj Van Stone (jjvanstone) | The Feature that builds it: DT-053 (#104), with six stories                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-25 | Jj Van Stone (jjvanstone) | From the review of DT-035 (#83). Jj's answers: limits in place of the exact picture, a list of lines without a free way, words on what is lit, short words on small cards, and the same press on a line by folder. Rules that were missing or wrong put right, and line length, lines behind cards and time added                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-25 | Jj Van Stone (jjvanstone) | Marked the numbers for which the design system, DT-046 (#95), proposes others                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-26 | Jj Van Stone (jjvanstone) | From the design system, DT-046 (#95): the rows with ¹ have its numbers, and what a pick looks like and says has changed. Jj's words as the sign-off. On the sizes, strengths, widths of lines and colors: "A, the new ones". On the look of a pick: "can we make the background blue 3-4px off the boarders and straight into the gradient", "No glow on the lines", "On the glow, no gap and make the glow a bit smaller and less intense", "If anything only shimmer on the lines in the direction of the usage", and at the end "Ok these look good, catch the light, the fastest before, keeps going, most often". On the words: "Don't think we should use "In" and "out", I think we should stick with the "uses" terms and I think it should show this text on the lines instead of the cards to free up space on the cards", and "Ok these look good, A. (4 use it, it uses 1)". One thing Jj hasn't answered yet: a softer line that runs right along a pick has less than 3 to 1 for a short piece, which "Without color" asks for |
