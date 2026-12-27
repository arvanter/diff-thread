# Three maps are drawn to choose from, and lines may share their start

- **Status:** Accepted
- **Date:** 2026-12-26 (DT-054).
- Supersedes part of [0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md): the lines of the best three are drawn and not of the best five, and two lines without a free way may share their first 36 pixels where the edge of a box is full

## Context and Problem Statement

**Why:** building the boxes of files showed that two rules of
[0098 The map, laid out by what uses
what](0098-the-map-laid-out-by-what-uses-what.md) don't hold as they were written.

- **Time:** the lines of the best five maps were to be drawn, to choose the
  best one. In the page's own code that made the largest change of this repo
  take 135 milliseconds the first time in a new program, and it is to stay
  under 100.
- **Room:** no line was to run on top of another. But the edge of a box has
  only so many places where a line can meet it. When a box has more lines
  than that, two of them have to begin at one place.

## Considered Options

**Rejected:**

- five drawn maps: the largest change and an older one of this repo came out
  the same with three, down to every point of a line;
- the best one only, by the guess: it was the best one in both of those
  changes too, but the guess takes lines as straight, and drawn lines go
  around boxes;
- a limit in time: the same change could then get another map on a slower
  computer.

What else was weighed for lines at a full edge is not recorded.

## Decision Outcome

**Decision:** two rules of the boxes of files change.

- **Places:** the three maps with the lowest cost and guess together get their
  lines drawn, and the cheapest of the three as drawn stays. The guess counts
  the straight lines that cross and the boxes they pass. How the maps before
  that are found stays: 20 fixed starting orders, made better by swapping and
  moving boxes.
- **Lines:** where the edge of a box that faces the other box has no place
  left, two lines without a free way may share their first 36 pixels, which
  is the straight run at a box. After that they part. Everywhere else a line
  still never runs on top of another.

The numbers are in the [design](../designs/DS-001-map-layout.md), "Lines"
and "The numbers". With three drawn maps the largest change takes 93
milliseconds the first time.

### Consequences

**Known limits:** on some change the fourth or fifth map could have had the
best lines, and isn't found now. Two of the three can be one map and its
mirror image. From about 30 linked boxes on there can be fewer than three to
draw, and at 60 only one, because the limit for swaps and moves ends before
more are found. No real change that was tried has more than nine boxes, or a
line without a free way, so shared starts were only seen on made-up maps. The
time was measured on one computer, the middle one of five runs, and no test
asks for it.
