# One button marks and goes on

- **Status:** Accepted
- **Date:** 2026-12-31 (DT-066).
- Supersedes part of [0095 Reviewed marks and opening the editor](0095-reviewed-marks-and-opening-the-editor.md): the button that marks code is a check box "Reviewed", and a second one marks and goes on
- Supersedes part of [0104 Two views of the map, and boxes that open](0104-two-views-of-the-map-and-boxes-that-open.md): going on opens and closes no box
- Supersedes part of [0113 "Previous" and "Next" bring a card into the middle](0113-previous-and-next-bring-a-card-into-the-middle.md): "Next" leads to the next card without a mark, and the two stand above the map too

## Context and Problem Statement

**Why:** reviewing is the same two steps again and again: this one is done, show
me the next. That took two buttons in two places, and only worked with the code
panel open.

## Considered Options

**Rejected:**

- opening the box of the next card, and closing it again after: the whole map
  makes room at each step, and the reviewer loses the place;
- marking and going on as separate buttons only: two presses for what nearly
  always belongs together;
- always opening the code panel: who reads the code in an editor has the map
  get smaller at each step;
- the next card in reading order, marked or not: after a break the reviewer
  would have to go through all that is done already.

## Decision Outcome

**Decision:** "✓ Next" marks the card that is picked and picks the next one in
reading order that isn't marked. After the last one it goes on at the first. The
arrows beside it go to the card before or after, marked or not, and change no
mark, and their tooltips say which card that is. With nothing picked, or a box or
a file, it says "Start", on code that can't be marked "Next", without the tick,
and with nothing left "All reviewed".

- **No box opens or closes.** In a closed box the square of the card is picked.
- **"Start" opens the code panel** with the code of the first card. After that the
  panel stays as it is: an open one shows the code of the new card, a closed one
  stays closed.
- **The focus stays on the button.** A double click and a key that is held count
  as one press. Of more quick presses only the second is left out, so that going
  fast still goes on.
- **The same buttons stand in two places:** above the map, and at the bottom of
  the code panel, where they are in full screen too.

### Consequences

**Known limits:** a press by mistake marks a card. "Previous" leads back to it,
where its check box takes the mark away.
