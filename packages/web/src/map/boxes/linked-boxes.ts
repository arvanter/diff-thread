import type { Size } from '../card-text.js';
import type { Box } from '../layout.js';
import { arrangementCost, linkWeight, middleAcross, type BoxLink } from './arrangement-cost.js';
import { boxLinesBetween, type BoxLine, type BoxLines, type BoxPair } from './box-lines.js';
import {
  boxesOf,
  fillColumns,
  placeInColumns,
  roomForBoxes,
  sizeOnGrid,
  type Columns,
  type Gaps,
  type PlacedColumns,
} from './columns.js';
import { ofBox } from './lane-grid.js';

const MOST_COLUMNS = 6;

export const GAPS: Gaps = { across: 132, down: 96 };

/** Each time that a line finds no way. */
const MORE_ROOM: Gaps = { across: 72, down: 48 };

const MOST_WIDENINGS = 4;

/** For all lines that are drawn for one map, in places. */
const MOST_LOOKED = 2_000_000;

const COST = { crossing: 2, withoutWay: 100 } as const;

/** So many pixels of drawn line cost 1. */
const DRAWN_LENGTH_FOR_ONE = 1200;

/** Less is only the rounding of a sum. */
const LEAST_SAVING = 1e-9;

export interface ShapedBox extends Box {
  /** Which of its sizes it has. */
  shape: number;
}

export interface LinkedBoxes {
  columns: Columns;
  boxes: ShapedBox[];
  /** In the order of the links. */
  lines: BoxLine[];
}

interface Frame {
  sizes: readonly (readonly Size[])[];
  links: readonly BoxLink[];
  weights: readonly number[];
  gaps: Gaps;
  placed: PlacedColumns;
}

interface Arrangement {
  columns: Columns;
  shapes: number[];
  cost: number;
}

interface DrawnArrangement extends Arrangement {
  boxes: Box[];
  drawn: BoxLines;
}

function widened(frame: Frame, times: number): Frame {
  return {
    ...frame,
    gaps: {
      across: GAPS.across + times * MORE_ROOM.across,
      down: GAPS.down + times * MORE_ROOM.down,
    },
  };
}

function place({ sizes, gaps, placed }: Frame, columns: Columns, shapes: readonly number[]): void {
  shapes.forEach((shape, box) => {
    const { width, height } = ofBox(ofBox(sizes, box), shape);

    placed.widths[box] = width;
    placed.heights[box] = height;
  });

  placeInColumns(placed, columns, gaps);
}

function costOf(frame: Frame, columns: Columns, shapes: readonly number[]): number {
  place(frame, columns, shapes);

  return arrangementCost(frame.placed, frame.links, frame.weights);
}

function reshape(frame: Frame, arrangement: Arrangement, box: number): boolean {
  const { columns, shapes, cost } = arrangement;

  frame.sizes[box]?.forEach((_, shape) => {
    const before = ofBox(shapes, box);

    shapes[box] = shape;

    const now = costOf(frame, columns, shapes);

    if (now < arrangement.cost - LEAST_SAVING) {
      arrangement.cost = now;
    } else {
      shapes[box] = before;
    }
  });

  return arrangement.cost < cost;
}

function withBestShapes(frame: Frame, columns: Columns): Arrangement {
  const shapes = frame.sizes.map(() => 0);
  const arrangement = { columns, shapes, cost: costOf(frame, columns, shapes) };
  let isBetter = true;

  while (isBetter) {
    isBetter = false;

    for (const box of shapes.keys()) {
      isBetter = reshape(frame, arrangement, box) || isBetter;
    }
  }

  return arrangement;
}

function withUsersLeft(frame: Frame, arrangement: Arrangement): Arrangement {
  const { links, weights, placed } = frame;
  const { columns, shapes } = arrangement;

  place(frame, columns, shapes);

  const toTheRight = links.reduce((sum, { first, second, toSecond, toFirst }, i) => {
    const isBothWays = toSecond > 0 && toFirst > 0;
    const [user, used] = toSecond > 0 ? [first, second] : [second, first];
    const side = Math.sign(middleAcross(placed, used) - middleAcross(placed, user));

    return isBothWays ? sum : sum + side * ofBox(weights, i);
  }, 0);

  return toTheRight < 0 ? { ...arrangement, columns: [...columns].reverse() } : arrangement;
}

