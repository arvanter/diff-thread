# Which boxes start open is asked in the real window

- **Status:** Accepted
- **Date:** 2026-12-30 (DT-067).
- Supersedes part of [0104 Two views of the map, and boxes that open](0104-two-views-of-the-map-and-boxes-that-open.md): whether every box starts open is asked in the reviewer's own window and not in a fixed room
- Supersedes part of [0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md): the room of the map is measured in the browser once, for which boxes start open

## Context and Problem Statement

**Why:** a change counted as small, and started with every box open, when it
could be read in a fixed room of 1390 × 631 pixels. In a smaller window such a
change opened at 19 to 44 % of its size, where nothing can be read, and in a
larger one a change that would have fitted started closed.

## Considered Options

**Rejected:**

- the fixed room for every window, as before;
- asking again whenever the size of the window changes: boxes would open and
  close by themselves while the reviewer works. Jj, 2026-12-28: "Lets start with
  A for now and can look at B when we get feedback", where A was to ask once;
- a map whose places depend on the window too: two reviewers of the same
  change would see different maps.

## Decision Outcome

**Decision:** when the map with boxes is first shown, the page measures its room
once, without the code panel. When all cards can be read there with every box
open, compact and at 60 % or more, every box starts open, and else every box
starts closed. Another size of the window later changes nothing.

**Where boxes and lines stand still doesn't depend on the window.** They are
found for the fixed room of
[0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md),
so the same set of open boxes gives the same map everywhere.

### Consequences

**Known limits:**

- The same change can start open for one reviewer and closed for another.
- Who opens the page in a small window and then makes it larger opens the
  boxes by hand, or loads the page again.
- In a window up to 759 pixels wide, the same change can start open one time and
  closed another: the bar above the map can have become higher by then, and that
  takes room from the map.
- Compact cards count, also when "Detailed" was chosen on another map before.
  Boxes can then start open with cards that are too small to read.
- The map is drawn one step later the first time, because its room has to be
  measured before.
