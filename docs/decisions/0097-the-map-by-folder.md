# The map by folder

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-034).
- Supersedes part of [0092 The map of the stories](0092-the-map-of-the-stories.md): the map can also be grouped by folder, with one card for each piece of code, no tags, and counted lines between the folders in place of the reading order
- Supersedes part of [0094 Following a path](0094-following-a-path.md): by folder, the links from one folder to another can be followed too, and the lit line of a link between two cards opens it
- Partly superseded by [0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md): it is a choice beside the map by what uses what and not beside the map by story, a pick there lights what is further on softer, a line that stands for more than one link lists them, and going to a story stays by folder
- Partly superseded by [0104 Two views of the map, and boxes that open](0104-two-views-of-the-map-and-boxes-that-open.md): the map by folder goes, before the second view of the new map is built

## Context and Problem Statement

**Why:** the stories say how a change works, not which parts of the
repository it ties together. The
[DS-001 design](../designs/DS-001-web-ui-for-understanding-a-change.md)
asks for the same map by folder, with the links between folders and a way
to go up or down a level (R16). A module is a folder there (D6). It left
open what a level is, what a line between two folders stands for, and what
happens to what the reviewer chose.

## Considered Options

**Rejected:**

- folders inside folders in one drawing: with three or four levels most of
  the map is frames, and a line then crosses several;
- a level counted from the top of the repository: the first levels would
  have all the code in one box, as in `packages/core/src`;
- the number of links written on the line: the lines cross, so numbers can
  hide each other, and neither the keyboard nor a screen reader gets there;
- a line for each link between two cards from the start: that is the tangle
  the map by story avoids too;
- links through unchanged code without a card in the count: a link would
  then stand for a way through code that is not on the map;
- the reading order drawn between folders: it says in which order to read,
  and not what uses what.

## Decision Outcome

**Decision:** "By folder" shows the cards of the map in other boxes, one
for each folder, at one level at a time. What can be done with a card stays
the same.

- **Cards:** one for each piece of code that has a card by story, changed or
  not. Unchanged code that several stories pass has one card here, and the
  open code, the focus and a path find it from any of them. There are no
  tags. Code is in the folder of the file it is in now, and removed code in
  the folder it was in.
- **A level** is a number of folders below the one that all the cards share.
  A file higher up is in the box of its own folder. While folders inside that
  one have boxes too, it says "files directly in". The rows of links
  to it say so too, and so does the line above the map about what is
  followed. The last level has every file in its own folder. Of
  levels with the same cards in each box only the deepest is there, as its
  paths say more: each press on "Level up" or "Level down" changes something,
  and the first level can start further down than right below the shared
  folder.
- **Order and place:** folders by path, one part after the other, so that a
  folder comes before those inside it. In a folder the cards are by file and
  then in the order of the stories, in a grid. Boxes stand next to each other
  as far as the room of three closed ones goes, open or not, with room
  between them for the lines.
- **Links between folders:** under its name a folder has a row for each folder
  it uses, with the number of links: "Uses src/lib: 2 links". They are the
  links of the list behind the panel and the paths, between two pieces of code
  with a card, each two pieces once for each direction. When the old code
  alone had all of them, the row says so. A line goes from the row to the other
  folder, behind the boxes: by the sides that face each other, or along the
  left of two that stand above each other, where the way up is nearer than the
  way down.
- **Following a row** or its line lights those links and no others. Between
  open folders each has a line of its own between two cards, and since that
  always stands for one link, a press on it opens its code. Between closed
  folders the counted line itself lights up. Other lit lines, to or from one
  closed folder or through code without a card, open nothing: they can stand
  for more than one link.
- **What the reviewer chose:** the kind of cards, "Show only" and what is
  followed are one choice for both maps. The open boxes and the place on the
  screen are kept for each map, and for each level. Above 20 changed pieces
  every folder starts closed, as stories do.
- **Going to a story,** from the overview, turns back to the map by story.
  Going to code stays by folder.
- **It says what it covers:** the change and the code near it, and not the
  whole repository. That is in the legend, and above the map while nothing is
  picked. The legend also says which links are missing: those the change
  removed, unless the code at one end was removed too, and uses in unchanged
  code around the change.

### Consequences

**Known limits:** two folders without a line between them can still use each
other, through code without a card or in code that didn't change. The links
inside a folder are drawn only on a path. A line to a folder further on goes
behind the boxes between them; the row it starts at says where it leads. A
folder is not always a module: a barrel file, a package name and a path alias
count for nothing here. With many folders the map is long, and "Level up" is
the way to a shorter one. A character in a folder's name that a browser
doesn't know yet, such as a new emoji, is written out there: the title can
take a line more than in another browser, and the boxes below it move down.
