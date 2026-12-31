# The map, laid out by what uses what

- **Status:** Accepted
- **Date:** 2026-12-24 (DT-035).
- Supersedes part of [0092 The map of the stories](0092-the-map-of-the-stories.md): the map shows boxes of files that mostly use each other, or every card, in place of the stories, and with that which cards there are, where they stand, which lines are drawn, how a big change opens, what a card says, how removed and unchanged code look, what stays put and what is kept of the reviewer's choices
- Supersedes part of [0093 The code panel](0093-the-code-panel.md): a file on the map opens the panel too, and where a card itself isn't on the map, going to it and giving the focus back lead to its file
- Supersedes part of [0094 Following a path](0094-following-a-path.md): a pick lights what is linked directly in full and what is further on softer, a story lights its own code only, a file or a box of files can be picked, every line lists the links it stands for, and a circle is written out above the map and on detailed cards with room for it
- Supersedes part of [0095 Reviewed marks and opening the editor](0095-reviewed-marks-and-opening-the-editor.md): on the map a file counts its reviewed cards, in place of the marks on tags and the count in a story's box
- Supersedes part of [0097 The map by folder](0097-the-map-by-folder.md): it is a choice beside the map by what uses what and not beside the map by story, a pick there lights what is further on softer, a line that stands for more than one link lists them, and going to a story stays by folder
- Partly superseded by [0103 Three maps are drawn to choose from, and lines may share their start](0103-three-maps-are-drawn-to-choose-from-and-lines-may-share-their-start.md): the lines of the best three are drawn and not of the best five, and two lines without a free way may share their first 36 pixels where the edge of a box is full
- Partly superseded by [0104 Two views of the map, and boxes that open](0104-two-views-of-the-map-and-boxes-that-open.md): every change opens as boxes of files, a small one with every box opened, a box opens in its place or in a view of its own with two buttons on it, Focus opens only a card, what counts as small, and the switch has two choices
- Partly superseded by [0112 Which boxes start open is asked in the real window](0112-which-boxes-start-open-is-asked-in-the-real-window.md): the room of the map is measured in the browser once, for which boxes start open
- Partly superseded by [0113 "Previous" and "Next" bring a card into the middle](0113-previous-and-next-bring-a-card-into-the-middle.md): "Previous" and "Next" slide the map until the card is in its middle area, also when it was in sight

## Context and Problem Statement

**Why:** on a large change the map by story is a long, thin column. This repo's
own change for the map by folder has 293 cards and 757 links, and one of its 12
stories holds 245 of the 278 changed pieces. With every story open it fits in
the window at less than 5 %. Following its type `FolderUse`, which 10 pieces of
code use, lights 178 of its 332 cards and tags, and the lines of much-used code
run on top of each other. The [DS-001 technical
design](../designs/DS-001-web-ui-for-understanding-a-change-technical.md) chose
a layout of our own (TD4) that can be replaced, and named a crowded map as its
first risk.

## Considered Options

**Rejected:**

- the stories side by side, a huge one folded like the columns of a
  newspaper: lines then cross more, not less;
- the stories that others use in the middle: one huge story still fills the
  map;
- each piece of code once, with the most used in the center and the others
  around it: its lines are by far the shortest, but they run in every
  direction, so nothing says where to start, and the cards got too small to
  read;
- each piece of code once in columns, for a change of any size: on the
  largest change it fits at 9 % with 757 lines. It is how a small change is
  shown, and every card of a big one;
- groups of single pieces of code: 44 lines with 41 crossings, against 27
  with 13 for whole files, in the first drawings;
- a view that changes by itself with a pick: the reviewer loses the place;
- lighting only direct links, with every other line faint: what is further
  on could no longer be seen;
- a layout library, such as dagre or ELK: not tried, as a layout of our own
  did what was asked, and it would be a new dependency.

## Decision Outcome

**Decision:** the map shows which code uses which. A big change opens as
boxes of whole files with lines between the boxes, and a small one with
every card. The [design](../designs/DS-001-map-layout.md) has the pictures,
all rules and every number they rest on. What a build must reach is given as
limits, not as one exact picture.

