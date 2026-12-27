import type { Box } from '../layout.js';
import {
  boxEdgesOf,
  freePlace,
  priceOf,
  takePlace,
  type BoxEdges,
  type EdgePlace,
} from './box-edges.js';
import {
  emptyQueue,
  MOST_PRICE,
  putIn,
  queueFor,
  takeCheapest,
  type CheapestFirst,
} from './cheapest-first.js';
import {
  columnOf,
  grown,
  isAcross,
  isForward,
  isFree,
  laneAhead,
  laneGridOf,
  lineCrossing,
  lineIn,
  NONE,
  NOWHERE,
  numberAt,
  putLine,
  rowOf,
  STEP,
  STRAIGHT_STEPS,
  takeLineOut,
  toTheSide,
  turned,
  type LaneGrid,
} from './lane-grid.js';

const COST = { step: 20, besideAnother: 7, bend: 100, crossing: 600 } as const;

export interface FoundWay {
  /** From one box to the other. Where the line bends, its square is there twice, once for each direction. */
  lanes: number[];
  out: EdgePlace;
  into: EdgePlace;
}

/** In squares: the rectangle around a box where every way to it ends. */
function goalAround({ left, top }: LaneGrid, box: Box): Box {
  const { x, y, width, height } = grown(box, STRAIGHT_STEPS);

  return { x: x / STEP - left, y: y / STEP - top, width: width / STEP, height: height / STEP };
}

/** The arrays are made once for a map, and every search uses them again. */
export interface WaySearch {
  grid: LaneGrid;
  edges: BoxEdges;
  queue: CheapestFirst;
  /** For each lane the last search that reached it, what that paid so far, and the lane before it. */
  reachedIn: Int32Array;
  costs: Int32Array;
  before: Int32Array;
  /** For each lane what it costs to end there, in the search that is running. */
  ends: Int32Array;
  /** For each box where the ways to it end. */
  goals: readonly Box[];
  /** The number of the search that is running, where it leads, and the lane it stands on. */
  number: number;
  goal: Box;
  at: number;
}

export function waySearchFor(boxes: readonly Box[]): WaySearch {
  const grid = laneGridOf(boxes);
  const laneCount = grid.columns * grid.rows * 4;

  return {
    grid,
    edges: boxEdgesOf(grid, boxes),
    queue: queueFor(laneCount),
    reachedIn: new Int32Array(laneCount),
    costs: new Int32Array(laneCount),
    before: new Int32Array(laneCount),
    ends: new Int32Array(laneCount).fill(NONE),
    goals: boxes.map((box) => goalAround(grid, box)),
    number: 0,
    goal: NOWHERE,
    at: NONE,
  };
}

function ofBox<Thing>(things: readonly Thing[], box: number): Thing {
  const thing = things[box];

  if (thing === undefined) {
    throw new Error(`There is no box ${String(box)}`);
  }

  return thing;
}

const endAt = ({ lane }: EdgePlace): number => turned(lane, 2);

/** Below zero when they lead back. */
const stepsTo = (from: number, first: number, last: number): number =>
  Math.max(first - from, 0) + Math.min(last - from, 0);

/** From this lane on: the steps, and the bends that nothing can save. */
function leastToPay({ grid, goal }: WaySearch, lane: number): number {
  const across = stepsTo(columnOf(grid, lane), goal.x, goal.x + goal.width);
  const down = stepsTo(rowOf(grid, lane), goal.y, goal.y + goal.height);
  const [along, aside] = isAcross(lane) ? [across, down] : [down, across];
  const ahead = isForward(lane) ? along : -along;
  const bends = ahead < 0 ? 2 : Math.min(1, Math.abs(aside));

  return (Math.abs(across) + Math.abs(down)) * COST.step + bends * COST.bend;
}

