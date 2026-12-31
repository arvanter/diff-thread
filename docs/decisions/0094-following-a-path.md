# Following a path

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-032).
- Supersedes part of [0092 The map of the stories](0092-the-map-of-the-stories.md): while the reviewer follows a path, every link on it is drawn, also one that otherwise needs the button or goes through code without a card
- Supersedes part of [0093 The code panel](0093-the-code-panel.md): a link's hidden lines open around each of its places whatever the length of the code, the focus also goes to a link's place or a circle's title, and a line of the map or a circle opens the panel too
- Partly superseded by [0097 The map by folder](0097-the-map-by-folder.md): by folder, the links from one folder to another can be followed too, and the lit line of a link between two cards opens it
- Partly superseded by [0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md): a pick lights what is linked directly in full and what is further on softer, a story lights its own code only, a file or a box of files can be picked, every line lists the links it stands for, and a circle is written out above the map and on detailed cards with room for it
- Partly superseded by [0113 "Previous" and "Next" bring a card into the middle](0113-previous-and-next-bring-a-card-into-the-middle.md): "Previous" and "Next" move the map also when the card is in sight, but outside the middle area

## Context and Problem Statement

**Why:** a reviewer wants to see what a story or a piece of code leads to,
what leads to it, and the exact line behind each link. The
[DS-001 design](../designs/DS-001-web-ui-for-understanding-a-change.md)
asks for the full path at once (R6, D4), with the rest dimmed, and for a
circle that can be followed by itself (R9). It left open how far a path
goes, what is said about what it misses, and what a press on a line does.

## Considered Options

**Rejected:**

- only the direct neighbors of a card: the design asks for the full path,
  and the panel's lists hold the neighbors already;
- walking up and down in turn from every piece: any two pieces that use the
  same helper would then be on one path;
- lighting every bit of unchanged code that is reached: it also leads away
  from the change;
- moving or zooming the map so that all of a path is in sight: the reviewer
  chose the place and the zoom;
- a second list of links for the map: the panel's lists and the map could
  then say different things about one use.

## Decision Outcome

**Decision:** one thing at a time is followed: a story, a piece of code, a
link or a circle. The map lights its path and dims the rest, and the panel
shows the code that belongs to it.

- **What is on a path:** for a piece of code all that uses it, directly or
  through other code, and all that it uses in the same way; never what else
  those use on the other side. For a story all its cards and all that they
  lead to, but not what leads to them. For a link its two ends, and where an
  end is unchanged code, the changed code behind it. For a circle its own
  pieces and links.
- **Unchanged code** is on a path only on the way to changed code, as a card
  of the story, or when it is what was picked. Generated, moved and other
  set-aside code did change, so a path can end there.
- **One list of links** (`model/code-links.ts`, `model/connections.ts`) is
  behind the panel's lists and the paths. The map's lines come from the
  reading order, and each is looked up in that list when it is pressed or on a
  path; a test on every fixture holds the two together. A link holds each of
  its places once, new code first. One without a place, from a template or
  styles file that components share, is an old one when either end is gone.
- **What is picked** goes with the code: opening code by a card, a list, a
  button or Back lights the path of that code. Closing the panel, another
  section, and opening or closing a story change nothing. Escape on the map,
  a press on an empty part of it, "Clear the path" and "Show only" let it go.
  The map moves only to bring the card of the open code into sight, and when
  "Path" opens a closed story, whose title then stays where it is.
- **A link** opens the code that uses the other, at the exact characters,
  with a label below the line that says how it is used and whether that line
  changed. With several places all are marked and never hidden, and two
  buttons go through them. A link is picked by its line on the map or by its
  line numbers in a list.
- **Lines that a path adds** can't be pressed: many stand for several links,
  or for none, and which ones do can't be seen. The panel's lists have each
  link.
- **Which card a line goes to,** when code has a card in more than one story:
  the one in the same story as the other end. When no story has both, an open
  story goes before a closed one, and then the lowest story number.
- **A circle** is written out on the card where it closes, one name per line,
  on compact cards too. Its chip opens the circle in the panel: per step the
  first line in the new code that calls or uses the next piece, since a use as
  a type alone makes no circle. A name that is too long for the card loses its
  start, and keeps the method that tells it from others of its class. When several circles close at one card, it has
  one chip and the panel goes through them.
- **Not by color alone:** what is on a path has a frame, a circle has a double
  one and lines with long dashes, and each card on a path says so to a screen
  reader. A line of text above the map says what is followed and how much is on
  it.
- **It never says that a path is complete.** The text says where a path may go
  on: at code with a gap, and at code where not all links were loaded. That
  includes unchanged code from which the analysis didn't go on in the
  direction of the path, such as code that is only used as a type. The legend
  adds that gaps of unchanged code aren't known. A link between two changed
  pieces and a circle hold no more than their own code, so nothing is said of
  them.

### Consequences

**Known limits:** on a small change, or for its busiest piece, most of the map
is lit. A path can go over links that only the old code had and links that
only the new code has, which no version had together; the text counts the old
ones. A use the change took out while both ends stayed is not in the
Walkthrough, so it is on no path. A piece that was itself renamed or moved is
two pieces, and a path doesn't go from one to the other. The links of a
template that several components share say only which of their members it
uses, not which component each use is for. So a path that comes to the
template from one component also goes on to the members of the others. On a
card, a circle of more than six names leaves out the middle, and after two
circles the rest are only counted; the panel has them whole. There is room
above the map for the text of an ordinary path. One with a very long name, or
in a window narrower than about 550 pixels, can take a line more, and then the
map moves down.