function draw(frame: Frame, arrangement: Arrangement, mostLooked: number): DrawnArrangement {
  place(frame, arrangement.columns, arrangement.shapes);

  const boxes = boxesOf(frame.placed);
  const pairs = frame.links.map(({ first, second }): BoxPair => [first, second]);
  const drawn = boxLinesBetween(boxes, pairs, mostLooked);
  const { crossings, withoutWay, length } = drawn;
  const cost =
    arrangement.cost +
    crossings * COST.crossing +
    withoutWay * COST.withoutWay +
    length / DRAWN_LENGTH_FOR_ONE;

  return { ...arrangement, boxes, drawn, cost };
}

function cheapestDrawn(
  frame: Frame,
  arrangements: readonly Arrangement[],
  mostLooked: number,
): { best?: DrawnArrangement; looked: number } {
  let looked = 0;
  let best: DrawnArrangement | undefined;

  for (const arrangement of arrangements) {
    if (best === undefined || looked < mostLooked) {
      const now = draw(frame, arrangement, mostLooked - looked);

      looked += now.drawn.looked;
      best = best === undefined || now.cost < best.cost - LEAST_SAVING ? now : best;
    }
  }

  return best === undefined ? { looked } : { best, looked };
}

function withMoreRoom(frame: Frame, first: DrawnArrangement, leftToLook: number): DrawnArrangement {
  let best = first;
  let left = leftToLook;

  for (let times = 1; times <= MOST_WIDENINGS && best.drawn.withoutWay > 0; times += 1) {
    if (times === 1 || left > 0) {
      const wider = widened(frame, times);
      const now = draw(wider, withBestShapes(wider, first.columns), left);

      left -= now.drawn.looked;
      best = now.drawn.withoutWay < best.drawn.withoutWay ? now : best;
    }
  }

  return best;
}

function arrangementsOf(frame: Frame): Arrangement[] {
  const boxes = [...frame.sizes.keys()];
  const heightOf = (box: number): number => (frame.sizes[box]?.[0]?.height ?? 0) + GAPS.down;
  const least = boxes.length < 3 ? 1 : 2;
  const most = Math.min(MOST_COLUMNS, boxes.length);

  return Array.from({ length: most - least + 1 }, (_, i) => least + i)
    .map((count) => withBestShapes(frame, fillColumns(boxes, count, heightOf)))
    .map((arrangement, index) => ({ arrangement: withUsersLeft(frame, arrangement), index }))
    .sort((p, q) => p.arrangement.cost - q.arrangement.cost || p.index - q.index)
    .map(({ arrangement }) => arrangement);
}

function withEachBox(columns: Columns, count: number): Columns {
  const boxes = columns.flat().sort((one, other) => one - other);

  if (boxes.length !== count || boxes.some((box, i) => box !== i)) {
    throw new Error(`The columns given don’t hold each of ${String(count)} boxes once`);
  }

  if (columns.some(({ length }) => length === 0)) {
    throw new Error('One of the columns given is empty');
  }

  return columns;
}

/**
 * Boxes in columns, close to what they are linked with, users on the left. Each
 * box has its sizes with one, two and three columns of files. With `columns`
 * given, the boxes stay in these, and only their shapes are chosen. All lines
 * together may look at `mostLooked` places before the search ends.
 */
export function placeLinkedBoxes(
  sizes: readonly (readonly Size[])[],
  links: readonly BoxLink[],
  { columns, mostLooked = MOST_LOOKED }: { columns?: Columns; mostLooked?: number } = {},
): LinkedBoxes {
  const frame: Frame = {
    sizes: sizes.map((shapes) => shapes.map(sizeOnGrid)),
    links,
    weights: links.map(({ toSecond, toFirst }) => linkWeight(toSecond + toFirst)),
    gaps: GAPS,
    placed: roomForBoxes(sizes.length),
  };
  const arrangements =
    columns === undefined
      ? arrangementsOf(frame)
      : [withBestShapes(frame, withEachBox(columns, sizes.length))];
  const { best, looked } = cheapestDrawn(frame, arrangements, mostLooked);

  if (best === undefined) {
    return { columns: [], boxes: [], lines: [] };
  }

  const { columns: chosen, shapes, boxes, drawn } = withMoreRoom(frame, best, mostLooked - looked);

  return {
    columns: chosen,
    boxes: boxes.map((box, i) => ({ ...box, shape: ofBox(shapes, i) })),
    lines: drawn.lines,
  };
}
