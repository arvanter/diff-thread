import type { Size } from '../card-text.js';
import { fillRows, placeRows, type Box } from '../layout.js';
import { ROUNDING, zoomInRoom } from './arrangement-cost.js';
import { sizeOnGrid, type Gaps } from './columns.js';
import { ofBox, type Point } from './lane-grid.js';
import { GAPS, type ShapedBox } from './linked-boxes.js';
import { areaOf, type BoxesAndLines } from './map-area.js';

const MOST_IN_WIDTH = 8;

type SizedBox = Omit<ShapedBox, 'x' | 'y'>;

interface Rows extends Size {
  boxes: ShapedBox[];
}

/** The rows, from this place on. */
interface Placing extends Point {
  rows: Rows;
  isBelow: boolean;
  zoom: number;
}

export interface RowsToKeep {
  /** Or else they stand beside the others. */
  isBelow: boolean;
  /** Which boxes stand in each row, by their numbers. */
  rows: readonly (readonly number[])[];
}

function withShape(sizes: readonly (readonly Size[])[], shape: number): SizedBox[] {
  return sizes.map((shapes) => {
    const own = Math.min(shape, shapes.length - 1);

    return { ...sizeOnGrid(ofBox(shapes, own)), shape: own };
  });
}

const gapInRows = ({ across, down }: Gaps): number => Math.min(across, down) / 2;

function rowsFor(boxes: readonly SizedBox[], widthOfOthers: number, gaps: Gaps): Rows[] {
  const gap = gapInRows(gaps);
  const widest = Math.max(...boxes.map(({ width }) => width));
  const widths = [
    Math.max(widthOfOthers, widest),
    ...Array.from({ length: MOST_IN_WIDTH }, (_, i) => widest * (i + 1) + gap * i),
  ];

  return widths.map((width) => placeRows(fillRows(boxes, { width, gap }), gap));
}

/** Many files stand as high in one column more, and then the box is the same again. */
function withoutRepeats(tries: readonly SizedBox[][]): SizedBox[][] {
  return tries.filter((boxes, i) => {
    const before = tries[i - 1];

    return !boxes.every(({ width, height }, box) => {
      const same = before?.[box];

      return width === same?.width && height === same.height;
    });
  });
}

function placingsWith(rows: Rows, others: Box, gaps: Gaps): Placing[] {
  const below = others.height === 0 ? 0 : others.height + gaps.down;
  const beside = others.width === 0 ? 0 : others.width + gaps.across;

  return [
    {
      rows,
      isBelow: true,
      x: others.x,
      y: others.y + below,
      zoom: zoomInRoom({
        width: Math.max(others.width, rows.width),
        height: below + rows.height,
      }),
    },
    {
      rows,
      isBelow: false,
      x: others.x + beside,
      y: others.y,
      zoom: zoomInRoom({
        width: beside + rows.width,
        height: Math.max(others.height, rows.height),
      }),
    },
  ];
}

function boxesIn({ rows, x, y }: Placing): ShapedBox[] {
  return rows.boxes.map((box) => ({ ...box, x: box.x + x, y: box.y + y }));
}

/**
 * In rows, in their order, below the others or beside them, wherever the whole map fits larger. Each
 * box has the sizes it can take, the one with the fewest columns in it first, and where it has fewer
 * of them than others it takes the last one.
 */
export function placeWithoutLine(
  sizes: readonly (readonly Size[])[],
  others: BoxesAndLines,
  gaps: Gaps = GAPS,
): ShapedBox[] {
  const area = areaOf(others);
  const mostShapes = Math.max(0, ...sizes.map(({ length }) => length));
  const tries = Array.from({ length: mostShapes }, (_, shape) => withShape(sizes, shape));
  const [first, ...rest] = withoutRepeats(tries)
    .flatMap((boxes) => rowsFor(boxes, area.width, gaps))
    .flatMap((rows) => placingsWith(rows, area, gaps));

  if (first === undefined) {
    return [];
  }

  const best = rest.reduce(
    (found, next) => (next.zoom > found.zoom + ROUNDING ? next : found),
    first,
  );

  return boxesIn(best);
}

/** The side and the rows that `placeWithoutLine` found for these boxes. */
export function rowsToKeep(boxes: readonly Box[], others: BoxesAndLines): RowsToKeep {
  const tops = [...new Set(boxes.map(({ y }) => y))];

  return {
    isBelow: Math.min(...tops) > areaOf(others).y,
    rows: tops.map((top) => boxes.flatMap(({ y }, box) => (y === top ? [box] : []))),
  };
}

/** Again on that side and in those rows, each box with the first of its sizes. */
export function placeInRows(
  sizes: readonly (readonly Size[])[],
  others: BoxesAndLines,
  { isBelow, rows, gaps = GAPS }: RowsToKeep & { gaps?: Gaps | undefined },
): ShapedBox[] {
  const inOrder = rows.flat();

  if (inOrder.length !== sizes.length || inOrder.some((box, i) => box !== i)) {
    throw new Error(
      `The rows given don’t hold each of ${String(sizes.length)} boxes in their order`,
    );
  }

  const boxes = withShape(sizes, 0);
  const inRows = placeRows(
    rows.map((row) => row.map((box) => ofBox(boxes, box))),
    gapInRows(gaps),
  );

  return placingsWith(inRows, areaOf(others), gaps)
    .filter((placing) => placing.isBelow === isBelow)
    .flatMap(boxesIn);
}
