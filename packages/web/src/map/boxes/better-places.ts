import type { Size } from '../card-text.js';
import { ROUNDING, arrangementCost, linkWeight, type BoxLink } from './arrangement-cost.js';
import {
  placeInColumns,
  roomForBoxes,
  sizeOnGrid,
  type Columns,
  type Gaps,
  type PlacedColumns,
} from './columns.js';
import { ofBox } from './lane-grid.js';

export interface PlaceSearch {
  sizes: readonly (readonly Size[])[];
  links: readonly BoxLink[];
  weights: readonly number[];
  gaps: Gaps;
  /** Where the boxes of the last arrangement stand. */
  placed: PlacedColumns;
  /** All boxes and lines, once for each cost that was asked for. */
  looked: number;
}

export interface Arrangement {
  columns: Columns;
  /** Which of its sizes each box has. */
  shapes: number[];
  cost: number;
}

interface OwnArrangement extends Arrangement {
  columns: number[][];
}

interface Spot {
  column: number[];
  row: number;
}

export function searchFor(
  sizes: readonly (readonly Size[])[],
  links: readonly BoxLink[],
  gaps: Gaps,
): PlaceSearch {
  return {
    sizes: sizes.map((shapes) => shapes.map(sizeOnGrid)),
    links,
    weights: links.map(({ toSecond, toFirst }) => linkWeight(toSecond + toFirst)),
    gaps,
    placed: roomForBoxes(sizes.length),
    looked: 0,
  };
}

export function placeArrangement(
  { sizes, gaps, placed }: PlaceSearch,
  { columns, shapes }: Pick<Arrangement, 'columns' | 'shapes'>,
): void {
  shapes.forEach((shape, box) => {
    const { width, height } = ofBox(ofBox(sizes, box), shape);

    placed.widths[box] = width;
    placed.heights[box] = height;
  });

  placeInColumns(placed, columns, gaps);
}

function costOf(search: PlaceSearch, arrangement: Pick<Arrangement, 'columns' | 'shapes'>): number {
  const { sizes, links, weights, placed } = search;

  placeArrangement(search, arrangement);
  search.looked += sizes.length + links.length;

  return arrangementCost(placed, links, weights);
}

function takeIfCheaper(search: PlaceSearch, arrangement: Arrangement): boolean {
  const cost = costOf(search, arrangement);
  const isCheaper = cost < arrangement.cost - ROUNDING;

  if (isCheaper) {
    arrangement.cost = cost;
  }

  return isCheaper;
}

function reshape(search: PlaceSearch, arrangement: Arrangement, box: number): void {
  const { shapes } = arrangement;

  search.sizes[box]?.forEach((_, shape) => {
    const before = ofBox(shapes, box);

    shapes[box] = shape;

    if (!takeIfCheaper(search, arrangement)) {
      shapes[box] = before;
    }
  });
}

function reshapeAll(search: PlaceSearch, arrangement: Arrangement): void {
  let before = Infinity;

  arrangement.cost = costOf(search, arrangement);

  while (arrangement.cost < before) {
    before = arrangement.cost;

    for (const box of arrangement.shapes.keys()) {
      reshape(search, arrangement, box);
    }
  }
}

export function withBestShapes<Each extends Columns>(
  search: PlaceSearch,
  columns: Each,
): Arrangement & { columns: Each } {
  const arrangement = { columns, shapes: search.sizes.map(() => 0), cost: 0 };

  reshapeAll(search, arrangement);

  return arrangement;
}

function swap(one: Spot, other: Spot): void {
  const box = ofBox(one.column, one.row);

  one.column[one.row] = ofBox(other.column, other.row);
  other.column[other.row] = box;
}

function swapBoxes(search: PlaceSearch, arrangement: OwnArrangement, mostTried: number): void {
  const spots = arrangement.columns.flatMap((column) =>
    column.map((_, row): Spot => ({ column, row })),
  );

  spots.forEach((one, i) => {
    if (search.looked >= mostTried) {
      return;
    }

    for (const other of spots.slice(i + 1)) {
      swap(one, other);

      if (!takeIfCheaper(search, arrangement)) {
        swap(one, other);
      }
    }
  });
}

function moveBox(search: PlaceSearch, arrangement: OwnArrangement, box: number): void {
  const { columns } = arrangement;
  const from = columns.find((column) => column.includes(box));

  if (from === undefined || from.length === 1) {
    return;
  }

  let best: Spot = { column: from, row: from.indexOf(box) };

  from.splice(best.row, 1);

  for (const column of columns) {
    for (let row = 0; row <= column.length; row += 1) {
      column.splice(row, 0, box);
      best = takeIfCheaper(search, arrangement) ? { column, row } : best;
      column.splice(row, 1);
    }
  }

  best.column.splice(best.row, 0, box);
}

/**
 * Swaps two boxes or moves one, as long as that is cheaper. No column gets
 * empty. Ends early when the search has looked at `mostTried` boxes and lines
 * in all, those before this call too.
 */
export function betterPlaces(search: PlaceSearch, start: Columns, mostTried: number): Arrangement {
  const arrangement = withBestShapes(
    search,
    start.map((column) => [...column]),
  );
  let before = Infinity;

  while (arrangement.cost < before && search.looked < mostTried) {
    before = arrangement.cost;
    swapBoxes(search, arrangement, mostTried);

    for (const box of arrangement.shapes.keys()) {
      if (search.looked < mostTried) {
        moveBox(search, arrangement, box);
      }
    }

    reshapeAll(search, arrangement);
  }

  return arrangement;
}
