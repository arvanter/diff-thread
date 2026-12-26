# The map of the stories

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-030).
- Supersedes part of [0066 The page ships inside the CLI package](0066-the-page-ships-inside-the-cli-package.md): the notices list leaves out packages of types and `react-compiler-runtime`, which the page doesn't bundle
- Partly superseded by [0094 Following a path](0094-following-a-path.md): while the reviewer follows a path, every link on it is drawn, also one that otherwise needs the button or goes through code without a card
- Partly superseded by [0097 The map by folder](0097-the-map-by-folder.md): the map can also be grouped by folder, with one card for each piece of code, no tags, and counted lines between the folders in place of the reading order
- Partly superseded by [0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md): the map shows boxes of files that mostly use each other, or every card, in place of the stories, and with that which cards there are, where they stand, which lines are drawn, how a big change opens, what a card says, how removed and unchanged code look, what stays put and what is kept of the reviewer's choices
- Partly superseded by [0100 The design system](0100-the-design-system.md): compact or detailed is chosen with one switch, in place of two buttons

## Context and Problem Statement

**Why:** the map shows how the pieces of a change connect. A story is a
tree in reading order, but its code has more links than that: the largest
story measured has 149 changed pieces, and 146 of the 286 links between
them are not part of the reading order. The
[DS-001 technical design](../designs/DS-001-web-ui-for-understanding-a-change-technical.md)
chose a layout of our own (TD4), and left open what is drawn and how.

## Considered Options

**Rejected:**

- a layout library, such as dagre or ELK: it picks its own order so that
  fewer lines cross, and the reading order is what the map is for;
- React Flow's own nodes and edges: it measures every node in the browser
  and draws the lines between what it measured, and it gives each node a
  role and keys of its own;
- sizes measured in the browser: the same change could give two maps, and
  the first drawing would jump;
- drawing every link from the start: on five real changes even faint ones
  made a tangle;
- a card in every story that uses a piece: the reviewer would read the same
  code more than once.

## Decision Outcome

**Decision:** the map is the page's own drawing, worked out by plain
functions. It differs from the technical design in three things: React
Flow doesn't draw the map, the other links wait for a button instead of
being faded until a card is selected, and the 20 cards above which stories
start closed are changed pieces, without the cards of unchanged code.

- **React Flow** only moves and zooms the map, and gets no nodes and no
  edges. Its box is painted apart from the page (`contain: paint`): without
  that, moving a large map takes twice the work when the box starts at a
  part of a pixel.
- **Cards:** one for each changed piece, in the story that shows it in
  full. Another story that leads to it has a tag there, which goes to the
  card. Unchanged code on the way has a dashed card of its own; pieces read
  straight after each other, from one card through the same unchanged code,
  share it.
- **Places:** a card stands one column to the right of the card it is read
  from. The first piece read from a card stands level with it, and every
  later one starts a new row.
- **Lines:** the reading order is drawn. The other links between the cards
  of a story appear with a button, dotted and behind the cards. A use that
  only the old code had, to or from removed code, is dashed and in the
  color of removed lines; the legend explains that line when the map has
  one.
- **Sizes come from the text:** a character of the monospace font counts as
  0.63 of the font size, and a wide one, as in Chinese, as twice that. A
  name takes up to four lines; a path and the text of a gap take one. What
  is cut is whole in a tooltip and for a screen reader. After three gaps a
  card only counts the rest, which the gaps section shows.
- **Licenses:** React Flow depends on packages that hold only types, which
  no page bundles, and on `react-compiler-runtime`, which only passes on
  what React 19 has itself, so Vite points it at React. The notices list
  and its test leave these out.
- **Size:** with React Flow the page's script is about 520 kB. It comes from
  the reviewer's own computer, so the build warns from 1,000 kB, not from
  Vite's 500.
- **Compact or detailed** is one choice for all cards, made with two
  buttons. Zooming never changes what a card shows.
- **Above 20 changed pieces every story starts closed,** with its name,
  size and warnings.
- **What stays put** when stories open or cards change size: the title of
  the story that was opened or closed, and otherwise the card nearest the
  middle of the window, or the first closed story in view. A map that still
  fits in the window doesn't move at all then, and one whose width fits
  keeps its left edge.
- **What the reviewer chose** (open stories, kind of cards, shown fact,
  other links, place) belongs to the page, not to the section, so it lasts
  while another section is open.

### Consequences

**Known limits:** a link through unchanged code is drawn only where the
reading order follows it, and links that start in unchanged callers are not
drawn. A use the change removed between two pieces that are both still
there is not in the Walkthrough, so it is not on the map either. The map's
legend says all this. On compact cards, removed code looks like other
changed code, so the two cards of a name that was removed and added again
look alike. In a monospace font wider than 0.63 of its size, a long line
of text is cut off at the edge of its card. A character that is newer than
the browser is written out as `\u{…}`
([0091 How the page shows reviewed text](0091-how-the-page-shows-reviewed-text.md)),
so a card with one can have another size in a newer browser. React Flow
shows a small link to its makers' site in a corner, as they ask; nothing is
loaded from there.
