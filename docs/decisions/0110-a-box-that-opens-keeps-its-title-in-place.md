# A box that opens keeps its title in place

- **Status:** Accepted
- **Date:** 2026-12-28 (DT-056).
- Supersedes part of [0104 Two views of the map, and boxes that open](0104-two-views-of-the-map-and-boxes-that-open.md): what stays where it is in the window when a box opens or closes in its place

## Context and Problem Statement

**Why:** by [0104](0104-two-views-of-the-map-and-boxes-that-open.md) the button
that opens a box never moved in the window. It is on the upper right corner of
the box, and an opened box is up to four times as wide. So the box grew to the
left, and it and all that stood left of it jumped, on the largest change of this
repo by up to about 700 pixels. Jj tried it on 2026-12-28: "the minus/close
button is centered on screen and the whole screen jumps to a new position. I
think when opening and closing the view should stay where it is, and allow the
close to move beyond the view port."

## Considered Options

**Rejected:**

- the button stays, as before: it is right under the mouse to close the box
  again, but the rest of the map jumps;
- the map slides after the button, or until all of the box is in sight: that
  is a jump too.

## Decision Outcome

**Decision:** when a box opens or closes, its upper left corner, where its title
is, stays exactly where it is in the window, at the same zoom. The box grows and
shrinks to the right and down. The button goes with the corner of the box, also
out of the window, and the map doesn't slide after it, for the keyboard either.
Closing a box that was just opened gives back exactly the view from before.

- **When nothing of the name in the title is in sight,** the button stays
  instead, if that is in sight. So a box that is closed from its far end doesn't
  vanish. When neither is in sight, the map slides as little as it takes to show
  what has the focus of the keyboard.
- **After Enter on a picked file in a closed box** that file stays, and the box
  opens around it.

### Consequences

**Known limits:**

- To close a box with the mouse, the reviewer may have to drag the map to the
  button first. Enter closes it too, while the button has the focus, which not
  every browser gives it on a click. On the largest change of this repo the
  button of three of nine boxes is out of the window after opening, compact and
  1,440 pixels wide, and of seven with detailed cards.
- The focus of the keyboard can be on a button that is out of the window, until
  the next key moves it.
- Of a box near the right edge little is in sight once it is open: at 1,440
  pixels 28 % in the worst case, and 10 % with detailed cards. In the middle case
  it is 52 % and 60 %. With the button in place it was 54 % and 47 %, measured the
  same way.
- After Enter on a file, closing the box keeps its title in place, and not the
  file. So that doesn't always give back the view from before.
- If a box were narrower open than closed, and was opened with its name out of
  sight, closing it could keep the title where opening kept the button, and not
  give back the view from before. None of the boxes measured for this gets
  narrower.
