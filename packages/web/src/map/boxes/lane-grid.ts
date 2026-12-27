import type { Box } from '../layout.js';

export type Point = Pick<Box, 'x' | 'y'>;

/** Every place and size of a box is a multiple of it, and a square of the grid is as wide. */
export const STEP = 12;

/** At a box a line runs straight for as many steps. It comes no nearer to any other. */
export const STRAIGHT_STEPS = 3;

const FREE_STEPS_AROUND = 6;

export const NOWHERE: Box = { x: 0, y: 0, width: 0, height: 0 };

export const NONE = -1;

/** Where a lane leads. */
export const Way = { right: 0, down: 1, left: 2, up: 3 } as const;

export type Way = (typeof Way)[keyof typeof Way];

/**
 * The squares of the map, numbered row by row. A lane is a square and a way
 * through it, as one number: the square × 4, and the way.
 */
export interface LaneGrid {
  /** Of the first square, in steps. */
  left: number;
  top: number;
  columns: number;
  rows: number;
  isBlocked: Uint8Array;
  /** For each square the line that runs across it, and then the one that runs up or down. */
  lines: Int32Array;
}

export function numberAt(list: Int32Array | Uint8Array, index: number): number {
  return list[index] ?? NONE;
}

/** From a list with one thing for each box. */
export function ofBox<Thing>(things: ArrayLike<Thing>, box: number): Thing {
  const thing = things[box];

  if (thing === undefined) {
    throw new Error(`There is no box ${String(box)}`);
  }

  return thing;
}

export function isAcross(lane: number): boolean {
  return (lane & 1) === 0;
}

export function isForward(lane: number): boolean {
  return (lane & 2) === 0;
}

/** In the same square, so many quarters further to the right. */
export function turned(lane: number, quarters: number): number {
  return (lane & ~3) | ((lane + quarters) & 3);
}

export function grown({ x, y, width, height }: Box, steps: number): Box {
  const more = steps * STEP;

  return { x: x - more, y: y - more, width: width + 2 * more, height: height + 2 * more };
}

export function laneAt({ left, top, columns }: LaneGrid, { x, y }: Point, way: Way): number {
  return ((y / STEP - top) * columns + x / STEP - left) * 4 + way;
}

export function columnOf({ columns }: LaneGrid, lane: number): number {
  return (lane >> 2) % columns;
}

export function rowOf({ columns }: LaneGrid, lane: number): number {
  return Math.floor((lane >> 2) / columns);
}

export function pointAt(grid: LaneGrid, lane: number): Point {
  return {
    x: (columnOf(grid, lane) + grid.left) * STEP,
    y: (rowOf(grid, lane) + grid.top) * STEP,
  };
}

function setBlocked(grid: LaneGrid, area: Box, value: 0 | 1): void {
  const first = laneAt(grid, area, Way.right) >> 2;

  for (let row = 0; row <= area.height / STEP; row += 1) {
    const start = first + row * grid.columns;

    grid.isBlocked.fill(value, start, start + area.width / STEP + 1);
  }
}

function boxAround(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));

  return { x, y, width: right - x, height: bottom - y };
}

export function laneGridOf(boxes: readonly Box[]): LaneGrid {
  if (boxes.some(({ x, y, width, height }) => [x, y, width, height].some((n) => n % STEP !== 0))) {
    throw new Error(`A place or a size of a box isn’t a multiple of ${String(STEP)}`);
  }

  const free = grown(boxes.length === 0 ? NOWHERE : boxAround(boxes), FREE_STEPS_AROUND);
  const { x, y, width, height } = grown(free, 1);
  const [columns, rows] = [width / STEP + 1, height / STEP + 1];
  const grid: LaneGrid = {
    left: x / STEP,
    top: y / STEP,
    columns,
    rows,
    isBlocked: new Uint8Array(columns * rows).fill(1),
    lines: new Int32Array(columns * rows * 2).fill(NONE),
  };

  setBlocked(grid, free, 0);

  for (const box of boxes) {
    setBlocked(grid, grown(box, STRAIGHT_STEPS - 1), 1);
  }

  return grid;
}

const indexOfLine = (lane: number): number => (lane >> 2) * 2 + (lane & 1);

export function lineIn({ lines }: LaneGrid, lane: number): number {
  return numberAt(lines, indexOfLine(lane));
}

export function lineCrossing({ lines }: LaneGrid, lane: number): number {
  return numberAt(lines, indexOfLine(lane) ^ 1);
}

export function isFree(grid: LaneGrid, lane: number): boolean {
  return numberAt(grid.isBlocked, lane >> 2) === 0 && lineIn(grid, lane) === NONE;
}

/** How much larger the number of the lane right beside it is. On the other side it is as much smaller. */
export function toTheSide({ columns }: LaneGrid, lane: number): number {
  return (isAcross(lane) ? columns : 1) * 4;
}

export function laneAhead({ columns }: LaneGrid, lane: number, steps = 1): number {
  const far = (isAcross(lane) ? 1 : columns) * 4 * steps;

  return isForward(lane) ? lane + far : lane - far;
}

export function putLine({ lines }: LaneGrid, lanes: readonly number[], line: number): void {
  for (const lane of lanes) {
    lines[indexOfLine(lane)] = line;
  }
}

export function takeLineOut(grid: LaneGrid, lanes: readonly number[]): void {
  putLine(grid, lanes, NONE);
}

/** Whether another line crosses it. */
export function isCrossed(grid: LaneGrid, lanes: readonly number[]): boolean {
  return lanes.some((lane) => {
    const crossing = lineCrossing(grid, lane);

    return crossing !== NONE && crossing !== lineIn(grid, lane);
  });
}

/** In how many squares two lines cross. */
export function crossingsIn(grid: LaneGrid): number {
  let count = 0;

  for (let lane = 0; lane < grid.isBlocked.length * 4; lane += 4) {
    count += lineIn(grid, lane) !== NONE && isCrossed(grid, [lane]) ? 1 : 0;
  }

  return count;
}

export function cornersOf(grid: LaneGrid, lanes: readonly number[]): Point[] {
  return lanes
    .filter((lane, i) => (lane & 3) !== ((lanes[i - 1] ?? lane) & 3))
    .map((lane) => pointAt(grid, lane));
}
