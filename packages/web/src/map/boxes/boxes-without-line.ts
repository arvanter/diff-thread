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
  zoom: number;
}

function withShape(sizes: readonly (readonly Size[])[], shape: number): SizedBox[] {
  return sizes.map((shapes) => {
    const own = Math.min(shape, shapes.length - 1);

    return { ...sizeOnGrid(ofBox(shapes, own)), shape: own };
  });
}

function rowsFor(
  boxes: readonly SizedBox[],
  widthOfOthers: number,
  { across, down }: Gaps,
): Rows[] {
  const gap = Math.min(across, down) / 2;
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
      x: others.x,
      y: others.y + below,
      zoom: zoomInRoom({
        width: Math.max(others.width, rows.width),
        height: below + rows.height,
      }),
    },
    {
      rows,
      x: others.x + beside,
      y: others.y,
      zoom: zoomInRoom({
        width: beside + rows.width,
        height: Math.max(others.height, rows.height),
      }),
    },
  ];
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

  return best.rows.boxes.map((box) => ({ ...box, x: box.x + best.x, y: box.y + best.y }));
}
