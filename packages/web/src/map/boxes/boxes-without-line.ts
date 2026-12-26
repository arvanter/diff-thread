import type { Size } from '../card-text.js';
import { fillRows, placeRows, type Box } from '../layout.js';
import { ROUNDING, zoomInRoom } from './arrangement-cost.js';
import { sizeOnGrid } from './columns.js';
import { ofBox } from './lane-grid.js';
import { GAPS, type ShapedBox } from './linked-boxes.js';
import { areaOf, type BoxesAndLines } from './map-area.js';

const GAP = Math.min(GAPS.across, GAPS.down) / 2;

const MOST_IN_WIDTH = 8;

type SizedBox = Omit<ShapedBox, 'x' | 'y'>;

interface Rows extends Size {
  boxes: ShapedBox[];
}

interface Placing {
  boxes: ShapedBox[];
  zoom: number;
}

function withShape(sizes: readonly (readonly Size[])[], shape: number): SizedBox[] {
  return sizes.map((shapes) => {
    const own = Math.min(shape, shapes.length - 1);

    return { ...sizeOnGrid(ofBox(shapes, own)), shape: own };
  });
}

function rowsFor(boxes: readonly SizedBox[], widthOfOthers: number): Rows[] {
  const widest = Math.max(...boxes.map(({ width }) => width));
  const widths = [
    Math.max(widthOfOthers, widest),
    ...Array.from({ length: MOST_IN_WIDTH }, (_, i) => widest * (i + 1) + GAP * i),
  ];

  return widths.map((width) => placeRows(fillRows(boxes, { width, gap: GAP }), GAP));
}

function moved(boxes: readonly ShapedBox[], across: number, down: number): ShapedBox[] {
  return boxes.map((box) => ({ ...box, x: box.x + across, y: box.y + down }));
}

function placingsWith({ boxes, ...rows }: Rows, others: Box): Placing[] {
  const below = others.height === 0 ? 0 : others.height + GAPS.down;
  const beside = others.width === 0 ? 0 : others.width + GAPS.across;

  return [
    {
      boxes: moved(boxes, others.x, others.y + below),
      zoom: zoomInRoom({
        width: Math.max(others.width, rows.width),
        height: below + rows.height,
      }),
    },
    {
      boxes: moved(boxes, others.x + beside, others.y),
      zoom: zoomInRoom({
        width: beside + rows.width,
        height: Math.max(others.height, rows.height),
      }),
    },
  ];
}

/**
 * In rows, in their order, below the others or beside them, wherever the whole map fits larger. Each
 * box has its sizes with one column of files, with two and so on, and where it has fewer of them than
 * others it takes the last one.
 */
export function placeWithoutLine(
  sizes: readonly (readonly Size[])[],
  others: BoxesAndLines,
): ShapedBox[] {
  const area = areaOf(others);
  const mostShapes = Math.max(0, ...sizes.map(({ length }) => length));
  const placings = Array.from({ length: mostShapes }, (_, shape) => withShape(sizes, shape))
    .flatMap((boxes) => rowsFor(boxes, area.width))
    .flatMap((rows) => placingsWith(rows, area));
  const [first, ...rest] = placings;

  return first === undefined
    ? []
    : rest.reduce((best, next) => (next.zoom > best.zoom + ROUNDING ? next : best), first).boxes;
}