function reach(search: WaySearch, lane: number, cost: number): void {
  const { reachedIn, costs, before, queue, number, at } = search;

  if (numberAt(reachedIn, lane) === number && numberAt(costs, lane) <= cost) {
    return;
  }

  if (putIn(queue, lane, cost + leastToPay(search, lane))) {
    reachedIn[lane] = number;
    costs[lane] = cost;
    before[lane] = at;
  }
}

function costOfStep(grid: LaneGrid, lane: number): number {
  const side = toTheSide(grid, lane);
  const isBeside = lineIn(grid, lane - side) !== NONE || lineIn(grid, lane + side) !== NONE;
  const isCrossing = lineCrossing(grid, lane) !== NONE;

  return COST.step + (isCrossing ? COST.crossing : 0) + (isBeside ? COST.besideAnother : 0);
}

function lookAround(search: WaySearch, lane: number, cost: number): void {
  const { grid } = search;
  const ahead = laneAhead(grid, lane);

  if (lineCrossing(grid, lane) === NONE) {
    reach(search, turned(lane, 1), cost + COST.bend);
    reach(search, turned(lane, 3), cost + COST.bend);
  }

  if (isFree(grid, ahead)) {
    reach(search, ahead, cost + costOfStep(grid, ahead));
  }
}

function cheapestEnd(search: WaySearch): number {
  const { queue, costs, ends } = search;
  let end = NONE;
  let endCost = MOST_PRICE;

  for (
    let lane = takeCheapest(queue, endCost);
    lane !== NONE;
    lane = takeCheapest(queue, endCost)
  ) {
    const cost = numberAt(costs, lane);
    const priceToEnd = numberAt(ends, lane);

    if (priceToEnd !== NONE && cost + priceToEnd < endCost) {
      end = lane;
      endCost = cost + priceToEnd;
    }

    search.at = lane;
    lookAround(search, lane, cost);
  }

  return end;
}

function begin(search: WaySearch, from: number, to: number): void {
  const { grid, edges, ends, goals } = search;

  search.number += 1;
  search.goal = ofBox(goals, to);
  search.at = NONE;

  for (const place of ofBox(edges.places, from)) {
    const price = priceOf(edges, place);

    if (price !== undefined && isFree(grid, place.lane)) {
      reach(search, place.lane, price);
    }
  }

  for (const place of ofBox(edges.places, to)) {
    ends[endAt(place)] = priceOf(edges, place) ?? NONE;
  }
}

function lanesTo({ before }: WaySearch, end: number): number[] {
  const lanes: number[] = [];

  for (let lane = end; lane !== NONE; lane = numberAt(before, lane)) {
    lanes.push(lane);
  }

  return lanes.reverse();
}

/**
 * The cheapest free way for a line from one box to another, and how many places
 * the search has put in its queue. It puts nothing in the grid. From the other
 * box it can be another way.
 */
export function findWay(
  search: WaySearch,
  from: number,
  to: number,
): { way?: FoundWay; looked: number } {
  begin(search, from, to);

  const { queue, ends, edges } = search;
  const end = cheapestEnd(search);
  const looked = queue.count;

  emptyQueue(queue);

  for (const place of ofBox(edges.places, to)) {
    ends[endAt(place)] = NONE;
  }

  const lanes = end === NONE ? [] : lanesTo(search, end);
  const out = ofBox(edges.places, from).find(({ lane }) => lane === lanes[0]);
  const into = ofBox(edges.places, to).find((place) => endAt(place) === end);

  return out === undefined || into === undefined
    ? { looked }
    : { way: { lanes, out, into }, looked };
}

export function holdWay({ grid, edges }: WaySearch, way: FoundWay, line: number): void {
  if (way.lanes.some((lane) => !isFree(grid, lane))) {
    throw new Error('Another line has come in this way since it was found');
  }

  putLine(grid, way.lanes, line);
  takePlace(edges, way.out);
  takePlace(edges, way.into);
}

export function letGoOf({ grid, edges }: WaySearch, way: FoundWay): void {
  takeLineOut(grid, way.lanes);
  freePlace(edges, way.out);
  freePlace(edges, way.into);
}
