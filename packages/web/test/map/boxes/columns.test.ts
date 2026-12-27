import { describe, expect, it } from 'vitest';
import type { Size } from '../../../src/map/card-text.js';
import {
  boxesOf,
  fillColumns,
  placeInColumns,
  roomForBoxes,
  sizeOnGrid,
  type PlacedColumns,
} from '../../../src/map/boxes/columns.js';

function withSizes(sizes: readonly Size[]): PlacedColumns {
  const placed = roomForBoxes(sizes.length);

  placed.widths.set(sizes.map(({ width }) => width));
  placed.heights.set(sizes.map(({ height }) => height));

  return placed;
}

describe('filling the columns', () => {
  const fill = (heights: readonly number[], columnCount: number): number[][] =>
    fillColumns([...heights.keys()], columnCount, (box) => heights[box] ?? 0);

  it('makes them about as tall, with each box where its middle falls', () => {
    expect(fill([600, 600, 600, 100, 100, 100, 100, 100, 100], 3)).toEqual([
      [0],
      [1, 2],
      [3, 4, 5, 6, 7, 8],
    ]);
  });

  it('leaves none of them empty', () => {
    expect(fill([1000, 100, 100], 3)).toEqual([[0], [1], [2]]);
    expect(fill([100, 100, 1000], 3)).toEqual([[0], [1], [2]]);
    expect(fill([100], 1)).toEqual([[0]]);
  });

  it('works with one box that is taller than all others together', () => {
    expect(fill([1000, 100, 100, 100], 3)).toEqual([[0], [1], [2, 3]]);
    expect(fill([100, 1000, 100, 100], 3)).toEqual([[0], [1], [2, 3]]);
    expect(fill([100, 100, 100, 1000], 3)).toEqual([[0, 1], [2], [3]]);
  });

  it('keeps to the order that it is given', () => {
    expect(fillColumns([2, 0, 1, 3], 2, () => 100)).toEqual([
      [2, 0],
      [1, 3],
    ]);
  });
});

describe('the size of a box on the grid', () => {
  it('is rounded up to a multiple of 24', () => {
    expect(sizeOnGrid({ width: 217, height: 96 })).toEqual({ width: 240, height: 96 });
    expect(sizeOnGrid({ width: 216, height: 96.5 })).toEqual({ width: 216, height: 120 });
  });
});

describe('the places in the columns', () => {
  const sizes = [
    { width: 216, height: 96 },
    { width: 264, height: 144 },
    { width: 216, height: 480 },
  ];
  const columns = [[0, 1], [2]];

  it('are in the middle of each column, and each column in the middle of the height', () => {
    const placed = withSizes(sizes);

    placeInColumns(placed, columns, { across: 132, down: 96 });

    expect(boxesOf(placed)).toEqual([
      { x: 24, y: 72, width: 216, height: 96 },
      { x: 0, y: 264, width: 264, height: 144 },
      { x: 396, y: 0, width: 216, height: 480 },
    ]);
    expect(placed).toMatchObject({ width: 612, height: 480 });
  });

  it('are further apart with more room, in the same columns', () => {
    const placed = withSizes(sizes);

    placeInColumns(placed, columns, { across: 204, down: 144 });

    expect(boxesOf(placed)).toEqual([
      { x: 24, y: 48, width: 216, height: 96 },
      { x: 0, y: 288, width: 264, height: 144 },
      { x: 468, y: 0, width: 216, height: 480 },
    ]);
    expect(placed).toMatchObject({ width: 684, height: 480 });
  });

  it('keep nothing of the places before', () => {
    const again = withSizes(sizes);
    const once = withSizes(sizes);

    placeInColumns(again, [[2, 1, 0]], { across: 204, down: 144 });
    placeInColumns(again, columns, { across: 132, down: 96 });
    placeInColumns(once, columns, { across: 132, down: 96 });

    expect(again).toEqual(once);
  });

  it('need no room when there is no box', () => {
    const placed = withSizes([]);

    placeInColumns(placed, [], { across: 132, down: 96 });

    expect(boxesOf(placed)).toEqual([]);
    expect([placed.width, placed.height]).toEqual([0, 0]);
  });
});
