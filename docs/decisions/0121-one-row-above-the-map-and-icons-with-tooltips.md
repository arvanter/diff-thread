# One row above the map, and icons with tooltips

- **Status:** Accepted
- **Date:** 2026-12-31 (DT-066).
- Supersedes part of [0100 The design system](0100-the-design-system.md): some buttons have only an icon, with a tooltip

## Context and Problem Statement

**Why:** above the boxes of files stood a heading, a row of tools and a row that
says what is picked. With the buttons for going on it would have been one row
more, and the map is what the reviewer came for. In the head of the code panel
up to ten buttons with words took a third of a small window.

## Considered Options

**Rejected:**

- icons for everything: "Next", "View" and "Whole file" are quicker to read than
  to guess;
- two rows, one for the tools and one for the pick: the map gets 44 pixels less;
- the button for going on at the top of the code panel: it moves with the length
  of the name above it;
- the tooltip of the browser (`title`): the keyboard never shows it, and it
  comes late;
- cutting off numbers or buttons in a narrow window: only a name may be cut off.

## Decision Outcome

**Decision:** above the boxes of files stands one row: going on, what is picked
with its two counts, how much is reviewed, "View", and the button for the code
panel. "View" opens a small panel with compact or detailed cards, the theme of
the page and the shimmer. In a window under 880 pixels the row becomes two.

- **Only an icon** has a button that is well known or used often: the arrows,
  closing, full screen, the reading order, the editor, one or two columns, the
  code panel.
- **Each of those has a tooltip** of the page's own. It comes when the pointer
  rests on the button and at once for the keyboard, never covers its button,
  goes with Escape, and says the words that a screen reader hears.
- **Nothing in the row moves** but the name and the two counts.

### Consequences

**Known limits:** the older maps, by story and by folder, keep their rows of
buttons with words until they go.
