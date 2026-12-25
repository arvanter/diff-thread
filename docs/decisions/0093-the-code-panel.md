# The code panel

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-031).
- Supersedes part of [0091 How the page shows reviewed text](0091-how-the-page-shows-reviewed-text.md): in code shown as lines, unusual spaces are written out too, a carriage return only in a file whose lines end in two ways, and what is written out looks different from the code
- Partly superseded by [0094 Following a path](0094-following-a-path.md): a link's hidden lines open around each of its places whatever the length of the code, the focus also goes to a link's place or a circle's title, and a line of the map or a circle opens the panel too
- Partly superseded by [0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md): a file on the map opens the panel too, and where a card itself isn't on the map, going to it and giving the focus back lead to its file

## Context and Problem Statement

**Why:** a reviewer reads the code of a piece next to the map, and goes from
there to what it uses and what uses it. The
[DS-001 technical design](../designs/DS-001-web-ui-for-understanding-a-change-technical.md)
chose a code view of our own on plain text (TD5). It left open what is
shown first, how a file of a megabyte stays quick, and what the panel may
say about code that the analysis saw only in part.

## Considered Options

**Rejected:**

- a panel that is open from the start: with nothing picked it takes four
  tenths of the map's room;
- drawing only the rows in sight and leaving the others out of the page: the
  browser's own search and a screen reader would miss them;
- leaving it to the browser to keep the reader's place (scroll anchoring):
  not every browser does it, and the ones that do work against the page;
- zooming the map to the card whose code opens: the reviewer chose the zoom;
- opening set-aside files in the panel too: they have no card, so there is
  nothing on the map to stand beside.

## Decision Outcome

**Decision:** the code of a card opens in a panel beside the map, as plain
text in the page's own code view.

- **What opens it:** a card, a piece in the panel's reading order, a fact in
  the overview or a gap in the gaps section. The panel is closed at first;
  a button above the map opens it with the reading order. The map goes along
  to the card, by moving and never by zooming. A set-aside file, and a change
  that fits nowhere, opens in its own list.
- **The focus** goes to the name of the code, or to the label of the gap it
  was opened for. Closing gives it back to the card, else to the title of its
  closed story, else to the button above the map. Escape leaves full screen,
  or else closes the panel.
- **What is shown first:** all code of a piece of up to 80 lines. Longer code
  hides the middle of each run of 20 lines or more that the piece didn't
  change and that holds no gap, and shows at most 1,000 lines. Longer code
  without a changed line or a gap starts with its first 80 lines. Everything
  the package holds of the file opens from there, up to 10,000 lines with one
  press. A long line that was opened stays open on the way back to its code.
- **Which side:** the old code of a removed piece, the new code of an added
  one, and both of a changed one or a set-aside file. Unchanged code is the
  new one, or the old one where only that is there.
- **Whose line it is:** a changed line of another piece, or one that is set
  aside, stands below a label that says so.
- **What the lists say:** what a piece uses and what uses it are the links of
  the Walkthrough. Below them the panel always says what no list can hold, so
  that an empty one doesn't read as a promise: packages, tests, and uses that
  the change took out while both ends stayed. It says when callers are
  missing, and how many when that is known. For unchanged code it says that
  both lists can miss some, and that its gaps have no label.
- **One function splits a line** into parts that are each drawn in one way
  (`segmentsOf` in `code/line-text.ts`). Coloring plugs in there.
- **Characters that hide** are written out in reversed colors, and so is
  every space that isn't the ordinary one. Tabs stay. Text read from right to
  left is kept together, so it can't reorder the code around it.
- **How a line ends** is said in words where nothing else of a line changed,
  and where a changed line has no line break. It isn't said where the old and
  the new line can't be paired for certain: across lines that are missing, or
  where one side has the same line more often. A carriage return is written
  out only in a file whose lines end in two ways.
- **Long code** is in tables of 500 rows, each in a block that the browser
  may skip while it is out of sight (`content-visibility`). A line of more
  than 2,000 characters shows its start and a button for the rest.
- **A line with many parts** is drawn into one new element. Added one by one
  to an element that is already on the page, or that gets its direction
  later, 100,000 parts took 10 seconds, and now 0.3.
- **The place in the code** is what stands at the top edge, and it stays
  there whatever changes the size: another width, columns, full screen, more
  lines, another section. The page does that itself (`code-place.ts`), with
  the browser's own way switched off, so every browser does the same. The
  height of a block that isn't drawn is a guess, so a place far down counts
  only once the code in sight is drawn.
- **One column at first, two in full screen.** The panel, full screen and the
  lists of the other sections each remember their own choice while the page
  is open.
- **Size:** four tenths of the width at first, from a quarter up to three
  quarters, by dragging or with the arrow keys. In a window under 880 pixels
  wide the panel is below the map.

### Consequences

**Known limits:** code has no colors yet. A piece that was itself renamed or
moved is a removed and an added one, which the panel doesn't put next to each
other; it says so. A use the change removed between two pieces that are both
still there is not in the Walkthrough, so it is in no list; its deleted line
is in the code. The browser's search finds only lines that are open. In a low
window all of the panel scrolls, its buttons too. In very long code with many
wrapped lines, the End key can need a second press. With more than 20,000
lines open, another number of columns takes up to 0.4 seconds; so does
opening one line with 100,000 hidden characters, and a set-aside diff of 6 MB
takes a quarter of a second. Which characters count as hidden comes from the
browser's own Unicode tables, so an older browser can miss one that is newer
than it is. A character that couldn't be read is shown as �, so two lines
that differ only there look the same; the page says so.
