# One square for each symbol on a closed file

- **Status:** Accepted
- **Date:** 2026-12-31 (DT-066).
- Supersedes part of [0104 Two views of the map, and boxes that open](0104-two-views-of-the-map-and-boxes-that-open.md): a closed file shows its marks as one square for each changed card, in place of a tick and a count

## Context and Problem Statement

**Why:** most boxes of a large change stay closed, so that is where a reviewer
looks for what is left. A count says how many cards are done, but not which,
and not whether one with a warning is still among the others.

## Considered Options

**Rejected:**

- a tick, or "✓ 4 of 7", in place of the number of cards: it changes its width
  with each mark, and says nothing about warnings;
- all squares below the name: a file with one card, as most have, gets higher
  for a single square;
- at most 30 squares, and a number for the rest: the largest file of the change
  that it was tried on has 28, so the rule would be there for no case that we
  know;
- a ring for what is reviewed: a ring means a warning.

## Decision Outcome

**Decision:** a closed file has one square for each changed or removed card, in
reading order. It is empty, or filled in green once the card is reviewed, and
has a dot when the card has a warning. Up to five stand beside the name, and
more in rows below it. Their number depends on the cards and never on the
marks, so a mark moves and resizes nothing. The square of the picked card has
the glow and the light, and its file only the thin blue frame.

### Consequences

**Known limits:** files with many changed cards are higher, so the largest
change fits a little smaller: at 71.1 % and not at 73.0 %, and with detailed
cards at 58.4 % and not at 67.3 %. A few more pairs of lines cross:
16 and not 13, and with detailed cards 15 and not 14.
