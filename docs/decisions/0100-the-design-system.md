# The design system

- **Status:** Accepted
- **Date:** 2026-12-26 (DT-046).
- Supersedes part of [0092 The map of the stories](0092-the-map-of-the-stories.md): compact or detailed is chosen with one switch, in place of two buttons
- Partly superseded by [0111 Links are called "referenced by" and "references"](0111-links-are-called-referenced-by-and-references.md): the words for the two directions on a line are "referenced by" and "references"
- Partly superseded by [0121 One row above the map, and icons with tooltips](0121-one-row-above-the-map-and-icons-with-tooltips.md): some buttons have only an icon, with a tooltip

## Context and Problem Statement

**Why:** the page's look grew ticket by ticket. Its styles had ten sizes of
text, 29 lengths in paddings, gaps and margins, and twelve corners. Low
buttons had four looks, some things that can be pressed showed
nothing under the mouse, and the frames of cards and buttons had less than
2 to 1 against what is behind them. The new map
([0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md))
needs more colors and strengths, so without shared values each of its
stories would have added its own.

## Considered Options

**Rejected:**

- an icon font or a package of components: each would be a new dependency.
  The page keeps its system fonts and neutral colors, and the two web fonts
  of the mockup go on waiting
  ([0067 Page tools on Node 20](0067-page-tools-on-node-20.md));
- every line at 3 to 1 or more, also those that only separate two parts, and
  what is dimmed: the page gets busier, and dimmed things could only be told
  by their words;
- blue on everything that is on: blue then no longer means "the next step";
- 13 pixels for the words on buttons, which saves a size of text: they
  stay at 14, as today;
- for what is picked, a thick dark frame alone, or a steady dark glow: a
  blue glow with a light that passes over it was chosen from drawings;
- the focus as a second frame around a card: the frame seemed to shrink when
  the card was picked;
- the words "in" and "out" on files and cards: they took room from the names,
  and the page says "uses" everywhere else.

## Decision Outcome

**Decision:** the page has one short list of named values, one set of shared
components and written rules. They are in the
[design system](../designs/design-system.md), with pictures and every
measured contrast. That file says what each value is for. A change to a
value is made there, and needs no new record.

- **What is on has the color of words, and blue on a button is only the next
  step** that a view asks for.
- **Words have at least 4.5 to 1, and frames, lines and marks that say
  something at least 3 to 1,** at every strength. What stays below that is
  listed there, with the reason.
- **Color never stands alone:** a shape, a word or a line says the same.
- **Compact or detailed** is one switch, as every choice where exactly one
  of a few things holds.
- **What is picked** on the new map has a thick blue frame, a soft blue glow,
  and a light that passes over it and its direct links in the direction of
  the use. The light can be switched off, and is never there with less
  motion or in high contrast colors. What can be picked and has a frame has
  it in the same place while it is held down, has the focus or is picked,
  and the focus of the keyboard adds a thin line inside it.
- **Lines say "4 use it" and "it uses 1".**
  [0097 The map by folder](0097-the-map-by-folder.md) turned down numbers on
  lines, because lines cross and a number is out of reach for the keyboard
  and a screen reader. Here only a line that is lit in full has them. They
  stand clear of the other lit lines or are left out, and the name of the
  line says the same.

**On 2026-12-26, when this was decided, the page had the values, but not the
rest.** [DT-045 (#94)](https://github.com/arvanter/diff-thread/issues/94)
brings the components and their states into the page, and
[DT-053 (#104)](https://github.com/arvanter/diff-thread/issues/104) builds
the new map with them.

### Consequences

**Known limits:** the contrasts were measured in Chromium, on trial styles
and drawings. Safari, Firefox, Windows and a screen reader weren't tried.