**On 2026-12-24, when this was decided, the page didn't work this way yet.**
Until the stories of
[DT-053 (#104)](https://github.com/arvanter/diff-thread/issues/104) are
built, the older records above describe it whole. The new map is first a
third choice beside "By story" and "By folder", and the map by story goes
once the new one can do all that it does.

- **Groups:** each file starts as a group, and the two that gain most by it
  are joined until no join gains anything: those with many links between
  them, compared with how many each has in all. A file is never split. A
  group is named after its most used piece of code.
- **Places:** boxes stand in columns, close to what they are linked with. 20
  fixed starting orders are made better by swapping and moving boxes, and
  the lines of the best five are drawn to compare them. If most links run
  to the left, the columns are turned around, so that users stand on the
  left.
- **Lines:** two boxes share one line, thicker when it stands for more links,
  with an arrowhead at each end that is used. It never runs on top of another
  line. Only when it finds no free way does it run behind a box, and then the
  reviewer can open a list that names it. It meets a box in the middle half of
  an edge, and runs straight behind the arrowhead before it bends.
- **Every card:** each piece of code stands once, to the right of all that
  uses it, apart from links that close a circle.
- **What is small:** a change whose compact cards all fit at 60 % or more in
  a fixed room of 1390 × 631 pixels. That only decides what opens first: a
  switch changes between boxes of files, every card and folders. Above 20
  changed pieces every folder still starts closed.
- **A pick** on the map moves nothing. Going to code from elsewhere, as with
  the next step of a story, slides the map only when that code is out of sight.
  What is linked directly is lit in full, with incoming, outgoing and both ways
  told apart by color and in words; what is further on is softer, and the bar
  says how much that is; the rest is faint. It never turns around on the way.
- **Focus** is a button on what is picked. It opens a group, with its name
  and what it holds as a title, or a card, with a section each for what uses
  it, what it uses and what goes both ways, and what is further on step by
  step.
- **The reading order** was what the map was for ([0092 The map of the
  stories](0092-the-map-of-the-stories.md)). It stays what core says it is: the
  order of the stories, their steps and every list, and what settles a tie
  between groups, files or cards. But it no longer decides where a card stands.
  A story is read through its button above the map, which lights its code, with
  "Previous" and "Next" for its steps.
- **Removed code** has a red tint and a line through its name. **Unchanged
  code** has quieter words and a dashed frame.
- **The same map every time:** the room is fixed, nothing is measured in the
  browser, the work for finding places has a limit in steps and not in time,
  and each tie has a fixed rule: the reading order for groups, files and
  cards, and for places and lines the one found first, as all are tried in a
  fixed order.

Tried outside the page on seven changes, with today's map measured by the
same rules. "Fits at" is the zoom at which the whole map fits in the fixed
room, today with every story open. "Crossings" are those of lit lines, at
the worst card or file to pick, with direct links only on both maps.

| Change                                | Cards | Boxes / lines | Fits at, today | Fits at, compact / detailed | Crossings, today / new |
| ------------------------------------- | ----- | ------------- | -------------- | --------------------------- | ---------------------- |
| This repo, the map by folder          | 293   | 9 / 29        | 4.6 %          | 69 % / 59 %                 | 494 / 10               |
| This repo, an older change            | 135   | 7 / 9         | 6.3 %          | 87 % / 77 %                 | 28 / 1                 |
| Repo A, large                         | 78    | 6 / 8         | 6.8 %          | 73 % / 62 %                 | 42 / 0                 |
| Repo A, large, spread over folders    | 62    | 8 / 10        | 8.4 %          | 87 % / 75 %                 | 28 / 1                 |
| Repo A, large, a third one            | 68    | 6 / 4         | 11 %           | 80 % / 71 %                 | 42 / 0                 |
| Repo A, medium                        | 37    | 6 / 4         | 24 %           | 100 % / 97 %                | 7 / 0                  |
| Repo A, small (every card, no groups) | 10    | 10 / 12       | 65 %           | 85 % / 71 %                 | 1 / 2                  |

Groups, places and lines take about 80 milliseconds on the largest change.
Two separate runs, the second with its cards and its links in reverse, gave
the same places.

### Consequences

**Known limits:** two boxes without a line between them can still use each
other: the map can't show a link that the change removed, unless the code at
one end was removed too, nor a use in unchanged code around the change, nor one
that couldn't be followed. The legend says so. Links inside one file aren't
drawn until something is picked, and those are 48 % of the links of the largest
change, and 76 % of the older one. Six of the nine groups of the largest change
fit below 60 % with detailed cards, so such a group opens at 60 % around what
was picked. Every card of that change fits at 9 % only, and following a link
there takes dragging. A group can get a name that says little. On the small
change that was tried all lines together are more than twice as long as today,
and one more crosses. Keyboard, screen reader, opening what is further on step
by step, and what stays in place between two views are written down in the
design and were not tried.
