import { describe, expect, it } from 'vitest';
import {
  boxEdgesOf,
  freePlace,
  priceOf,
  takePlace,
  type BoxEdges,
  type EdgePlace,
} from '../../../src/map/boxes/box-edges.js';
import {
  laneGridOf,
  pointAt,
  Way,
  type LaneGrid,
  type Point,
} from '../../../src/map/boxes/lane-grid.js';
import type { Box } from '../../../src/map/layout.js';
import { boxAt } from '../../helpers/box-at.js';

function edgesOf(...boxes: Box[]): { grid: LaneGrid; edges: BoxEdges; places: EdgePlace[] } {
  const grid = laneGridOf(boxes);
  const edges = boxEdgesOf(grid, boxes);

  return { grid, edges, places: [...(edges.places[0] ?? [])] };
}

const at = (places: readonly EdgePlace[], way: Way): EdgePlace[] =>
  places.filter(({ lane }) => lane % 4 === way);

function placeAt(places: readonly EdgePlace[], { x, y }: Point): EdgePlace {
  const found = places.find((place) => place.at.x === x && place.at.y === y);

  if (found === undefined) {
    throw new Error(`no place at ${String(x)}, ${String(y)}`);
  }

  return found;
}

describe('the places where a line may meet a box', () => {
  it.each([
    [24, 1],
    [48, 3],
    [96, 5],
    [480, 21],
  ])('are in the middle half of an edge, on one of %i pixels %i of them', (long, count) => {
    const { places } = edgesOf(boxAt(0, 0, [long, long]));

    expect(Object.values(Way).map((way) => at(places, way).length)).toEqual(
      Array.from({ length: 4 }, () => count),
    );
  });

  it('are 12 apart around the middle, and never a corner', () => {
    const { places } = edgesOf(boxAt(120, 240, [48, 96]));

    expect(at(places, Way.right).map((place) => place.at)).toEqual(
      [264, 276, 288, 300, 312].map((y) => ({ x: 168, y })),
    );
    expect(at(places, Way.left).map((place) => place.at.x)).toEqual([120, 120, 120, 120, 120]);
    expect(at(places, Way.down).map((place) => place.at)).toEqual(
      [132, 144, 156].map((x) => ({ x, y: 336 })),
    );
    expect(at(places, Way.up).map((place) => place.at.y)).toEqual([240, 240, 240]);
  });

  it('let a line bend 36 pixels away from the box, straight out from its place', () => {
    const { grid, places } = edgesOf(boxAt(0, 0));
    const [middleRight, middleTop] = [at(places, Way.right)[2], at(places, Way.up)[5]];

    expect(middleRight?.at).toEqual({ x: 240, y: 60 });
    expect(pointAt(grid, middleRight?.lane ?? 0)).toEqual({ x: 276, y: 60 });
    expect(middleTop?.at).toEqual({ x: 120, y: 0 });
    expect(pointAt(grid, middleTop?.lane ?? 0)).toEqual({ x: 120, y: -36 });
  });

  it('come one after the other: down the sides, right before left, then along bottom and top', () => {
    const { places } = edgesOf(boxAt(0, 0, [48, 24]));

    expect(places.map(({ at: { x, y } }) => [x, y])).toEqual([
      ...[
        [48, 12],
        [0, 12],
      ],
      ...[
        [12, 24],
        [12, 0],
        [24, 24],
        [24, 0],
        [36, 24],
        [36, 0],
      ],
    ]);
  });

  it('cost 40 for each step off the middle at a side, and 24 at the top or bottom', () => {
    const { edges, places } = edgesOf(boxAt(0, 0, [96, 96]));
    const prices = (way: Way): (number | undefined)[] =>
      at(places, way).map((place) => priceOf(edges, place));

    expect(prices(Way.right)).toEqual([80, 40, 0, 40, 80]);
    expect(prices(Way.left)).toEqual([80, 40, 0, 40, 80]);
    expect(prices(Way.down)).toEqual([48, 24, 0, 24, 48]);
    expect(prices(Way.up)).toEqual([48, 24, 0, 24, 48]);
  });

  it('cost half a step where the middle is between two of them', () => {
    const { edges, places } = edgesOf(boxAt(0, 0, [36, 36]));

    expect(at(places, Way.right).map((place) => priceOf(edges, place))).toEqual([20, 20]);
    expect(at(places, Way.up).map((place) => priceOf(edges, place))).toEqual([12, 12]);
  });

  it('cost 100 more for each line right beside them, and are given only once', () => {
    const { edges, places } = edgesOf(boxAt(0, 0, [96, 96]), boxAt(480, 0));
    const right = at(places, Way.right);
    const [second, fourth] = [placeAt(places, { x: 96, y: 36 }), placeAt(places, { x: 96, y: 60 })];
    const pricesOf = (some: readonly EdgePlace[]): (number | undefined)[] =>
      some.map((place) => priceOf(edges, place));

    takePlace(edges, second);
    takePlace(edges, fourth);

    expect(pricesOf(right)).toEqual([180, undefined, 200, undefined, 180]);
    expect(pricesOf(at(places, Way.left))).toEqual([80, 40, 0, 40, 80]);
    expect(pricesOf(at(places, Way.up))).toEqual([48, 24, 0, 24, 48]);

    freePlace(edges, second);

    expect(pricesOf(right)).toEqual([80, 40, 100, undefined, 180]);
  });

  it('are those of each box, in the order of the boxes', () => {
    const { edges } = edgesOf(boxAt(0, 0), boxAt(480, 240, [24, 24]));

    expect(edges.places.map((places) => places.length)).toEqual([2 * 5 + 2 * 11, 4]);
    expect(edges.places[1]?.[0]?.at).toEqual({ x: 504, y: 252 });
  });
});
