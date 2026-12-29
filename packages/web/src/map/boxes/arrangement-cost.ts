import { SPACE } from '../../ui/values.js';
import type { Size } from '../card-text.js';
import type { PlacedColumns } from './columns.js';
import { ofBox } from './lane-grid.js';

/** Every map is worked out for this room, whatever the size of the window. */
export const ROOM = { width: 1390, height: 631, margin: SPACE.part } as const;

const COST = { bend: 60, zoom: 60 } as const;

/** Between the middles of two boxes; so many pixels cost 1. */
const DISTANCE_FOR_ONE = 90;

/** So far apart both ways, a line can still run without a bend. */
const MOST_ASIDE = 40;

/** Two costs, zooms or distances that are closer than this are the same. */
export const ROUNDING = 1e-9;

/** The links between two boxes, by the numbers of the boxes. */
export interface BoxLink {
  first: number;
  second: number;
  /** How many lead from the first to the second. */
  toSecond: number;
  toFirst: number;
}

/** 1 for one link, and 1 more each time their number doubles, in even steps between. */
export function linkWeight(links: number): number {
  return links < 2 ? links : 1 + linkWeight(links / 2);
}

export function zoomInRoom({ width, height }: Size): number {
  const { margin } = ROOM;

  return Math.min(1, ROOM.width / (width + 2 * margin), ROOM.height / (height + 2 * margin));
}

export function middleAcross({ x, widths }: PlacedColumns, box: number): number {
  return ofBox(x, box) + ofBox(widths, box) / 2;
}

function middleDown({ y, heights }: PlacedColumns, box: number): number {
  return ofBox(y, box) + ofBox(heights, box) / 2;
}

/** What a map costs before its lines are drawn. There is a weight for each link. */
export function arrangementCost(
  placed: PlacedColumns,
  links: readonly BoxLink[],
  weights: readonly number[],
): number {
  let sum = 0;

  links.forEach(({ first, second }, i) => {
    const across = Math.abs(middleAcross(placed, first) - middleAcross(placed, second));
    const down = Math.abs(middleDown(placed, first) - middleDown(placed, second));
    const bend = across > MOST_ASIDE && down > MOST_ASIDE ? COST.bend : 0;

    sum += ofBox(weights, i) * (across + down + bend);
  });

  return sum / Math.max(1, links.length) / DISTANCE_FOR_ONE + COST.zoom / zoomInRoom(placed);
}
