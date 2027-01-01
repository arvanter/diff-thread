# Design: The map, laid out by what uses what

**Design:** [DS-001 (#42)](https://github.com/arvanter/diff-thread/issues/42)
**Epic:** [EP-002 (#44)](https://github.com/arvanter/diff-thread/issues/44)
**Tickets:** [DT-035 (#83)](https://github.com/arvanter/diff-thread/issues/83), the trial, and [DT-053 (#104)](https://github.com/arvanter/diff-thread/issues/104), the Feature that builds it, with [DT-066 (#210)](https://github.com/arvanter/diff-thread/issues/210) for the marks
**Decision:** [0098 The map, laid out by what uses what](../decisions/0098-the-map-laid-out-by-what-uses-what.md), and [0104 Two views of the map, and boxes that open](../decisions/0104-two-views-of-the-map-and-boxes-that-open.md), which replaces parts of it, and [0110 A box that opens keeps its title in place](../decisions/0110-a-box-that-opens-keeps-its-title-in-place.md), which replaces a part of 0104. Since DT-067 (#211) also [0111](../decisions/0111-links-are-called-referenced-by-and-references.md) to [0114](../decisions/0114-columns-stand-further-apart-for-the-words-on-a-line.md), on the words, the start, "Next" and the room for words. Since DT-066 (#210) also [0119](../decisions/0119-one-square-for-each-symbol-on-a-closed-file.md), [0121](../decisions/0121-one-row-above-the-map-and-icons-with-tooltips.md) and [0122](../decisions/0122-one-button-marks-and-goes-on.md), on the squares, the row above the map, and going on
**Status:** `Agreed, partly built` (the page opens with the boxes of files, where a box or a file can be picked): picked by the maintainer from pictures on 2026-12-24, tried on seven real changes and changed on four points the same day, then agreed with the new wording for DS-001. Its sizes, strengths and colors, and the look and words of a pick, changed with the design system on 2026-12-26. On 2026-12-27 Jj tried three more rounds on a page to press, chose two views, "Files" and "Symbols", boxes that open in two ways, how they move, and no map by folder, and signed off the new wording for DS-001. Until all its stories are built, the rest of the page works as the older records say
**Mockups:** <https://claude.ai/artifact/52fZoZNZ9y9HewwADMpMBG> (private to the maintainer; the pictures that count are in this file), and for the marks [pages in this repo](#mockups-of-the-marks)
**Author:** Jj Van Stone (jjvanstone)
**Created:** 2026-12-24
**Updated:** 2026-12-31

---

## Summary

The map shows which code uses which, in place of one tree for each story. It has two views, each compact or detailed, and a switch between them:

- **Files** is what the page opens with: boxes of files. Files that mostly use each other stand in one box, with lines between the boxes. Each box has two buttons: one opens it in its place, so that its files show their cards and the lines between them, and the other opens it in a view of its own. The boxes start open when all their cards can be read at once in the reviewer's window, and closed otherwise.
- **Symbols** has every card: one for each piece of code, with a line for each link.

Picking something shows what comes in and what goes out, with what is further on softer, and without moving anything. [Nothing jumps](#nothing-jumps): what is pressed stays where it is as far as the map allows, and what has to move is seen moving. A card and a file can be marked as reviewed on the map itself. A **Focus** button opens a closer view of a card.

## Why

On a large change today's map is a long, thin column, and the lines of a much-used piece of code run on top of each other. The example in this file is this repo's own change for the map by folder (PR 89, `packages/web`): 293 cards in 43 files, with 671 direct links. With the 86 links through unchanged code without a card they are 757.

| Today, first look                                                                            | Today, every story open and `Folder` picked                                                          |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| ![Twelve closed stories without a line between them](DS-001-map-layout/today-first-look.png) | ![The whole map at 6 %, a thin strip with unreadable names](DS-001-map-layout/today-card-picked.png) |

- At first look there are 12 closed stories and no links. One story holds 245 of the 278 changed pieces.
- With every story open the whole map fits at 6 % in that picture, and at 4.6 % in the smaller room of the trial. No name can be read.
- Picking `Folder` lights 178 cards.

## The views

Under each picture stands where it comes from. Those of the second trial are from the page that Jj tried on 2026-12-27, in dark colors, with real changes of this repo: the big one is the change for the map by folder, and the small one, with 19 cards, marks changed code that no changed test imports ([#82](https://github.com/arvanter/diff-thread/pull/82)). In them the files inside a box stand as close as [the numbers](#the-numbers) say. On the page of the second trial they stood further apart, 132 and 96 pixels in place of 84 and 72. The third round has the right ones, and the pictures of a box in its own view are from there.

### 1. "Files": boxes of files

![Nine closed boxes with the names of 43 files, lines between the boxes, and two round buttons at the corner of each box](DS-001-map-layout/boxes-big.png)

_Second trial: the big change as it opens. It fits at 71 % in the fixed room, and at 74 % in the larger one of the trial's page._

- A box is a group of files that mostly use each other. A file is never split over two boxes.
- A box is named after its most used piece of code, and says how many cards it holds. Each file says how many are its own.
- Lines run between the boxes. Only one that finds no free way runs behind a box, and a list names it (see "Lines" under "Rules"). Two boxes share one line, thicker when it stands for more links. It has an arrowhead at the end that is used, and at both ends when each uses the other.
- The stories stand above the map as buttons, so that a story can still be read in order.

**The boxes start open when all their cards can be read at once,** and closed otherwise. They can when the whole map with every box opened, compact and with all its lines, fits at 60 % or more in the room that the map has in the reviewer's window:

![Three opened boxes with their files, cards and lines. Four cards of one file are marked as reviewed, so the file says 4 of 7](DS-001-map-layout/boxes-small.png)

_Second trial: the small change as it opens, with detailed cards, and with four of them marked as reviewed._

### 2. A box is opened in its place

![The box Folder is opened: its five files stand in it as boxes with their cards, with lines between the files. The card Folder is picked, and the lines say how many use it](DS-001-map-layout/box-opened.png)

_Second trial, with detailed cards, and the card `Folder` picked._

- **`+`** at the corner of a box opens it, and `−` closes it. More than one can be open.
- Its files are boxes now, with their cards inside and lines between the files. That is all a card needs to be picked, followed and marked as reviewed.
- **The other boxes make room.** Each stays in its column, above and below the same boxes, and keeps its own shape. Lines still run around the boxes. One sees all of it [move](#opening-and-closing-a-box).
- **The view stays, and so does the title of the box.** The box grows from its upper left corner to the right and down, so part of it is often out of sight, and its button too. The map doesn't slide after it. The reviewer gets to the rest by dragging or scrolling the map, with "Whole map", which makes all of it smaller, or by keyboard: what gets the focus comes into sight. After Enter on a picked file it is the file that stays, and the box grows around it. When a box is closed far from its title, the button stays, so that the closed box is in sight.
- The zoom stays as it was. The rest of the map is mostly out of sight then: with one box opened the whole big change fits at 50 % in the middle case.

### 3. A box in a view of its own

![The box Folder with its name at the top left, its number of cards and the button that goes back at the top right, its five files and their cards, and the linked groups at both sides](DS-001-map-layout/box-own-view.png)

_Third round._

- **The arrows** at the corner of a box open it on its own, whether it is open in its place or not. The box looks the same inside in both.
- **Its title and its button stay where they were on the box:** the name at the top left of its frame, the number of cards at the right, and the button on the upper right corner. Its two arrows point inward now, and it goes back to the map. There is no `+`.
- **When a large box is dragged,** the title, the number and the button stay in sight at the edge of the window, inside the frame of the box, as long as a part of the box is in sight there.
- Groups that mostly use this one stand on the left, groups it mostly uses on the right. A title says that they are groups. Each says "referenced by 3" or "references 1" below its name. Pressing one opens nothing: it picks the group. It has the arrows too, which open its own view.
- Going back always leads to the map, also from the third such view in a row, with the place, the zoom and the open boxes it had. What is picked by then stays picked.
- **Where the largest boxes are too small to read,** the view starts at 60 %, with what is picked in sight, or else as near to the pressed button as the edge of the box allows. "Whole map" shows all of it, and dragging reaches the rest. That happens with detailed cards only: on the big change four of nine boxes fit at 54 to 58 %, and on the largest one of repo A one of six fits at 58 %. Compact the lowest is 71 %.

![The box AnyLayout with detailed cards, at 60 % and dragged: its title with the button stays at the upper edge](DS-001-map-layout/box-own-view-detailed.png)

_Third round: this box has 41 cards in 8 files and fits at 54 % with detailed cards, so it starts at 60 %._

### 4. "Symbols": every card

![A small change with every card, in columns from left to right, with FactGroup picked](DS-001-map-layout/every-card-small.png)

_Second trial, the small change._

- There are no boxes. Each piece of code has one card, to the right of all that reference it, with its file on the card, and each link has a line.
- Picking, the colors, the three strengths, marking and Focus work as in "Files".
- No change opens with this view. It is one press away for anyone who wants to see each link.
- When all of it fits below 60 %, it is shown at 60 % or more, around [what stays in place](#what-stays-and-what-moves). "Whole map" shows all of it.

![The big change with every card, at 60 % around MapState](DS-001-map-layout/every-card-big.png)

_Second trial, the big change: 293 cards and 757 lines._

### Something is picked

![The card Folder is picked on the closed boxes: its file has a thick frame and a glow, and the files that reference it are lit](DS-001-map-layout/boxes-big-picked.png)

_Second trial. The same card as in the pictures of the opened box, seen on closed boxes._

- A pick only picks. The view, the places and the zoom stay as they are. **There is one pick for the whole map,** so it is the same in every view, and stays when the view changes.
- **It looks the same in every view,** compact and detailed: on closed and opened boxes, in a box's own view, and in "Symbols".
- **Incoming** (what references it) is blue, **outgoing** (what it references) is teal, **both ways** is violet. The cards that take part are lit, and where a box is closed their files are. Between boxes and between files, each line that is lit in full says how many pieces of code at its other end reference the pick, and how many the pick references: "referenced by 4", "references 1". No word is cut off, and words that find no free place are left out. A lit file or card in a box shows the end of a line, a dot when it references the pick and an arrowhead when the pick references it. [Which view has which](design-system.md#words-and-ends-of-lines) stands in the design system.
- **What is picked** has the thickest frame and a soft glow, both blue, and a light passes over it and along its lines in the direction of the use. The light can be switched off ([the glow](design-system.md#the-glow-of-a-pick), [the light](design-system.md#the-light-on-a-pick)). On a closed box the file of a picked card has them.
- There are three strengths. Direct links have the full color. What is **further on**, linked through other code, stays visible but softer: a thin frame and a thin line in the same colors. All other lines are very faint, and everything else is dimmed. A line or a file that is both direct and further on looks direct.
- The bar says how much is further on, and so does each box that has nothing direct. Following never turns around on the way: from a user to its users, and from what is used to what that uses.
- **Focus** stands in the bar when a card is picked, and opens [the card with all that it is linked with](#a-card-in-focus). A box needs no such button, because it has its own two. "Clear" lets go of the pick.
- **In "Symbols" there are no boxes and files.** A box or a file that was picked before stays the pick there: all its cards are lit as picked, with the thick frame, but without the glow, and the bar names the box or the file. The same goes for a line between two boxes, with the links behind it, and for a story. What is picked in that view is always a card or a line.

### A card in focus

![Folder in the middle, with sections for the 25 pieces that reference it, the 2 it references and the 1 that goes both ways](DS-001-map-layout/card-in-focus.png)

_Mockup, in the older colors: outgoing is teal now, and both ways violet._

- What references the card stands in one section on the left, what it references in one on the right, and what goes both ways in one below. A piece of code is in one section only.
- One line links each section to the card, not one line for each piece.
- "+ 34 more, 2 steps away" stands for what is further on. It is linked to its section and can be opened.
- Each piece says which file it is in.

Beside the code panel there is less room, so the boxes for what is further on stand above the section:

![The same view, narrower, with the code panel next to it](DS-001-map-layout/card-beside-code.png)

_Mockup, in the older colors too._

### Reviewed

Built with DT-066 (#210), and chosen from [four rounds of mockups](#mockups-of-the-marks).

- **A small square check box** stands on each card of changed code, at its right end, and on the title of each opened file. Pressing it marks the card, or all changed cards of the file. When only some are marked it shows "–", the title says "4 of 7" in place of its number of cards, and a press marks the rest. When all are marked, a press takes the marks away.
- **A closed file has one small square for each card of changed code,** in reading order: empty, or green when it is reviewed. Up to five stand beside the name. More stand below it, in as many rows as they need, so such a file is higher. Only a closed file of nothing but unchanged code still shows its number of cards. A closed file isn't where one marks: that is done with "✓ Next", on a card, or in the code panel.
- **A dot in a square is a warning,** also when it is reviewed. The squares take the place of the ring on a closed file, which has one only for a warning on unchanged code, as that has no square. A ring is still always a warning, so no mark is round.
- **The picked card glows in the closed file too,** on its square, and the file around it has a frame. So no box has to open to show where the reviewer is.
- **Marking moves nothing.** A square has its place whether it is marked or not.
- Unchanged code has no check box and no square and isn't counted, because there is nothing to review. The row above the map says "0 of 278" with a small bar, from the start and not only after the first mark.

### The switch between the two views

One switch has two choices, named as Jj chose on 2026-12-27: **Files** and **Symbols**. Another has **Compact** and **Detailed**, for both.

- The reviewer can switch at any time. What is picked stays picked, and stays where it is in the window. The choice stays while the page is open. Going back to "Files" on a big change opens the box of the picked card. It stays open until the reviewer closes it.
- Since DT-066 (#210) the page opens with "Files", and nothing leads to the map by folder. Its code goes with DT-058 (#109), and the switch comes with "Symbols".
- The map by story is no choice beside the two. A story, a warning or a circular dependency of the overview leads to it, and "Back to Files" above it leads back, until this map can do all that the map by story does. It goes with DT-059 (#110).

How large everything was when this was designed, in the fixed room of 1390 × 631, compact / detailed. Below 60 % names are too small to read:

| Fits at                                  | This repo, small, 19 cards | Repo A, 10 cards | Repo A, 37 cards | Repo A, 78 cards | This repo, big, 293 cards |
| ---------------------------------------- | -------------------------- | ---------------- | ---------------- | ---------------- | ------------------------- |
| "Files", every box opened                | 90 % / 64 %                | 93 % / 81 %      | 54 % / 48 %      | 37 % / 31 %      | 29 % / 18 %               |
| "Files", every box closed                | 100 % / 100 %              | 100 % / 100 %    | 100 % / 97 %     | 72 % / 63 %      | 71 % / 69 %               |
| So it starts there                       | Opened                     | Opened           | Closed           | Closed           | Closed                    |
| One box opened, the middle case          | –                          | –                | 93 % / 81 %      | 57 % / 47 %      | 52 % / 43 %               |
| The box that fits worst, in its own view | 100 % / 100 %              | 100 % / 100 %    | 100 % / 77 %     | 71 % / 58 %      | 73 % / 54 %               |
| "Symbols"                                | 81 % / 50 %                | 85 % / 71 %      | 44 % / 27 %      | 27 % / 16 %      | 9 % / 7 %                 |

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

| Where                                                         | Compact                              | Detailed                                                                                                                                   |
| ------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| File on a closed box                                          | Name, a square for each changed card | Also lines added and removed                                                                                                               |
| Card in an opened box, or in a section around a card in focus | Name                                 | Also kind and change, lines, by how many it is referenced, and short words: "callers not updated", "circular", "2 gaps", "no changed test" |
| Card in focus, and cards in "Symbols"                         | Name, file                           | All that a detailed card says today                                                                                                        |

A small card has short words only, because the full story is one press away: what couldn't be followed, the whole circle, and what "no changed test" doesn't mean are in the code panel and on the detailed card in focus. A compact card has only the ring of a warning.

The places are always worked out with the compact sizes, on the map and inside an opened box, whatever the switch says. With detailed cards each box with a line stays in its column, above and below the same boxes. Only the sizes change, and with them in how many columns the files or cards inside a box stand. A box without a line may change sides, below the others or beside them, where the whole map then fits larger.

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
- Two columns of boxes, or of the files in an opened box, stand further apart where the words on a line between them need it, and nowhere else. That goes for a line that runs straight and level from one column to the next: all that stands further to the right moves on by what is missing. It is there from the start, for the longest words that any pick puts on that line, because a pick moves nothing. See [0114](../decisions/0114-columns-stand-further-apart-for-the-words-on-a-line.md).
- When the lines that go one way, each with its weight, run more to the left than to the right, the columns are turned around, so that users stand on the left as in the view of a card in focus.
- The same change gives the same picture every time: no random start, no clock, nothing measured in the browser. Only which boxes are open at the start depends on the window. One exception: a character in a name that an older browser doesn't know is written out there, so a box can be wider and boxes can stand elsewhere than in a newer browser. Of places or ways that cost the same, the one found first stays, and all are tried in a fixed order that starts from the order of the groups.
- Places are worked out by adding, subtracting, multiplying, dividing, rounding and taking the smallest or the largest. There is no logarithm, power, root or sine, which browsers may round differently. Lint holds the page's files for places and lines to this, and to the rules that core has: no clock, no random number, no sort without an order.

**Lines**

- A line meets a box in the middle half of an edge, as near to its center as the other lines allow. Lines at one edge stand next to each other around the center.
- Behind an arrowhead a line runs straight for a fixed length before it may bend. Head and line always point the same way. Corners are round, with one fixed radius, and in "Symbols" no curve is tighter than a fixed smallest radius.
- No line is left out. One that finds no free way, also with more room between the boxes, is drawn straight, behind the boxes that stand in its way. While there is such a line, a button in the lower left corner of the map says how many, as "1 line behind boxes". It opens a list in the panel beside the map, which says why and names the two boxes of each line and its number of links. Pressing one there does what pressing the line does. The same goes for the files of an opened box. No change that was tried had such a line, so Jj sees the list before its story is done.
- Between boxes two lines never run on top of each other, with one exception: where the edge of a box that faces the other box has no place left, two lines without a free way may share their first 36 pixels. After that they part. Lines may cross. On a small change the lines that end at one card come together shortly before it and share an arrowhead.

**An opened box**

- Its files are placed by the same rules as the boxes of the map, in the same room of 1390 × 631, with their own room between them, and their lines are drawn by the same rules. Files without a line to another one stand below the others or beside them.
- The cards of a file stand in reading order, down one column and then the next. Of up to five shapes for each file, from one column on, the one that makes the whole cheapest is taken.
- The box looks the same inside, opened in its place and in its own view, and in both sizes of cards its files stay in their columns. Between two files there is one line, as between two boxes. A link inside a file has none.
- When a box is opened or closed, the other boxes stay in the columns they had, in the same order and in their own shapes. Boxes without a line stay among each other as they were, on the same side of the others, as long as none of them is opened. So opening a box and closing it again gives the map from before.

**"Symbols"**

- First each card gets the column right after the last card that references it, and a card that nothing references gets the first column. Then a card that references others moves to the right, until it stands one column before the first of those. So a card always stands to the right of all that reference it.
- A link that closes a circle runs back to the left. It is the link that leads back to a card on the way, when the links are followed in reading order.
- A line that passes a column gets a lane of its own there. Lines to the same card share one.
- Cards without a link stand in rows below the others.

**Without color**

- Incoming, outgoing and both ways can be told apart by the arrowheads, around a card in focus by the side and the title of their section, by the words on the lines, "referenced by 4" and "references 1", and by the end of a line on each lit file or card that stands in a box: a dot, an arrowhead, or both. A link inside one file has no line, so there the dot or the arrowhead is all that tells. None of it takes room from a name, and no size or place changes.
- What is further on has thinner lines and frames, without words on the line, and its dot and arrowhead are softer. Its box says how much it is: "4 further on".
- The step that a reader of a story is at shows its number, on its file too. A circle has a double frame and long dashes, as in [0094 Following a path](../decisions/0094-following-a-path.md). Removed code has a line through its name, unchanged code a dashed frame.
- At 20 % zoom a solid, a dashed and a dotted line can still be told apart. For that, dotted lines have a dash of their own below 60 %.
- All words on cards have a contrast of at least 4.5 to 1 at each strength, checked in light, dark and high contrast colors.
- Lines, frames and marks of what is lit, directly or further on, need a contrast of at least 3 to 1. The trial didn't measure that. DT-046 (#95) did, and picked the strengths by it: [what it found](design-system.md#contrast), and the few things that [stay below it on purpose](design-system.md#below-3-to-1-on-purpose).

### The numbers

The build starts from these. They don't promise the same picture, and what a build must reach stands below them. The rows with ¹ have the numbers of the design system, DT-046 (#95), since 2026-12-26: its [sizes](design-system.md#sizes-on-the-new-map), [widths of lines](design-system.md#line-widths), [strengths](design-system.md#strength) and [colors](design-system.md#colors), where all of them stand. Those of the trial are beside them. The pictures of the first trial, and what was measured in it, rest on the older ones. The second trial has the numbers of the design system.

| What                                             | Number                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Room that the places are worked out for ¹        | Always 1390 × 631 pixels, with a margin of 24, on the map and for the files in a box. How large a box fits in its own view counts the linked groups at its sides too                                                                                                                                                                                             |
| Readable zoom (`READABLE_ZOOM`)                  | 60 %                                                                                                                                                                                                                                                                                                                                                             |
| Grid                                             | 12 pixels for every place. The size of a box is rounded up to a multiple of 24, so that its middle is on the grid too                                                                                                                                                                                                                                            |
| Room between boxes                               | On the map 132 across and 96 down, in an opened box 84 and 72. Across it is more where the words on a line need it, see the next table. When a line finds no way, 72 and 48 more, up to four times. Of these maps the one with the fewest lines without a way stays, of equal ones the one with the least room, and a line that has none there is drawn straight |
| Columns                                          | 2 to 6 of boxes, and for two boxes also 1, filled in order from left to right so that all are about as tall and none is empty. Up to 3 of files in a box, and any number in "Files on their own", up to 8 of cards in a file of an opened box, up to 4 in a section around a card                                                                                |
| Boxes without a line                             | 48 between them, 96 below the others or 132 beside. All try the same number of columns of files, and one with fewer takes its most. Rows as wide as the others or the widest box, or as one to eight of that. The map that fits largest stays, of equal ones the first: fewer columns, that order of widths, below                                               |
| Weight of a line                                 | 1 for one link, and 1 more each time the number of links doubles, in even steps between                                                                                                                                                                                                                                                                          |
| Width of a line ¹                                | 1.5 pixels for one link, 2 for 2 to 7, 3 for 8 to 31, and 4 from 32 on. In the trial 1.5, and 0.62 more for each weight above 1                                                                                                                                                                                                                                  |
| Starting orders                                  | 20: five orders, each from its start, a quarter, a half and three quarters of the way. The five: that of the groups; from the most linked box on (by the weight of its lines), each time the one most linked with those before it; the same from the least linked; the most linked in the middle; every second box                                               |
| Making them better                               | Of all orders in all numbers of columns the 24 cheapest, by swapping two boxes or moving one while that is cheaper, for at most 1,500,000 boxes and lines looked at after the 24 are chosen. The best 3 get their lines drawn. In the trial 5: the same two maps of this repo, but slower                                                                        |
| Cost of an arrangement                           | The average over its lines of weight × length / 90, with the length measured across and down between the middles, and 60 more for one that is more than 40 off both ways and so has to bend; and 60 divided by the zoom at which the boxes fit, at most 100 %                                                                                                    |
| Added to choose the best 3                       | 1 for each two straight lines that would cross, and 1 for each box that a straight line would pass                                                                                                                                                                                                                                                               |
| Added to choose the best one                     | 2 for each crossing, 1 for each 1,200 pixels of line, and 100 for a line without a way. The one with the lowest cost and guess together is drawn first, of equal ones the one found first. Of equal ones after that the first drawn stays                                                                                                                        |
| Cost of the way of a line, per step of 12 pixels | 20 for a step, 7 more right beside another line, 100 for a bend, 600 for a crossing. The place where a way begins, 36 pixels from its box, is free of the 7 and the 600. Per step away from the middle of an edge 40 at a side and 24 at the top or bottom, and 100 right beside another line there                                                              |
| Order in which lines are drawn                   | Those between the nearest boxes first, then all once more, then twice only those that cross another or have no way yet                                                                                                                                                                                                                                           |
| Straight run of a line at a box                  | 36 pixels                                                                                                                                                                                                                                                                                                                                                        |
| Where a line may meet an edge                    | The middle half of it, and never less than 18 pixels to each side of its middle. A line without a way meets it halfway between two steps of the grid, where no other one does while there is such a place                                                                                                                                                        |
| Free room for lines around all boxes             | 72 pixels                                                                                                                                                                                                                                                                                                                                                        |
| Sizes in a box ¹                                 | 46 for the title, or 62 for that of the files on their own, 28 for a compact and 44 for a detailed row, 8 between rows and columns, 12 at the sides and below. A name is cut after 34 letters. In the trial a detailed row had 46, the sides 14, and 6 were below                                                                                                |
| Widths in a box ¹                                | A compact file: 8.19 for each letter of its name, and 40, or 56 with a ring. All files of a box are as wide as the widest. A box is at least as wide as its own name, at 9.45 for each letter, and 124. In the trial 7.6, 46, 64, 9.1 and 130                                                                                                                    |
| Most work for one line                           | A way that costs 65,536 or more is given up. After 1,048,576 places a search takes no new ones, and gives the best way it has                                                                                                                                                                                                                                    |
| Most work for all lines                          | For the compact and the detailed map each: once they have looked at 2,000,000 places, no new round begins and no other map is drawn. The first map, and the first one with more room, get their first round all the same                                                                                                                                         |
| "Symbols"                                        | 124 between columns and 32 between cards, lanes of 16 with 4 between them. A line runs straight for 26 at its arrowhead and 14 at its start. 24 passes for the order in the columns and 40 for the heights, the last 9 of them looking at both sides                                                                                                             |
| Strengths ¹                                      | Further on 0.7. All other lines 0.2 in dark and 0.25 in light colors. In the trial further on had 0.5, which is too faint for 3 to 1                                                                                                                                                                                                                             |
| Colors, dark and light ¹                         | Incoming `in`, outgoing `out`, both ways `both`, a circle `circle`, behind removed code `del-bg`, each with [its value](design-system.md#colors). In the trial three were others: outgoing in light colors `#00727a`, both ways in dark ones `#b072ff`, and behind removed code in dark ones `#38292a`                                                           |

These belong to an opened box, and are new since the second trial:

| What                                                                                     | Number                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Room between the files of a box                                                          | 84 across and 72 down, as in the table above, opened in its place and in its own view. Across it is 108 where a line has words in one direction, 144 for both, and 156 for both with numbers of two digits                                                           |
| More room for words                                                                      | Between boxes 132 is enough for one direction, and it is 144 or 156 for both. It grows in steps of 12 until the longest words of any pick fit, in `label`, with 13 at both ends. A stretch with another line of the same pick within 20 above or below doesn't count |
| Shapes of a file                                                                         | Its cards in 1 to 8 columns, only those that are lower than with one column fewer, and of these the first 5                                                                                                                                                          |
| Title of an opened file                                                                  | 36: the line of `label`, and `near` above and below                                                                                                                                                                                                                  |
| Between two cards                                                                        | `tight` below each other, and `near` between columns, at the sides and below                                                                                                                                                                                         |
| Room for the check box on a card                                                         | 24, which is `press-small`. The square in it is 15                                                                                                                                                                                                                   |
| The two round buttons of a box                                                           | 28 wide, on its upper right corner, half of them above its edge                                                                                                                                                                                                      |
| Smallest zoom when a box opens in its own view, and after a switch between the two views | 60 %, or that at which all of it fits, where that is less                                                                                                                                                                                                            |
| Beside the name of an opened file                                                        | 16 and 90: for the two sides, and for its number and its check box                                                                                                                                                                                                   |
| Beside the name of an opened box                                                         | 190, for its number of cards and the room below its two buttons                                                                                                                                                                                                      |
| Groups at the sides of a box in its own view                                             | 186 × 52, 14 below each other, 62 away from the box, with 28 for the title above them                                                                                                                                                                                |
| How long a box takes to open or close, and the view to change                            | 300 milliseconds. Jj can compare it with 480                                                                                                                                                                                                                         |
| Below this zoom cards show no text                                                       | 30 %                                                                                                                                                                                                                                                                 |
| Lit lines above which the light also rests while the map is dragged                      | 400                                                                                                                                                                                                                                                                  |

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
- The whole map fits at 69 % or more, and with detailed cards at 58 % or more, with every box closed. Before the squares of DT-066 (#210) the limit for detailed cards was 59 %.
- The box `Folder` in its own view has 5 files with 68 cards and 8 lines, none of which cross, and fits at 72 % or more, compact. The second trial reached 73 %, with the room for the check boxes. With the room for the words of DT-067 (#211) the opened box is 1,368 wide in place of 1,344, and it would fit at 71.996 %, a hair below. DT-068 (#212), which builds that view, has to settle it.
- With nothing picked, at most 16 pairs of lines cross, and at most 15 with detailed cards. Before the squares, which make files higher, it was 13 and 14. Two lines that share a box don't count.
- No line runs on top of another, but for the first 36 pixels where an edge is full, and none behind a box unless it finds no free way.

The boxes may stand elsewhere than in the pictures. In the trial they stood in three columns: `MapLegendProps`, `Folder` and `MapByFolder`; `PathLineKind`, `MapLayout` and `countWithFact`; `PickedKind`, `AnyLayout` and `MapState`. With the sizes of the design system they stand in [four](design-system.md#sizes-on-the-new-map). Jj chose limits over the exact picture on 2026-12-25, because building it step by step can bring up issues or adjustments that change the outcome a little. A test keeps the places and lines of the first build, so that no later change moves them unnoticed.

## Nothing jumps

> "We need to minimise the jumps in the UI as much as possible as its disorienting to follow" (Jj, 2026-12-27)

Four rules, for all of the map and what stands around it:

1. **What is pressed stays under the pointer,** as far as the map allows. That goes for a pick and a switch. **There are two exceptions:** when the code panel would cover what was pressed, the map slides until it is in sight, agreed by Jj on 2026-12-27. And when a box opens or closes, its title stays and not its button, by Jj's choice of 2026-12-28.
2. **Nothing around the map moves it.** What comes and goes in the bar and in the tools has its room from the start, so the frame of the map never shifts and never changes its height.
3. **What has to move is seen moving,** from its old place to its new one, and all of it together. Nothing vanishes in one place and shows up in another. The zoom stays, except where the next table says so.
4. **Who asked their system for less motion** sees everything at its new place at once. Rules 1 and 2 hold all the same.

In a window under 880 pixels the code panel opens below the map, and the map gets lower for it. When what was pressed can't stay in place while all of what opens is in sight, what was pressed stays. The page scrolls only when what the keyboard goes to wouldn't be in sight: the title of the panel, or for a link its place in the code.

### What stays, and what moves

| What the reviewer does                                                          | What stays exactly where it is                                                                                                                                                                                                                                     | What is seen moving, and the zoom                                                                                                                                                       |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Picks something, lets go, marks, "Show only"                                    | Everything                                                                                                                                                                                                                                                         | Nothing                                                                                                                                                                                 |
| Opens a box with `+`, or with Enter on its title                                | The upper left corner of the box, with its title. The map doesn't slide, also when the button or part of the box is out of sight then. When the name in the title is out of sight, the button                                                                      | The box, the others and the files. The zoom stays                                                                                                                                       |
| Opens a box with Enter on a picked file in it                                   | The upper left corner of that file, when any of it is in sight. Else the button, when that is                                                                                                                                                                      | The same as with `+`. A file that was out of sight comes into sight                                                                                                                     |
| Closes it with `−`, or with Enter on its title                                  | The upper left corner of the box, with its title. When the name in the title is out of sight, the button                                                                                                                                                           | The same. Right after the box was opened, that gives back the view from before, but not always after Enter on a file                                                                    |
| Opens a box in its own view, or goes from one such view to another              | The button, as near as the view allows. All of the box has to be in sight, or its edge at that corner                                                                                                                                                              | Everything. The zoom becomes that at which the box fits, and at least 60 %                                                                                                              |
| Goes back to the map                                                            | The map, as it was left                                                                                                                                                                                                                                            | Everything, back to the zoom of before                                                                                                                                                  |
| Switches compact and detailed                                                   | What is picked, when it is in sight, or of a high box whose title is out of sight its file nearest to the middle. Without that, the file or card with a line that is nearest to the middle of the window; it slides when the map would else end beside empty space | The boxes, files and cards. The zoom stays                                                                                                                                              |
| Switches between the two views                                                  | The same                                                                                                                                                                                                                                                           | The same. A zoom below 60 % is raised to 60 %, or to that at which all of it fits                                                                                                       |
| "Previous", "Next" and the arrow beside it, above the map and in the code panel | The buttons. The map too, when the card is in its [middle area](#what-stays-and-what-moves)                                                                                                                                                                        | The map slides until the card is there, or the closed file that holds it. No box opens or closes                                                                                        |
| Opens or closes the code panel                                                  | Every box, file and card                                                                                                                                                                                                                                           | The exception to rule 1: only when what was pressed would lie below the panel, the map slides just far enough to show all of it, with 24 pixels to spare. When it closes, nothing moves |
| Drags, scrolls or zooms the map                                                 | –                                                                                                                                                                                                                                                                  | It follows at once                                                                                                                                                                      |

**The middle area** is the middle half of the map, across and down. A card is in it when its middle is there and all of it is in sight with 24 pixels to spare. Else the map slides the shortest way to that, so the card comes to stand on the side it came from, and one keeps a sense of where one is going: Jj, 2026-12-28, "It should move within a certain area in the center of the screen not exactly the center". A card that is larger than the map comes with its beginning. While its box is closed, its file stands for it. See [0113](../decisions/0113-previous-and-next-bring-a-card-into-the-middle.md).

So the two views don't each remember their own place. What the reviewer looks at stays in sight from one to the other.

**A box that opens is up to four times as wide.** So it often doesn't fit in the window. First its button stayed in place, as Jj chose on 2026-12-27. On the page that made the box and all that stood left of it jump by up to about 700 pixels. So since 2026-12-28 its title stays: "I think when opening and closing the view should stay where it is, and allow the close to move beyond the view port." The map doesn't slide, and the keyboard keeps its focus on the button, also when that leaves the window. After Enter on a picked file that file stays, as Jj chose on the same day. How much of the box is in sight then, measured on the page with the new words, for each of the nine boxes, from the whole map:

| Of the opened box in sight | Window 1,440 wide                    | Window 1,000 wide |
| -------------------------- | ------------------------------------ | ----------------- |
| The big change, compact    | 25 to 100 %, 49 % in the middle case | 25 to 100 %, 89 % |
| The big change, detailed   | 10 to 98 %, 61 %                     | 14 to 100 %, 67 % |

The least is in sight of a box near the right edge. The button is out of the window then for four of the nine boxes with compact cards, and for seven with detailed ones.

**Two more cases in which the rules and the size of a box pull in two directions:**

- **A box in its own view has to be in sight as a whole.** So its button can only be near to where it was pressed, and on the way back the arrows aren't under the pointer either.
- **After closing a box or a switch the whole map might fit,** but part of it is out of sight. It stays so, because the zoom and what is held stay. "Whole map" shows all of it.

**Measured in the third round,** in Chrome, for each box and with three picks, on two changes of this repo in windows 1,440 and 1,000 pixels wide, and on two of repo A at 1,440:

| How far it moves, in pixels                                                 |                                                                                                                         |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| The frame of the map, in all 282 actions                                    | 0                                                                                                                       |
| A card or file that is pressed, "Clear", "Previous" and "Next"              | 0                                                                                                                       |
| What is picked, after each of the switches                                  | 0                                                                                                                       |
| The button that closes a box                                                | 0. Since 2026-12-28 its title has to reach 0, and not the button                                                        |
| The button that opens a box in its place                                    | 0 to 594, because the trial let the box slide into sight. Since 2026-12-28 its title has to reach 0, and not the button |
| The button that opens a box in its own view, against the one that goes back | 0 to 919. On the big change about 450 in the middle case                                                                |
| Without a pick, what is nearest to the middle, after compact or detailed    | 0 to 30, but 322 on the largest change of repo A, where the map would else end beside empty space                       |

With less motion the numbers are the same.

### Opening and closing a box

- **The box grows** from its place on the map into its new size, with its title, its number and its buttons on the same corners all the way. Its files grow and move to their places with it, and their cards appear in them.
- **The other boxes:** in its own view the linked ones fly to their places at its sides, so that one sees that they are the same boxes. Those without a link fly outward, away from the box that opens, and fade. When a box opens in its place, the others slide to their new places.
- **The way back** is the same movement the other way round, to the place it came from.
- **Compact and detailed, and the two views,** move the same way: each box, file and card goes to its new place and size. Between the two views each card leaves its file, or goes back to it.
- **Lines fade out in the first third and in again in the last,** because they take other ways afterwards and can't be moved along. The light of a pick waits until the end.
- **Built with DT-067 (#211)** for a box that opens in its place, and for compact and detailed. A box in its own view and the two views come with their tickets, and move with the same layer.
- **It takes 300 milliseconds,** with the page's own curve, `--ease`. Jj chose both on 2026-12-27: this time over 480, and "Zoom and fly" over "Zoom only", in which the others only fade.
- **A press on the way is never lost.** It goes to what one sees there. A second press on the same spot turns the box around from where it is, and it ends exactly where it began. Dragging, scrolling or zooming ends the movement at once, and the map follows.
- **For the keyboard and a screen reader** the new map is there from the first moment. The focus is where it belongs without waiting for the movement.

**How it is done:** the map takes its new places at once, unseen. A layer above it carries copies of the boxes, files, cards and buttons from their old places to the new ones. Only what is in the window at the start or the end gets a copy. They are moved with `transform`, and faded; only frames that change their form also get a new width and height, so that their lines and corners stay sharp. The layer takes no presses, and a screen reader doesn't see it: the frame of the map looks up what is seen under the pointer, and hands the press on to that. It needs no new package.

**What a build must reach** on the big change, also with its largest box: 95 of 100 pictures come within 20 milliseconds. In the third round it was:

| The big change                        | Pictures within 20 ms | From the press to the first picture |
| ------------------------------------- | --------------------- | ----------------------------------- |
| A box in its own view, there and back | 99 to 100 %           | 29 to 52 ms                         |
| A box in its place, opened and closed | 100 %                 | 30 to 83 ms                         |
| Compact and detailed                  | 100 %                 | 111 to 130 ms                       |
| "Files" and "Symbols"                 | 97 to 100 %           | 86 to 107 ms                        |

### What stands around the map

Measured on today's page, with the small change and a window 900 pixels high:

| Today                                                                                                                                                                                                                                                                   | What happens instead                                                                                                                                                                                                                                                       | Built with                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Going to "Boxes of files" moves the top of the map up by 44 pixels at a width of 1,440 and by 88 at 1,000, because this map has fewer rows of tools                                                                                                                     | The tools have the height of the choice that needs the most rows at that width. Those of a choice that isn't on keep their room, but can't be seen, reached or heard. The two views have the same tools anyway                                                             | DT-058 (#109), with the switch                    |
| Between compact and detailed half of the boxes move by 48 pixels or more, up to 84, at once, until DT-067 (#211). Since DT-055q (#200) what is picked stays                                                                                                             | As above: the pick or what is nearest to the middle stays, and the rest is seen moving                                                                                                                                                                                     | DT-056 (#107), and seen moving with DT-067 (#211) |
| The code panel takes 569 of the 1,392 pixels of the map. Boxes stay where they are, but when it would cover what was pressed, the map moved at once                                                                                                                     | The boxes still stay. When what was pressed would lie below the panel, or only part of it is in sight, the map slides to the left while the panel opens, until all of it is in sight with 24 pixels to spare. When the panel closes, nothing moves.                        | DT-067 (#211)                                     |
| The button "2 lines behind boxes" adds a row of tools in windows up to 1,039 pixels wide, as long as it is there. With DT-055h (#172) the tools always have two rows in windows up to 1,120, as Jj agreed: nothing moves any more, but the map is 44 pixels lower there | It stands on the map itself, in the lower left corner, across from the zoom buttons, where it takes no room from the tools. The tools then need two rows only in windows narrower than 880. There it is in the first of them, so that it stays in place when it is pressed | DT-056 (#107)                                     |
| The label of a pick and "Clear" come and go. Since DT-055g (#173) they have their room in the bar, so that no pick moves the map                                                                                                                                        | The bar has one fixed height. A name that is too long is cut, the numbers never are, and since DT-066 (#210) all of it is one row, where only the name and the two numbers of the pick change                                                                              | DT-056 (#107)                                     |

### What is left for DT-051

[DT-051 (#100)](https://github.com/arvanter/diff-thread/issues/100) moves the map smoothly to another place. It doesn't have to come first, and stays after DT-059 (#110). One part comes earlier, as a plan of its own: the map stays when what one goes to is in sight already.

- **Built before it, with DT-067 (#211):** one function that moves the map, with the curve, the times, less motion, and stopping or turning around on the way. "Previous" and "Next", links and "Back" slide with it.
- **Left for it:** the far way, which zooms out, over and in again; "Whole map" and the zoom buttons; going to a card from the overview, a gap or a list; and the record that changes [0093](../decisions/0093-the-code-panel.md).
- **No longer right in it:** its AC-8 and "Out of Scope" say that boxes and cards change without a movement. They do move now. Its AC-13, on what opens with "Focus", goes to DT-057 (#108), which uses the movement of a box.

## Speed

"Symbols" on the big change was slow to move while something was picked. The second trial found out why, and this rule is what cured it:

- **Lines that are equally faint are made faint together,** as one layer with one strength, and never each on its own. A line that is lit leaves that layer, and isn't drawn a second time below itself.
- **Moving the map changes one thing only:** where the layer with the map stands, and how large it is, at most once for each picture. No card and no line is worked out or drawn again for it.
- **A card is drawn again only when its look changes.**
- **The light rests while the map is zoomed** and starts anew after it, since DT-055h (#172). With more than 400 lit lines it also rests while the map is dragged. On the big change that is one card of 293. That comes with DT-058 (#109).
- **Below 30 % cards show no text,** no check box and no ring. All of it is too small to see there. Removed code has a line across the whole card in place of the one through its name, so that it can still be told without color.

**What a build must reach,** on the big change in "Symbols", in light or dark, compact or detailed, with something picked and without: 95 of 100 pictures come within 20 milliseconds while the map is dragged and zoomed. The same goes for a box that is open in its place and for one in its own view. It is measured by hand, in a window of Chrome that is in sight, and recorded in the ticket: a browser test on a shared computer can't tell.

| The big change, "Symbols"                                       | Pictures within 20 ms before | With the rule, and with the light |
| --------------------------------------------------------------- | ---------------------------- | --------------------------------- |
| Drag / zoom, a card picked                                      | 25 % / 72 %                  | 100 % / 97 %                      |
| The same, with the whole map in sight                           | 0 % / 19 %                   | 100 % / 97 %                      |
| Drag / zoom, the card with the most links picked, 704 lines lit | 0 % / 0 %                    | 100 % / 100 %                     |
| Drag, scroll or zoom, nothing picked                            | 96 to 100 %                  | 94 to 100 %                       |
| From a press on a card to its picture, middle and longest       | 58 and 325 ms                | 18 and 40 ms                      |

- The lowest were 94 %, just under the aim, both with nothing picked: zooming "Symbols" with detailed cards, and zooming in a box's own view. A build has to do a little better there than the trial.
- **Tried, and worse:** all lines as one shape (64 to 69 %, with nothing picked), and telling the browser beforehand that the map will move (`will-change`, 79 % while zooming, tried together with that one shape).
- It was measured in Chrome on one computer with a sharp screen. Other browsers, other computers and a plain screen weren't.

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

**Three more rounds on 2026-12-27,** on a page to press, with two changes of this repo and three of repo A. The last two rows are from the third, and Jj chose from it:

| Way                                                                                                 | Result                                                                                                                                          |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Every file opened at once, on a change of any size                                                  | Kept for small changes only. The big one fits at 29 % then, and with detailed cards at 18 %                                                     |
| A box opened in its place                                                                           | Chosen                                                                                                                                          |
| A box in a view of its own, with nothing else on the map moving                                     | Chosen too: both are a press away, on the box itself                                                                                            |
| Boxes that were opened, without lines between their files                                           | Turned down by Jj: the lines stay                                                                                                               |
| "Symbols" in place of the boxes on a small change                                                   | Chosen as a view of its own, but no change opens with it. On the small change it fits at 50 % with detailed cards, and the opened boxes at 64 % |
| A round button to mark a card                                                                       | Turned down for a square one: a ring is a warning                                                                                               |
| The map by folder                                                                                   | Goes: "Yeah we can remove it"                                                                                                                   |
| A box in its own view with the name in a strip above it, and a button "Back to the map" at the left | Replaced: title and button stay where they were on the box                                                                                      |
| Views and boxes that change at once                                                                 | Replaced: they are [seen moving](#nothing-jumps)                                                                                                |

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
- The page's own code, with the sizes of the design system, fits the map by folder at 71.1 % compact and 58.4 % detailed, since a closed file has its squares. 16 and 15 pairs of its 29 lines cross. Groups, places and lines take 93 milliseconds the first time in a new program, and "Detailed" 23 more.
- 60 boxes still get their places. Files without a link to another file share one box, "Files on their own", which stands last.

**Where it is weak**

- **Links inside one file aren't drawn** in "Files", and only a pick shows them. "Symbols" has a line for each: 48 % of the links of the map-by-folder change, and 76 % of the older one, where five of the seven boxes hold one file. Such a box is a list of up to 46 cards when it is opened.
- **The largest boxes with detailed cards** are too small to read in their own view: on the big change four of nine fit at 54 to 58 %, and on the largest one of repo A one of six at 58 %. So they start at 60 %, and the reviewer drags to see the rest ([A box in a view of its own](#3-a-box-in-a-view-of-its-own)). Compact, every box fits at 71 % or more.
- **An opened box in its place** leaves little of the map in sight. With one box of the big change open the map fits at 46 to 56 %, and with detailed cards at 37 to 53 %. In a window 1,440 wide the other boxes move by about 200 pixels in the middle case, and one by 730. Of the opened box itself about half is in sight in the middle case, because the map doesn't slide ([Nothing jumps](#what-stays-and-what-moves)).
- **Finding out if a change is small** takes up to 80 milliseconds on the change with 78 cards, once, before the map is first shown. That comes on top of the places and lines.
- **"Symbols" on the largest change** only fits at 9 %, with a line for each of its 757 links, so following a link there takes dragging. That is why nothing opens with it.
- **The row of story buttons** takes about 50 pixels that the fixed room doesn't count. With it the largest map fits at about 63 % and 54 %. With the sizes of the design system the row takes 44, and the map fits at 66.1 % and 64.2 %. Of many stories only seven to nine buttons fit.
- **Names of groups** can say little, such as `UNGUARDED` or "top-level code of" a file.
- **A map of very many linked boxes** isn't made as good as a smaller one: from about 30 boxes on the limit for swapping and moving ends before three maps are found, and at 60 there is only one to draw. From about 150 on its lines cross as often as if nothing had been swapped. Choosing the 24 orders has no limit of its own, so 300 boxes take about 10 seconds. No real change that was tried has more than 9 boxes.
- **A group of many small files** gets busy when it is opened: the worst has 14 files, 22 lines and 4 crossings, or 8 with detailed cards.
- **On a small change** all lines together are longer than today, because each piece of code has one card: 5,454 pixels against 2,101 on the one that was tried. Those that a pick lights are about as long as today.

## How it works in detail

Proposed after the trial and agreed by Jj on 2026-12-24, together with the wording for DS-001. All of it was drawn on a local page, except where it says "written down only": those parts are first seen when they are built.

**What starts open**

- The boxes start open when the whole map with every box opened, compact cards and all lines, fits at 60 % (`READABLE_ZOOM`) or more in the room that the map has in the reviewer's window, in width and in height. Otherwise every box starts closed. The room is measured once, when the map with boxes is first shown, and without the code panel. A window that gets another size later opens and closes nothing ([0112](../decisions/0112-which-boxes-start-open-is-asked-in-the-real-window.md)).
- **What counts as small** is a question of its own, for where boxes stand: a change is small when the same holds in the fixed room of 1390 × 631. Then its columns come from the map with every box opened, and otherwise from the closed one. So places never depend on the window.
- Of the changes that were tried, those with 10 and 19 cards are small. The one with 37 cards isn't: with every box opened it would fit at 54 %.
- Both are worked out in less than 100 milliseconds, once, before the map is first shown. Neither boxes nor files overlap, so a change is surely big once they cover more than the room at 60 %, which is 2,237 × 972 pixels for the fixed one. The page first adds up the smallest area of each file, and then puts the opened boxes in the place of their files one by one, in the order of the groups. It stops as soon as the sum is too large, or one box is too wide or too high: on the big change before it has placed a second box. Only when all of them stay below that is the whole map placed to find out.

**What the map shows**

- **Warnings:** a compact box and card, and an opened file, each keep a ring when there is a warning in them. A closed file has a dot in the square of each card with one. A detailed card says which.
- **Reading a story:** its files are lit with "20 of 22", its links have one color, and the file of the step the reader is at looks picked and shows the number of the step. In an opened box, around a card in focus and in "Symbols", each card has its step number. "Previous" and "Next" go through the steps without changing the view. The bar always names the step and has the Focus button that goes to it. A step whose card is in a closed box doesn't open the box. Picking something else lights that instead, and the next step lights the story again.
- **"Show only":** what has the fact gets a thick frame, a file says how many of its cards have it, and the rest is dimmed.
- **A circular dependency** keeps its pink and lights like a pick, with the circle written out in the bar, in the code panel, and on a detailed card with room for it.
- **Reviewed:** a check box on each changed card and on each opened file, and on a closed file a square for each changed card, as [above](#reviewed).
- **A line** is dotted when all its links run through unchanged code without a card. Those links count like the others. In a section of a card in focus, dots before the name of a file mark such a link.
- **Too large to read:** the switch between compact and detailed stays the reviewer's choice. "Symbols", and a box in its own view, start at 60 % when they would fit below that, and "Whole map" shows all of it. "Files" starts whole when the page opens.
- **Counts that may be incomplete:** the bar and the title of a section say "referenced by at least 38" where loading stopped, where a reference couldn't be followed, and where unchanged code without a card is linked directly. Below a section stands why: how many weren't loaded, which references couldn't be followed, and "and 3 unchanged without a card". A section with only such a line is there too. "+ 33 or more" says it of what is further on. The numbers on the lines count the pieces of code with a link that was found, and the legend says so. Boxes and opened files show how many cards they have, and closed files have a square for each card of changed code.
- **No link found** is not the same as no link. A group beside a box in its own view says "no link found" when none leads to what is picked, and the box "Files on their own" says "no link found to others on the map". The legend names the links that the map can't show: those that the change removed, unless the code at one end was removed too; references in unchanged code around the change; and references that couldn't be followed.
- **Two files with the same name** keep as much of their folder as tells them apart, on the whole map and not only in one box.

**Colors**

- Outgoing is teal in place of orange, and both ways is violet in place of pink. Light colors and high contrast were drawn too. In high contrast the three have one color: arrowheads, the words on the lines, the dots and arrowheads on files and cards, and the side and title of a section tell them apart. The final colors are those of [the design system](design-system.md#colors), DT-046 (#95).

**What a press opens** (only the list behind a line was drawn)

- **A card** opens its code beside the map, as today.
- **A file** lists its pieces of code in reading order and opens the first.
- **A box** opens no code. Pressing its title picks it, and its two buttons open it.
- **A file in an opened box** is picked with its title too, and lists its pieces of code like a closed one.
- **A check box** only marks. It opens no code and picks nothing.
- **A line,** between two boxes or between two files of an opened box, lists the links behind it, each as "`toggleFolder` references `Folder`", and pressing one opens the exact lines. A line that stands for one link opens it straight away. The link that is pressed stays lit, with the code at both its ends.
- **Pointing at a line,** or reaching it by keyboard, makes that line and both its ends stand out.
- **"+ 34 more"** becomes a section with the pieces one step further, and what is left behind them is a new "+ more". Written down only.

**Going to a card from elsewhere**

- From the overview, a gap or a list, the card's file lights up on the boxes of files, or the card itself where its box is open, and the bar names the card. The kind of view, the zoom and the boxes that are open stay. The map slides only when the file is not all in sight, as today. "Previous" and "Next" bring it into [the middle area](#what-stays-and-what-moves).
- **"✓ Next" marks and goes on:** it marks what is open or picked, and goes to the next changed card that isn't marked yet, in reading order. Its second part, an arrow, goes to the card after, marked or not, and the arrow back beside it to the one before. Neither changes a mark, and their tooltips say which card that is. With nothing picked, or a box or a file, the button says "Start"; on a card that can't be marked "Next", without the tick; and when nothing is left "All reviewed". It stands above the map and at the bottom of the code panel, and both do the same.
- **No box opens or closes on the way.** Where the box is closed, the square of the card glows on its file. "Start" opens the code panel. After that an open one goes along, and a closed one stays closed.
- While a story is read, they go through its steps.
- In a box's own view, a card of another group is named in the bar, and "Next" goes on to the view of its group.
- Going to a story stays in the view that is shown.

**What stays in place** is said under [Nothing jumps](#nothing-jumps). On top of that:

- Going to a card from elsewhere moves the map only when the file of that card is not all in sight: it then slides, at the same zoom, until it is.
- The map depends only on which boxes are open, not on the order in which they were opened.
- Switching between compact and detailed keeps the boxes with a line in their columns.
- The page remembers which boxes are open, the place, the zoom and the pick while it is open, also when another section is shown, as it does today for the map. A box's own view and a card in focus are left with the way back, and aren't remembered after it.

**Order in a box's own view and around a card in focus**

- The groups beside a box stand in the order of how many links they have with it, the most first, and then in the order of the groups. One that references it as often as it is referenced by it stands on the right.
- The pieces in a section stand in the order of the paths of their files, compared by code point, and then in reading order.
- A piece further on that two sections lead to counts behind the one it is nearest to. When both are as near, it counts behind the section that goes one way, and not behind "Both ways". One that is further on in both directions counts on both sides, so those numbers together can be more than the number in the bar.

**Beside the code panel**

- A card in focus has one arrangement for an open panel and one for a closed one, whatever the width of the panel. The map and a box in its own view keep their places when the panel opens.

**Moving a box by hand**

- While a box is dragged only its own lines follow. When it is let go, all lines are drawn again, so that none runs behind a box. That takes 25 milliseconds at most on the largest change. Lines of other boxes can change with it: 11 of 29 there on average, and 1 of 8 or 9 on two others. How to move and to undo it is up to DT-043 (#92).

**Keyboard and screen reader** (written down only)

- Tab goes through the stories, the bar and the boxes in the order of their groups. Each box is followed by its two buttons, then by its files, each opened file by its check box and its cards, and each card by its check box, and last by its lines. All lines of a box are one stop, and the arrow keys go from line to line (Jj, 2026-12-27). In "Symbols", Tab goes through the cards in reading order. The arrow keys go to the nearest box, file or card in that direction, and where there is none, they move the map.
- Enter picks. Enter on a box that is picked opens it in its place, and closes it when it is open. On a closed file that is picked it opens the box too, around that file, and on a card that is picked it does what "Focus" does. Escape goes back one step: it lets go of the pick, and with nothing picked it leaves a view of its own. From the code beside the map it closes that first.
- When a box is opened in its place, the focus stays on its button, which is "Close" then, also when that leaves the window. The map doesn't slide after it. In a view of its own it goes to the button that goes back, which stands where the arrows were, and on the way back to those arrows. When a box closes around the focus, after a switch, it goes to the file of the card that had it.
- The buttons are heard as "Open Folder", "Close Folder", "Open Folder in a view of its own" and "Back to the map", and a check box as "Reviewed: FolderCard", marked, not marked, or in part. A closed file says how many of its changed cards are reviewed, because its squares aren't read out one by one.
- A line can be reached from either of its boxes. It is heard as "Folder and MapState, 15 links: MapState references Folder 11 times, Folder references MapState 4 times".
- What is lit says so: "incoming", "outgoing", "both ways", or "step 7 of the story".

## Decided by Jj after the trial

On 2026-12-24, with the pictures of all changes on a local page:

- **The map by story goes**, once this map can do all that it does. Reading a story in order stays.
- **A pick on the map by folder** lights its direct links in full, and the path further on softer. So does a pick on the new map.
- **A group in focus** gets a title, **a switch** changes between boxes of files and every card, and **removed and unchanged code** look different from the rest.

On 2026-12-27, after two rounds on a page to press:

- **Two views, each compact or detailed:** "I like B, C and every card (design today). I think these should be our 3 views with the compact and detailed, and I think we can keep lines between on." B is a box opened in its place, and C a box in a view of its own. Asked how both are reached, Jj chose one map with two buttons on each box.
- **Files that open, and marks on the map:** "I think there needs to be a level of the boxes of files where we expand each file so we can navigate each card. and I think that could replace the default view, and the mark as reviewed should be usable in this view."
- **The map by folder goes:** "Yeah we can remove it."
- **The look of a pick in every view, and speed:** "I didn't see “selected card styles with the highlight, glow or shimmer effects. And on the last view with everything, it was really slow to move around the UI so we'd need to optimize that view a bit". The second round has both, and Jj said of it: "The second trial looks good".

And on the second round, later that day:

- **Title, button and movement:** "Only feedback on trial 2 though, when we "zoom into" a group, the zoom out and title should remain in similar places on the card, and I think we need to animate it with a zoom effect and maybe fly out/in effect on the surrounding cards."
- **No jumps:** "We need to minimise the jumps in the UI as much as possible as its disorienting to follow".

And on the third round, still on that day, asked six questions: "1. A 2. B 3. A 4. A 5. A 6. A, except use "Files" and "Symbols" on the first point."

1. **How a box opens:** with zoom and fly, in 0.3 seconds.
2. **When an opened box doesn't fit in the window:** its button never moves and the map doesn't slide, although part of the box is often out of sight then. The other answer was to slide it into sight. Changed on 2026-12-28, after Jj tried it: its title stays, and the button may leave the window.
3. **DT-056 (#107) becomes four tickets:** a box opened in its place, DT-056 itself; marks on the map and "Next card", DT-066 (#210); the movement, DT-067 (#211); and a box in a view of its own, DT-068 (#212).
4. **The map by folder goes early,** with DT-058 (#109), right before "Symbols" is built.
5. **The switch is built once,** with DT-058 (#109).
6. **The new wording of DS-001** is signed off, and the two views are called "Files" and "Symbols" on the page.

And asked about six small details of the new views, still on that day: "I think these are ok".

- **"Next card" closes a box again** that it opened itself. Replaced with DT-066 (#210): going on opens no box any more ([0122](../decisions/0122-one-button-marks-and-goes-on.md)).
- **A zoom below 60 % is raised** when the reviewer switches between the two views, to 60 % or to that at which the whole map fits.
- **The map slides when the code panel would cover what was pressed.** That is the one exception to "nothing jumps". Since 2026-12-28 there is a second: a box that opens or closes keeps its title in place, and not its button.
- **Without a pick,** what is nearest to the middle stays in place when the cards change between compact and detailed.
- **The button for lines behind boxes** stands on the map, in its lower left corner. Changed afterwards, with DT-056 (#107): in a window under 880 pixels, where the code panel opens below the map, it is among the tools. Its place there is kept free while there is no such line, so that nothing moves when it comes with a box.
- **The count of what is reviewed** stands in the bar from the start.

Still open: whether lines in "Symbols" have words. Jj sees pictures of both before DT-058 (#109) is planned.

## What it changes in DS-001

| Agreed there                                                                                                 | With this design                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| R2 and D8: on a big change stories start closed, and the reviewer opens the ones they want                   | A big change opens as boxes of files, in the view "Files", with a switch to "Symbols", which has every card. The stories are buttons above the map |
| R6 and D4: selecting a card highlights its full path straight away                                           | Selecting a card lights its direct links in full, and the rest of the path softer. Focus opens what is further on step by step                     |
| R16: the map can be grouped by folder instead of by story                                                    | Since 2026-12-27 R16 is dropped, and the map by folder goes with DT-058 (#109)                                                                     |
| R2 and D8, as of 2026-12-24: a small change opens with every card, a big one as boxes, and Focus opens a box | Both open as boxes of files, a small change with every box opened. A box opens in its place or in a view of its own                                |
| R10: the reviewer can mark cards as reviewed                                                                 | Also on the map itself, one card or a whole file                                                                                                   |
| R13: it stays quick on big changes                                                                           | Also while the map is moved, whatever is picked                                                                                                    |
| Nothing on jumps                                                                                             | R17 is new: what is pressed stays in place, and what has to move is seen moving                                                                    |
| R8 and R9: a card names what couldn't be followed, and writes a circle out                                   | A small card has short words, "2 gaps" and "circular", and the full story is one press away                                                        |

These lines of DS-001 changed on 2026-12-24, after Jj had read their new wording, and R8 and R9 on 2026-12-25, together with decision record [0098 The map, laid out by what uses what](../decisions/0098-the-map-laid-out-by-what-uses-what.md). R2, R6, R10, R13, R16, D6 and D8 changed, and R17 came, with [0104 Two views of the map, and boxes that open](../decisions/0104-two-views-of-the-map-and-boxes-that-open.md) on 2026-12-27, and Jj signed off their new wording that day. R17 got its sentence on a box that opens or closes on 2026-12-28, with [0110 A box that opens keeps its title in place](../decisions/0110-a-box-that-opens-keeps-its-title-in-place.md).

## Mockups of the marks

The pages open in a browser from a copy of the repo. Where they differ from this file, this file counts.

1. **Squares on a closed file:** [page](DS-001-map-layout/mockups/marks-1-squares.html). Chosen: few beside the name, many below it
2. **Going on:** [page to press](DS-001-map-layout/mockups/marks-2-going-on.html). Chosen: one button in two parts, and boxes that stay closed
3. **The row above the map:** [page](DS-001-map-layout/mockups/marks-3-row-above-the-map.html). Chosen: one row, with "View"
4. **The code panel:** [page](DS-001-map-layout/mockups/marks-4-code-panel.html). Chosen: the button in two parts at the bottom
5. **All of it together:** [page](DS-001-map-layout/mockups/marks-5-together.html)

![The map with small squares on its files, the one row above it, and the code panel with icons and "✓ Next" at the bottom](DS-001-map-layout/mockups/marks-5-together-page.webp)

_All of it together, as chosen._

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
| 2026-12-28 | Jj Van Stone (jjvanstone) | From DT-056 (#107): how a small change is found out, with the files first. In a window under 880 pixels the place of the button for lines behind boxes is kept free. After Enter on a picked closed file that file stays in its place, as Jj chose on 2026-12-28. Else the title of a box that opens or closes stays, and not its button, as Jj chose on the same day after trying it (record 0110)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-31 | Jj Van Stone (jjvanstone) | From DT-067 (#211): the words "referenced by" and "references", and the room they need between columns; the boxes start open by the reviewer's own window; the middle area for "Previous" and "Next"; what is built of the movement. The sizes of the big change are counted again. The box `Folder` in its own view is a hair below its limit now, which is left to DT-068 (#212)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-31 | Jj Van Stone (jjvanstone) | From DT-066 (#210): squares on closed files in place of the tick and the count, "✓ Next" that marks and goes on while boxes stay as they are, one row above the map, and the mockups the maintainer chose from. The limits for detailed cards and for crossing lines are wider, because files with squares are higher                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
