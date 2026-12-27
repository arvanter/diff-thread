import type { Box } from '../layout.js';
import {
  isAcross,
  isForward,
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

/** Along an edge, a step apart, in pixels and in steps off its middle. */
export function spotsOn(length: number, firstStep: number): { along: number; stepsOff: number }[] {
  const steps = length / STEP;
  const most = Math.max(LEAST_STEPS_FROM_MIDDLE, (MIDDLE_PART * steps) / 2);

  return Array.from({ length: Math.max(0, steps + 1 - 2 * firstStep) }, (_, i) => firstStep + i)
    .map((step) => ({ along: step * STEP, stepsOff: Math.abs(step - steps / 2) }))
    .filter(({ stepsOff }) => stepsOff <= most);
}

export function pointOnEdge({ x, y, width, height }: Box, way: Way, along: number): Point {
  return isAcross(way)
    ? { x: isForward(way) ? x + width : x, y: y + along }
    : { x: x + along, y: isForward(way) ? y + height : y };
}

function placesOn(grid: LaneGrid, box: Box): EdgePlace[] {
  const placesAt = (ways: readonly Way[], length: number, stepCost: number): EdgePlace[] =>
    spotsOn(length, 1).flatMap(({ along, stepsOff }) =>
      ways.map((way) => {
        const at = pointOnEdge(box, way, along);
        const lane = laneAhead(grid, laneAt(grid, at, way), STRAIGHT_STEPS);

        return { lane, toNext: toTheSide(grid, lane), cost: stepsOff * stepCost, at };
      }),
    );

  return [
    ...placesAt([Way.right, Way.left], box.height, EDGE_COST.offMiddleOfSide),
    ...placesAt([Way.down, Way.up], box.width, EDGE_COST.offMiddleOfTopOrBottom),
  ];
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
