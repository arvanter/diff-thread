import type { Box } from '../layout.js';
import {
  findWay,
  holdWay,
  letGoOf,
  waySearchFor,
  type FoundWay,
  type WaySearch,
} from './find-way.js';
import {
  cornersOf,
  crossingsIn,
  isCrossed,
  ofBox,
  type LaneGrid,
  type Point,
} from './lane-grid.js';
import { straightLine, type StraightEnds } from './straight-line.js';

const ROUNDS = 4;

const ROUNDS_FOR_ALL = 2;

/** The numbers of two boxes, in any order. */
export type BoxPair = readonly [one: number, other: number];

export interface BoxLine {
  /** From the box with the lower number to the other one, with only the corners between. */
  points: Point[];
  /** Without one it runs straight, behind the boxes in its way. */
  hasFreeWay: boolean;
}

export interface BoxLines {
  /** In the order of the pairs. */
  lines: BoxLine[];
  /** In how many squares two lines cross. */
  crossings: number;
  /** Of all lines with a free way, in pixels. */
  length: number;
  withoutWay: number;
  /** How many places the searches have looked at. */
  looked: number;
}

interface LineToDraw {
  from: number;
  to: number;
  /** Twice the way across and down between the middles of its boxes. */
  distance: number;
  indexInPairs: number;
  way: FoundWay | undefined;
}

function distanceBetween(one: Box, other: Box): number {
  return (
    Math.abs(2 * (one.x - other.x) + one.width - other.width) +
    Math.abs(2 * (one.y - other.y) + one.height - other.height)
  );
}

function nearestFirst(boxes: readonly Box[], pairs: readonly BoxPair[]): LineToDraw[] {
  const lines = pairs
    .map(([one, other], indexInPairs) => ({
      from: Math.min(one, other),
      to: Math.max(one, other),
      distance: distanceBetween(ofBox(boxes, one), ofBox(boxes, other)),
      indexInPairs,
      way: undefined,
    }))
    .sort((p, q) => p.distance - q.distance || p.from - q.from || p.to - q.to);

  lines.forEach(({ from, to }, i) => {
    const before = lines[i - 1];

    if (from === to) {
      throw new Error(`A line from ${String(from)} to itself`);
    }

    if (before?.from === from && before.to === to) {
      throw new Error(`Two lines between ${String(from)} and ${String(to)}`);
    }
  });

  return lines;
}

function drawLine(search: WaySearch, line: LineToDraw, number: number): number {
  if (line.way !== undefined) {
    letGoOf(search, line.way);
  }

  const { way, looked } = findWay(search, line.from, line.to);

  line.way = way;

  if (way !== undefined) {
    holdWay(search, way, number);
  }

  return looked;
}

/** Gives back how many places it has looked at. */
function drawInRounds(search: WaySearch, lines: readonly LineToDraw[], mostLooked: number): number {
  let looked = 0;

  for (let round = 0; round < ROUNDS && (round === 0 || looked < mostLooked); round += 1) {
    lines.forEach((line, number) => {
      if (
        round < ROUNDS_FOR_ALL ||
        line.way === undefined ||
        isCrossed(search.grid, line.way.lanes)
      ) {
        looked += drawLine(search, line, number);
      }
    });
  }

  return looked;
}

const wayPoints = (grid: LaneGrid, { lanes, out, into }: FoundWay): Point[] => [
  out.at,
  ...cornersOf(grid, lanes),
  into.at,
];

const lengthOf = (points: readonly Point[]): number =>
  points.reduce((sum, { x, y }, i) => {
    const before = points[i - 1] ?? { x, y };

    return sum + Math.abs(x - before.x) + Math.abs(y - before.y);
  }, 0);

/**
 * A line for each pair, the same ones for every order of the pairs. Of lines
 * that are as long the one whose boxes come first is drawn first. They are drawn
 * in rounds, and after the first one none begins once `mostLooked` places were
 * looked at.
 */
export function boxLinesBetween(
  boxes: readonly Box[],
  pairs: readonly BoxPair[],
  mostLooked: number,
): BoxLines {
  const search = waySearchFor(boxes);
  const toDraw = nearestFirst(boxes, pairs);
  const looked = drawInRounds(search, toDraw, mostLooked);
  const straightEnds: StraightEnds = [];
  const lines = toDraw
    .map(({ from, to, indexInPairs, way }) => ({
      indexInPairs,
      hasFreeWay: way !== undefined,
      points:
        way === undefined
          ? straightLine(boxes, [from, to], straightEnds)
          : wayPoints(search.grid, way),
    }))
    .sort((p, q) => p.indexInPairs - q.indexInPairs)
    .map(({ points, hasFreeWay }) => ({ points, hasFreeWay }));
  const free = lines.filter(({ hasFreeWay }) => hasFreeWay);

  return {
    lines,
    crossings: crossingsIn(search.grid),
    length: free.reduce((sum, { points }) => sum + lengthOf(points), 0),
    withoutWay: lines.length - free.length,
    looked,
  };
}
