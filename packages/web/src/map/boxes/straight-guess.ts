import type { Box } from '../layout.js';
import type { BoxLink } from './arrangement-cost.js';
import { ofBox, type Point } from './lane-grid.js';

const COST = { crossing: 1, passedBox: 1 } as const;

type Ends = Pick<BoxLink, 'first' | 'second'>;

type Piece = readonly [from: Point, to: Point];

function middleOf({ x, y, width, height }: Box): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

/** -1 or 1, and 0 for a place in line with the piece. */
function sideOf([from, to]: Piece, { x, y }: Point): number {
  return Math.sign((to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x));
}

function isBetween(piece: Piece, [from, to]: Piece): boolean {
  return sideOf(piece, from) !== sideOf(piece, to);
}

function doShareBox(one: Ends, other: Ends): boolean {
  return [one.first, one.second].some((box) => box === other.first || box === other.second);
}

function isBeside(piece: Piece, { x, y, width, height }: Box): boolean {
  const [from, to] = piece;

  return (
    Math.max(from.x, to.x) < x ||
    Math.min(from.x, to.x) > x + width ||
    Math.max(from.y, to.y) < y ||
    Math.min(from.y, to.y) > y + height
  );
}

/** One of the two diagonals of the box is in the way, if only with its end. */
function passes(piece: Piece, box: Box): boolean {
  const [left, top, right, bottom] = [box.x, box.y, box.x + box.width, box.y + box.height];
  const diagonals: Piece[] = [
    [
      { x: left, y: top },
      { x: right, y: bottom },
    ],
    [
      { x: right, y: top },
      { x: left, y: bottom },
    ],
  ];

  return !isBeside(piece, box) && diagonals.some((diagonal) => isBetween(piece, diagonal));
}

/**
 * What the lines will about cost, before any is drawn. They run straight from
 * middle to middle. Two that share a box don't cross.
 */
export function straightGuess(boxes: readonly Box[], links: readonly Ends[]): number {
  const lines = links.map(({ first, second }) => ({
    first,
    second,
    piece: [middleOf(ofBox(boxes, first)), middleOf(ofBox(boxes, second))] as const,
  }));

  return lines.reduce((sum, line, i) => {
    const crossed = lines
      .slice(i + 1)
      .filter(
        (other) =>
          !doShareBox(line, other) &&
          isBetween(line.piece, other.piece) &&
          isBetween(other.piece, line.piece),
      );
    const passed = boxes.filter(
      (box, number) => number !== line.first && number !== line.second && passes(line.piece, box),
    );

    return sum + crossed.length * COST.crossing + passed.length * COST.passedBox;
  }, 0);
}
