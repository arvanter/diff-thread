import type { Box } from '../layout.js';
import {
  laneAhead,
  laneAt,
  STEP,
  STRAIGHT_STEPS,
  toTheSide,
  Way,
  type LaneGrid,
  type Point,
} from './lane-grid.js';

/** Of an edge, around its middle. */
const MIDDLE_PART = 0.5;

const LEAST_STEPS_FROM_MIDDLE = 1.5;

/** The first two for each step away from the middle. */
const EDGE_COST = { offMiddleOfSide: 40, offMiddleOfTopOrBottom: 24, besideAnother: 100 } as const;

/** Where a line may meet a box. */
export interface EdgePlace {
  /** Where the line may bend first, with its way there from the box. */
  lane: number;
  /** From its lane to that of the next place on the edge. */
  toNext: number;
  /** While no line is beside it. */
  cost: number;
  at: Point;
}

export interface BoxEdges {
  /** Of each box, in the order in which a search puts them in its queue. */
  places: readonly (readonly EdgePlace[])[];
  /** The lanes of the places that a line has. */
  taken: Set<number>;
}

/** Along an edge, in pixels, and how many steps off its middle. */
function spotsOn(length: number): { along: number; stepsOff: number }[] {
  const steps = length / STEP;
  const most = Math.max(LEAST_STEPS_FROM_MIDDLE, (MIDDLE_PART * steps) / 2);

  return Array.from({ length: Math.max(0, steps - 1) }, (_, i) => ({
    along: (i + 1) * STEP,
    stepsOff: Math.abs(i + 1 - steps / 2),
  })).filter(({ stepsOff }) => stepsOff <= most);
}

function placesOn(grid: LaneGrid, { x, y, width, height }: Box): EdgePlace[] {
  const placeAt = (at: Point, way: Way, cost: number): EdgePlace => {
    const lane = laneAhead(grid, laneAt(grid, at, way), STRAIGHT_STEPS);

    return { lane, toNext: toTheSide(grid, lane), cost, at };
  };

  const sides = spotsOn(height).flatMap(({ along, stepsOff }) => [
    placeAt({ x: x + width, y: y + along }, Way.right, stepsOff * EDGE_COST.offMiddleOfSide),
    placeAt({ x, y: y + along }, Way.left, stepsOff * EDGE_COST.offMiddleOfSide),
  ]);
  const topAndBottom = spotsOn(width).flatMap(({ along, stepsOff }) => [
    placeAt({ x: x + along, y: y + height }, Way.down, stepsOff * EDGE_COST.offMiddleOfTopOrBottom),
    placeAt({ x: x + along, y }, Way.up, stepsOff * EDGE_COST.offMiddleOfTopOrBottom),
  ]);

  return [...sides, ...topAndBottom];
}

export function boxEdgesOf(grid: LaneGrid, boxes: readonly Box[]): BoxEdges {
  return { places: boxes.map((box) => placesOn(grid, box)), taken: new Set() };
}

/** What it costs a line to meet its box there; nothing when another line has the place. */
export function priceOf(
  { taken }: BoxEdges,
  { lane, toNext, cost }: EdgePlace,
): number | undefined {
  if (taken.has(lane)) {
    return undefined;
  }

  const beside = [lane - toNext, lane + toNext].filter((next) => taken.has(next)).length;

  return cost + beside * EDGE_COST.besideAnother;
}

export function takePlace({ taken }: BoxEdges, { lane }: EdgePlace): void {
  taken.add(lane);
}

export function freePlace({ taken }: BoxEdges, { lane }: EdgePlace): void {
  taken.delete(lane);
}
