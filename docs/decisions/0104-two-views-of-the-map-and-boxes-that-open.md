# Two views of the map, and boxes that open

- **Status:** Accepted
- **Date:** 2026-12-27 (EP-002).
- Supersedes part of [0095 Reviewed marks and opening the editor](0095-reviewed-marks-and-opening-the-editor.md): a card and an opened file on the map have a check box that marks them, in place of a sign that only shows the mark, and the count of the marks stands in the bar from the start
- Supersedes part of [0097 The map by folder](0097-the-map-by-folder.md): the map by folder goes, before the second view of the new map is built
- Supersedes part of [0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md): every change opens as boxes of files, a small one with every box opened, a box opens in its place or in a view of its own with two buttons on it, Focus opens only a card, what counts as small, and the switch has two choices
- Partly superseded by [0110 A box that opens keeps its title in place](0110-a-box-that-opens-keeps-its-title-in-place.md): what stays where it is in the window when a box opens or closes in its place
- Partly superseded by [0112 Which boxes start open is asked in the real window](0112-which-boxes-start-open-is-asked-in-the-real-window.md): whether every box starts open is asked in the reviewer's own window and not in a fixed room
- Partly superseded by [0119 One square for each symbol on a closed file](0119-one-square-for-each-symbol-on-a-closed-file.md): a closed file shows its marks as one square for each changed card, in place of a tick and a count
- Partly superseded by [0122 One button marks and goes on](0122-one-button-marks-and-goes-on.md): going on opens and closes no box

## Context and Problem Statement

**Why:** the map with boxes of files showed files, but no cards. To see a
card, mark it or go on to the next, the reviewer had to leave the map for a
view with one group. A small change opened with every card, so it looked
different from a big one. On 2026-12-27 Jj asked for "a level of the boxes of
files where we expand each file so we can navigate each card", and for marks
on the map itself. Two rounds on a page to press followed, with two changes
of this repo and three of repo A. In the first, the view with every card was
slow to move on the largest change while something was picked.

## Considered Options

**Rejected:**

- every file opened at once on a change of any size: the largest one fits at
  29 % then, and nothing on it can be read;
- only a view of its own for a box: the reviewer leaves the map each time;
- only boxes that open in their place: the others have to make room, and on
  the largest change most of the map is then out of sight;
- a small change that opens with every card, as in
  [0098](0098-the-map-laid-out-by-what-uses-what.md): with detailed cards
  the change with 19 cards fits at 50 % there, and at 64 % as opened boxes,
  and small and big changes would look different;
- opened boxes without lines between their files: they fit larger, and one
  more change of the five would count as small, but how the files hang
  together would be gone;
- the map by folder as a third choice: Jj doesn't need it beside these two;
- a round button to mark a card: a ring means a warning;
- a box in its own view with its name in a strip above it and the way back at
  the left: title and button were no longer where they had been on the box;
- boxes and views that change at once: Jj found the jumps disorienting to
  follow;
- an opened box that slides into sight: the button that was pressed would move,
  and Jj wants it to stay in place;
- all lines in one shape, or telling the browser that the map will move, to
  make it faster: both were slower.

## Decision Outcome

**Decision:** the map has two views, each compact or detailed. "Files" has the
boxes of files, and "Symbols" has every card. Every change opens with "Files".
The [design](../designs/DS-001-map-layout.md) has the pictures, the rules and
the numbers.

- **A box has two buttons.** One opens it in its place, and closes it again.
  The other opens it in a view of its own, with the linked groups beside it.
  Either way its files show their cards, with lines between the files, placed
  by the rules of the map.
- **When a box opens in its place,** the others make room, but each stays in
  its column, above and below the same boxes. The button that was pressed never
  moves, and the map doesn't slide, also when part of the box is out of sight
  then. The map depends only on which boxes are open.
- **What is small:** a change whose map fits at 60 % or more in the fixed
  room of 1390 × 631 pixels with every box opened, compact and with all
  lines. It starts with every box opened, and any other with every box
  closed.
- **Nothing jumps:** what is pressed stays where it is in the window as far as
  the map allows, nothing around the map moves its frame, and what has to move
  is seen moving, in about a third of a second. Title and button of a box stay
  at the same corners in its own view. The zoom changes only for a box in its
  own view and, when it is below 60 %, for a switch of the view: then it goes
  to 60 %, or to that at which the whole map fits. With less motion set in the
  system everything is at its new place at once.
- **The one exception to "nothing jumps":** when the code panel would cover
  what was pressed, the map slides until that is in sight.
- **When the cards change between compact and detailed,** what is picked stays
  in place, and without a pick what is nearest to the middle of the window.
- **The button for lines behind boxes** stands on the map, in its lower left
  corner, so that it adds no row of tools.
- **"Next card"** opens the box of the card it goes to, when that is closed,
  and closes it again when it goes on. A box that the reviewer opened stays
  open.
- **Focus** is a button for a card only, and opens the card with all that it
  is directly linked with.
- **A pick** looks the same in both views and in a box's own view.
- **Marks:** a square check box on each card of changed code, and on each
  opened file for all its changed cards. Unchanged code has none and isn't
  counted. The bar has the count from the start, as "0 of 278 reviewed".
- **Speed:** lines that are equally faint get their strength together, as one
  layer, and nothing is drawn again while the map moves. On the largest
  change, 95 of 100 pictures have to come within 20 milliseconds.
- **The map by folder goes,** and requirement R16 with it, right before
  "Symbols" is built. The map by story goes later, when the new map can do all
  that it does.

**On 2026-12-27, when this was decided, the page didn't work this way yet.**
Until the stories of
[DT-053 (#104)](https://github.com/arvanter/diff-thread/issues/104) are
built, the older records describe it. Since DT-066 every change opens with
"Files". The map by story is reached from the overview only, and nothing leads
to the map by folder; its code goes with
[DT-058 (#109)](https://github.com/arvanter/diff-thread/issues/109).

### Consequences

**Known limits:**

- With detailed cards the largest boxes are too small to read in their own
  view: four of the nine on the largest change fit at 54 to 58 %. They start
  at 60 %, and the reviewer drags to see the rest.
- With one box opened in its place the largest change fits at 46 to 56 %, so
  part of the map is out of sight.
- A box that opens is up to four times as wide, and its button stays in place.
  So on the largest change about 60 % of it is in sight in the middle case, and
  17 % in the worst one. The reviewer drags, scrolls or presses "Whole map" for
  the rest.
- Lines fade out and in while boxes move, because they take other ways
  afterwards.
- The speed was measured in Chrome on one computer only.
