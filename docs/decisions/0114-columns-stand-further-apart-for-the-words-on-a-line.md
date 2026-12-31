# Columns stand further apart for the words on a line

- **Status:** Accepted
- **Date:** 2026-12-30 (DT-067).

## Context and Problem Statement

**Why:** "referenced by 4" is 131 pixels wide where "4 use it" was 73, and
between two files of an opened box there are 84. With the rule for the old words,
94 of the 833 lines that can be lit on the largest change of this repo with all
boxes open would have had no words, against 4 before.

## Considered Options

**Rejected:**

- words that are cut off, with the full text on hover: this was chosen first, and
  Jj then asked: "In cases where the paths are truncated, could we extend the
  space between the items instead?";
- more room between all boxes and files: with 144 pixels between all boxes the
  search finds another arrangement, with more crossings than the design allows,
  and 132 between all files makes every opened box wider and does nothing for the
  lines between boxes;
- room that comes only with a pick: boxes would move at each pick;
- smaller letters or two rows alone: 48 to 89 of those lines stay without words.

## Decision Outcome

**Decision:** words on a line are never cut off. When they find no place as
before, they may stand in two rows, and in smaller letters where that isn't
enough. Where a line that runs straight between two columns is too short even
for that, all that stands further to the right moves on by what is missing. That
room is there from the start, for the longest words that any pick puts on the
line, and only there. The arrangement, the ways of the lines and all heights stay
as they were. The numbers are in the
[design of the map](../designs/DS-001-map-layout.md), "The numbers".

### Consequences

**Known limits:**

- The closed map of the largest change is 1,716 pixels wide in place of 1,680,
  and with detailed cards 2,016 in place of 1,956. An opened box gets up to 5 %
  wider.
- Of about 26,000 lit lines on that change, over all picks, 22 still have no
  words, because those of their neighbors take the room. The legend says so, and
  a press on such a line lists its links.
- Where boxes stand now follows from how wide the words are. So a change of these
  words can move boxes.
