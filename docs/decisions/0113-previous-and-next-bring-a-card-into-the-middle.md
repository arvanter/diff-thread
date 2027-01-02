# "Previous" and "Next" bring a card into the middle

- **Status:** Accepted
- **Date:** 2026-12-30 (DT-067).
- Supersedes part of [0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md): "Previous" and "Next" slide the map until the card is in its middle area, also when it was in sight
- Supersedes part of [0094 Following a path](0094-following-a-path.md): "Previous" and "Next" move the map also when the card is in sight, but outside the middle area
- Partly superseded by [0122 One button marks and goes on](0122-one-button-marks-and-goes-on.md): "Next" leads to the next card without a mark, and the two stand above the map too

## Context and Problem Statement

**Why:** the map moved only when the next card was out of sight, and then only
until it was just in sight. Going through the reading order, the card in
question was often at the very edge of the map, with nothing to be seen of what
it is linked with on that side.

## Considered Options

**Rejected:**

- each card in the exact middle: the map then moves at almost every step;
- the middle third of the map as the area: on the largest change of this repo
  the map moves at 27 of 100 steps, against 17 with the middle half. With 60 %
  it is 15, but cards then stand nearer to the edge;
- all of the card in the area, and not only its middle: on a small map that is
  the exact middle again for most cards;
- the same for links, "Back" and the reading order: there the reviewer picks
  a place that is often in sight already, and the map would move under the eyes.

## Decision Outcome

**Decision:** "Previous" and "Next" bring a card into the middle half of the map,
across and down. A card is there when its middle is in that area and all of it
is in sight with 24 pixels to spare. Then nothing moves. Else the map slides the
shortest way, at the zoom it has, so the card comes to stand on the side it came
from. While its box is closed, the same holds for its file.

- **Everything else that opens code** still moves the map only when the
  card is not all in sight.
- **A card that is larger than the map** comes with its beginning in sight.
- **When the code panel closes,** nothing moves, also when the card is out of
  sight.

### Consequences

**Known limits:** with all boxes open the map moves at 58 of 100 steps, because
the cards of one story are far apart. That was counted over the 278 steps of the
reading order of the largest change, at 1440 × 900 with the code open.
