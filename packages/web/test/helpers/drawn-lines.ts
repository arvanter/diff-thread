import type { Box } from '../../src/map/layout.js';

type Place = Pick<Box, 'x' | 'y'>;

export interface LineOfPlaces {
  /** The numbers of its two boxes. */
  ends: readonly [number, number];
  points: readonly Place[];
}

/** The numbers of two lines, or of a line and a box. */
export type Found = readonly [number, number];

interface Piece {
  from: Place;
  to: Place;
}

const piecesOf = ({ points }: LineOfPlaces): Piece[] =>
  points.slice(1).flatMap((to, i) => {
    const from = points[i];

    return from === undefined ? [] : [{ from, to }];
  });

/** On which side of a piece a place is: -1, 0 or 1. */
const sideOf = ({ from, to }: Piece, { x, y }: Place): number =>
  Math.sign((to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x));

/** How far two pieces run beside each other, or below 0 how far they are apart. */
function shared(one: Piece, other: Piece, along: 'x' | 'y'): number {
  const [a, b] = [one.from[along], one.to[along]];
  const [c, d] = [other.from[along], other.to[along]];

  return Math.min(Math.max(a, b), Math.max(c, d)) - Math.max(Math.min(a, b), Math.min(c, d));
}

const isBetween = (one: Piece, other: Piece): boolean =>
  sideOf(one, other.from) * sideOf(one, other.to) <= 0;

const doMeet = (one: Piece, other: Piece): boolean =>
  shared(one, other, 'x') >= 0 &&
  shared(one, other, 'y') >= 0 &&
  isBetween(one, other) &&
  isBetween(other, one);

const doLieOnTop = (one: Piece, other: Piece): boolean =>
  doMeet(one, other) &&
  sideOf(one, other.from) === 0 &&
  sideOf(one, other.to) === 0 &&
  Math.max(shared(one, other, 'x'), shared(one, other, 'y')) > 0;

function pairsWith(
  lines: readonly LineOfPlaces[],
  isFound: (one: LineOfPlaces, other: LineOfPlaces) => boolean,
): Found[] {
  return lines.flatMap((one, i) =>
    lines.flatMap((other, j): Found[] => (j > i && isFound(one, other) ? [[i, j]] : [])),
  );
}

const haveSome =
  (isFound: (one: Piece, other: Piece) => boolean) =>
  (one: LineOfPlaces, other: LineOfPlaces): boolean =>
    piecesOf(one).some((piece) => piecesOf(other).some((second) => isFound(piece, second)));

const doShareBox = (one: LineOfPlaces, other: LineOfPlaces): boolean =>
  one.ends.some((box) => other.ends.includes(box));

/** Also where they only touch. Two lines at the same box don't count. */
export function crossingPairs(lines: readonly LineOfPlaces[]): Found[] {
  return pairsWith(lines, (one, other) => !doShareBox(one, other) && haveSome(doMeet)(one, other));
}

/** The places where a level piece of one line and an upright piece of another meet. */
export function crossingPlaces(lines: readonly LineOfPlaces[]): Place[] {
  const pieces = lines.flatMap((line, number) =>
    piecesOf(line).map((piece) => ({ ...piece, number })),
  );
  const level = pieces.filter(({ from, to }) => from.y === to.y);
  const upright = pieces.filter(({ from, to }) => from.x === to.x);
  const found = level.flatMap((one) =>
    upright
      .filter((other) => other.number !== one.number && doMeet(one, other))
      .map((other) => ({ x: other.from.x, y: one.from.y })),
  );

  return found.filter(
    ({ x, y }, i) => found.findIndex((place) => place.x === x && place.y === y) === i,
  );
}

/** Pairs of lines that run in the same place, for more than a point. */
export function linesOnTop(lines: readonly LineOfPlaces[]): Found[] {
  return pairsWith(lines, haveSome(doLieOnTop));
}

const doOverlap = (one: Box, other: Box): boolean =>
  one.x < other.x + other.width &&
  other.x < one.x + one.width &&
  one.y < other.y + other.height &&
  other.y < one.y + one.height;

/** Pairs of boxes; those that only touch don't count. */
export function overlappingBoxes(boxes: readonly Box[]): Found[] {
  return boxes.flatMap((one, i) =>
    boxes.flatMap((other, j): Found[] => (j > i && doOverlap(one, other) ? [[i, j]] : [])),
  );
}

function runsBehind(piece: Piece, { x, y, width, height }: Box): boolean {
  const { from, to } = piece;
  const [right, bottom] = [x + width, y + height];
  const sides = [
    { x, y },
    { x: right, y },
    { x, y: bottom },
    { x: right, y: bottom },
  ].map((corner) => sideOf(piece, corner));

  return (
    Math.min(from.x, to.x) < right &&
    Math.max(from.x, to.x) > x &&
    Math.min(from.y, to.y) < bottom &&
    Math.max(from.y, to.y) > y &&
    Math.min(...sides) < 0 &&
    Math.max(...sides) > 0
  );
}

/** Pairs of a line and a box that it runs behind, also one of its own. */
export function linesBehindBoxes(lines: readonly LineOfPlaces[], boxes: readonly Box[]): Found[] {
  return lines.flatMap((line, i) =>
    boxes.flatMap((box, j): Found[] =>
      piecesOf(line).some((piece) => runsBehind(piece, box)) ? [[i, j]] : [],
    ),
  );
}
