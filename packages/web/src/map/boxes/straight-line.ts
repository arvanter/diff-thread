import type { Box } from '../layout.js';
import { pointOnEdge, spotsOn } from './box-edges.js';
import { isAcross, isForward, ofBox, STEP, STRAIGHT_STEPS, Way, type Point } from './lane-grid.js';

const STRAIGHT = STRAIGHT_STEPS * STEP;

/** Where the straight lines of a map meet its boxes so far, and their ways out of them. */
export type StraightEnds = { at: Point; way: Way }[];

function wayTowards(from: Box, to: Box): Way {
  if (to.x >= from.x + from.width + 2 * STRAIGHT) {
    return Way.right;
  }

  if (from.x >= to.x + to.width + 2 * STRAIGHT) {
    return Way.left;
  }

  return to.y > from.y ? Way.down : Way.up;
}

/**
 * Halfway between two places of the other lines: one that is free, then one in a
 * row or column where no straight line is, then the nearest to the middle.
 */
function takePoint(box: Box, way: Way, ends: StraightEnds): Point {
  const spots = spotsOn(isAcross(way) ? box.height : box.width, 0.5).map((spot) => {
    const at = pointOnEdge(box, way, spot.along);
    const beside = ends.filter(
      (end) => end.way === way && (isAcross(way) ? end.at.y === at.y : end.at.x === at.x),
    );
    const here = beside.filter((end) => end.at.x === at.x && end.at.y === at.y);

    return { ...spot, at, here: here.length, beside: beside.length };
  });
  const [first] = spots.sort(
    (one, other) =>
      one.here - other.here ||
      one.beside - other.beside ||
      one.stepsOff - other.stepsOff ||
      one.along - other.along,
  );
  const at = first?.at ?? pointOnEdge(box, way, 0);

  ends.push({ at, way });

  return at;
}

function straightOut({ x, y }: Point, way: Way, length: number): Point {
  const far = isForward(way) ? length : -length;

  return isAcross(way) ? { x: x + far, y } : { x, y: y + far };
}

/**
 * The points of a line that finds no free way. Two of them share a place at an
 * edge only when none is left there.
 */
export function straightLine(
  boxes: readonly Box[],
  [from, to]: readonly [number, number],
  ends: StraightEnds,
): Point[] {
  const [box, otherBox] = [ofBox(boxes, from), ofBox(boxes, to)];
  const [way, otherWay] = [wayTowards(box, otherBox), wayTowards(otherBox, box)];
  const [start, end] = [takePoint(box, way, ends), takePoint(otherBox, otherWay, ends)];
  const [along, aside] = isAcross(way) ? (['x', 'y'] as const) : (['y', 'x'] as const);

  if (start[aside] === end[aside]) {
    return [start, end];
  }

  const bendAfter = (length: number): [first: Point, last: Point] => [
    straightOut(start, way, length),
    straightOut(end, otherWay, length),
  ];
  const [first, last] = bendAfter(STRAIGHT);
  const isInLane = first[along] === last[along];

  return [start, ...(isInLane ? bendAfter(STRAIGHT + STEP / 2) : [first, last]), end];
}
