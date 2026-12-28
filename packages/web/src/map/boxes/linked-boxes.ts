import type { Size } from '../card-text.js';
import type { Box } from '../layout.js';
import { ROUNDING, middleAcross, type BoxLink } from './arrangement-cost.js';
import {
  betterPlaces,
  placeArrangement,
  searchFor,
  withBestShapes,
  type Arrangement,
  type PlaceSearch,
} from './better-places.js';
import { boxLinesBetween, type BoxLine, type BoxLines, type BoxPair } from './box-lines.js';
import { boxesOf, fillColumns, type Columns, type Gaps } from './columns.js';
import { ofBox } from './lane-grid.js';
import { startingOrders } from './starting-orders.js';
import { straightGuess } from './straight-guess.js';

const MOST_COLUMNS = 6;

export const GAPS: Gaps = { across: 132, down: 96 };

/** Each time that a line finds no way. */
const MORE_ROOM: Gaps = { across: 72, down: 48 };

const MOST_WIDENINGS = 4;

const MADE_BETTER = 24;

const MOST_DRAWN = 3;

/** For all swaps and moves that are tried for one map, in boxes and lines. */
const MOST_TRIED = 1_500_000;

/** For all lines that are drawn for one map, in places. */
const MOST_LOOKED = 2_000_000;

const COST = { crossing: 2, withoutWay: 100 } as const;

/** So many pixels of drawn line cost 1. */
const DRAWN_LENGTH_FOR_ONE = 1200;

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

interface DrawnArrangement extends Arrangement {
  boxes: Box[];
  drawn: BoxLines;
}

interface Ranked<Thing> {
  thing: Thing;
  cost: number;
}

/** Of equal ones the first. */
function cheapest<Thing>(ranked: readonly Ranked<Thing>[], most: number): Thing[] {
  return ranked
    .map((each, index) => ({ ...each, index }))
    .sort((one, other) => one.cost - other.cost || one.index - other.index)
    .slice(0, most)
    .map(({ thing }) => thing);
}

function widened({ sizes, links, gaps }: PlaceSearch, times: number): PlaceSearch {
  return searchFor(sizes, links, {
    across: gaps.across + times * MORE_ROOM.across,
    down: gaps.down + times * MORE_ROOM.down,
  });
}

function withUsersLeft(search: PlaceSearch, arrangement: Arrangement): Arrangement {
  const { links, weights, placed } = search;
  const { columns } = arrangement;

  placeArrangement(search, arrangement);

  const toTheRight = links.reduce((sum, { first, second, toSecond, toFirst }, i) => {
    const isBothWays = toSecond > 0 && toFirst > 0;
    const [user, used] = toSecond > 0 ? [first, second] : [second, first];
    const side = Math.sign(middleAcross(placed, used) - middleAcross(placed, user));

    return isBothWays ? sum : sum + side * ofBox(weights, i);
  }, 0);

  return toTheRight < 0 ? { ...arrangement, columns: [...columns].reverse() } : arrangement;
}

function draw(search: PlaceSearch, arrangement: Arrangement, mostLooked: number): DrawnArrangement {
  placeArrangement(search, arrangement);

  const boxes = boxesOf(search.placed);
  const pairs = search.links.map(({ first, second }): BoxPair => [first, second]);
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
  search: PlaceSearch,
  arrangements: readonly Arrangement[],
  mostLooked: number,
): { best?: DrawnArrangement; looked: number } {
  let looked = 0;
  let best: DrawnArrangement | undefined;

  for (const arrangement of arrangements) {
    if (best === undefined || looked < mostLooked) {
      const now = draw(search, arrangement, mostLooked - looked);

      looked += now.drawn.looked;
      best = best === undefined || now.cost < best.cost - ROUNDING ? now : best;
    }
  }

  return best === undefined ? { looked } : { best, looked };
}

function withMoreRoom(
  search: PlaceSearch,
  first: DrawnArrangement,
  leftToLook: number,
): DrawnArrangement {
  let best = first;
  let left = leftToLook;

  for (let times = 1; times <= MOST_WIDENINGS && best.drawn.withoutWay > 0; times += 1) {
    if (times === 1 || left > 0) {
      const wider = widened(search, times);
      const now = draw(wider, withBestShapes(wider, first.columns), left);

      left -= now.drawn.looked;
      best = now.drawn.withoutWay < best.drawn.withoutWay ? now : best;
    }
  }

  return best;
}

function startsOf(search: PlaceSearch): Columns[] {
  const { sizes, links, gaps } = search;
  const heightOf = (box: number): number => (sizes[box]?.[0]?.height ?? 0) + gaps.down;
  const least = sizes.length < 3 ? 1 : 2;
  const most = Math.min(MOST_COLUMNS, sizes.length);
  const orders = startingOrders(sizes.length, links);
  const starts = Array.from({ length: most - least + 1 }, (_, i) => least + i).flatMap((count) =>
    orders.map((order) => fillColumns(order, count, heightOf)),
  );

  return cheapest(
    starts.map((columns) => ({ thing: columns, cost: withBestShapes(search, columns).cost })),
    MADE_BETTER,
  );
}

function arrangementsOf(search: PlaceSearch, mostTried: number): Arrangement[] {
  const starts = startsOf(search);
  const most = search.looked + mostTried;
  const seen = new Set<string>();
  const found: Arrangement[] = [];

  for (const start of starts) {
    if (found.length === 0 || search.looked < most) {
      const better = betterPlaces(search, start, most);
      const key = JSON.stringify([better.columns, better.shapes]);

      if (!seen.has(key)) {
        seen.add(key);
        found.push(better);
      }
    }
  }

  const ranked = found.map((better) => {
    const arrangement = withUsersLeft(search, better);

    placeArrangement(search, arrangement);

    return {
      thing: arrangement,
      cost: arrangement.cost + straightGuess(boxesOf(search.placed), search.links),
    };
  });

  return cheapest(ranked, MOST_DRAWN);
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

/** When to stop, in things looked at. */
export interface Limits {
  /** Boxes and lines, for all swaps and moves that are tried. */
  mostTried?: number;
  /** Places, for all lines that are drawn. */
  mostLooked?: number;
}

export interface PlacingOptions extends Limits {
  columns?: Columns;
  /** The room between the boxes, as on the map unless told otherwise. */
  gaps?: Gaps;
}

/**
 * Boxes in columns, close to what they are linked with, users on the left. Each
 * box has the sizes it can take, the one with the fewest columns in it first. With
 * `columns` given, the boxes stay in these, and only their shapes are chosen.
 */
export function placeLinkedBoxes(
  sizes: readonly (readonly Size[])[],
  links: readonly BoxLink[],
  { columns, gaps = GAPS, mostTried = MOST_TRIED, mostLooked = MOST_LOOKED }: PlacingOptions = {},
): LinkedBoxes {
  const search = searchFor(sizes, links, gaps);
  const arrangements =
    columns === undefined
      ? arrangementsOf(search, mostTried)
      : [withBestShapes(search, withEachBox(columns, sizes.length))];
  const { best, looked } = cheapestDrawn(search, arrangements, mostLooked);

  if (best === undefined) {
    return { columns: [], boxes: [], lines: [] };
  }

  const { columns: chosen, shapes, boxes, drawn } = withMoreRoom(search, best, mostLooked - looked);

  return {
    columns: chosen,
    boxes: boxes.map((box, i) => ({ ...box, shape: ofBox(shapes, i) })),
    lines: drawn.lines,
  };
}
