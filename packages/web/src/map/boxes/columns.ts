import type { Size } from '../card-text.js';
import type { Box } from '../layout.js';
import { ofBox, STEP } from './lane-grid.js';

/** Between two columns, and between two boxes in one. */
export interface Gaps {
  across: number;
  down: number;
}

/** Which boxes stand in each column, from left to right and from top to bottom, by their numbers. */
export type Columns = readonly (readonly number[])[];

/** The boxes in this order, in columns that are about as tall, and none of them empty. */
export function fillColumns(
  order: readonly number[],
  columnCount: number,
  heightOf: (box: number) => number,
): number[][] {
  const whole = order.reduce((sum, box) => sum + heightOf(box), 0);
  const columns: number[][] = [];
  let above = 0;

  order.forEach((box, index) => {
    const middle = above + heightOf(box) / 2;
    const isNeededNext = columnCount - columns.length >= order.length - index;

    if (Math.floor((middle * columnCount) / whole) >= columns.length || isNeededNext) {
      columns.push([]);
    }

    columns.at(-1)?.push(box);
    above += heightOf(box);
  });

  return columns;
}

/** Rounded up, so that the middle of a box is on the grid too. */
export function sizeOnGrid({ width, height }: Size): Size {
  const onGrid = (length: number): number => Math.ceil(length / (2 * STEP)) * 2 * STEP;

  return { width: onGrid(width), height: onGrid(height) };
}

/** The arrays have a number for each box. */
export interface PlacedColumns extends Size {
  x: Float64Array;
  y: Float64Array;
  widths: Float64Array;
  heights: Float64Array;
}

export function roomForBoxes(count: number): PlacedColumns {
  return {
    x: new Float64Array(count),
    y: new Float64Array(count),
    widths: new Float64Array(count),
    heights: new Float64Array(count),
    width: 0,
    height: 0,
  };
}

/** Each box in the middle of its column, and each column in the middle of the height. The widths and heights of the boxes stand in the arrays already. */
export function placeInColumns(placed: PlacedColumns, columns: Columns, gaps: Gaps): void {
  const { x, y, widths, heights } = placed;
  const heightOf = (column: readonly number[]): number =>
    column.reduce((sum, box) => sum + ofBox(heights, box) + gaps.down, -gaps.down);
  let left = 0;

  placed.height = columns.reduce((most, column) => Math.max(most, heightOf(column)), 0);

  for (const column of columns) {
    const width = column.reduce((most, box) => Math.max(most, ofBox(widths, box)), 0);
    let top = (placed.height - heightOf(column)) / 2;

    for (const box of column) {
      x[box] = left + (width - ofBox(widths, box)) / 2;
      y[box] = top;
      top += ofBox(heights, box) + gaps.down;
    }

    left += width + gaps.across;
  }

  placed.width = Math.max(0, left - gaps.across);
}

export function boxesOf({ x, y, widths, heights }: PlacedColumns): Box[] {
  return Array.from(x, (left, box) => ({
    x: left,
    y: ofBox(y, box),
    width: ofBox(widths, box),
    height: ofBox(heights, box),
  }));
}
