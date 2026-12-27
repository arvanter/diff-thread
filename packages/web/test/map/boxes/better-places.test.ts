import { describe, expect, it } from 'vitest';
import type { Size } from '../../../src/map/card-text.js';
import type { BoxLink } from '../../../src/map/boxes/arrangement-cost.js';
import {
  betterPlaces,
  searchFor,
  withBestShapes,
  type PlaceSearch,
} from '../../../src/map/boxes/better-places.js';

const ENOUGH = 1_500_000;

const GAPS = { across: 132, down: 96 };

const ofSize = (width: number, height: number): Size[] => [{ width, height }];

const low = ofSize(216, 96);

/** Two of them stand further from each other below than beside. */
const tall = ofSize(216, 480);

const link = (first: number, second: number, toSecond = 1): BoxLink => ({
  first,
  second,
  toSecond,
  toFirst: 0,
});

const search = (sizes: Size[][], ...links: BoxLink[]): PlaceSearch => searchFor(sizes, links, GAPS);

/** As many boxes as asked for, of several shapes, each linked with one before it. */
function treeOf(count: number): PlaceSearch {
  const sizes = Array.from({ length: count }, (_, box) =>
    [1, 2, 3].map((files) => ({
      width: 24 + 192 * files,
      height: 48 + 48 * Math.ceil((1 + ((box * 7) % 9)) / files),
    })),
  );
  const links = Array.from({ length: count - 1 }, (_, i) =>
    link(Math.floor(i / 3), i + 1, 1 + (i % 4)),
  );

  return search(sizes, ...links);
}

const inColumns = (count: number, columnCount: number): number[][] => {
  const boxes = Array.from({ length: count }, (_, box) => box);

  return Array.from({ length: columnCount }, (_, column) =>
    boxes.filter((box) => box % columnCount === column),
  );
};

describe('better places for the boxes', () => {
  it('come from swapping two boxes', () => {
    const { columns } = betterPlaces(
      search([tall, tall, tall, tall], link(0, 3), link(1, 2)),
      [
        [0, 1],
        [2, 3],
      ],
      ENOUGH,
    );

    expect(columns).toEqual([
      [1, 0],
      [2, 3],
    ]);
  });

  it('come from moving one box, to the first of the cheapest places', () => {
    const { columns } = betterPlaces(search([tall, tall, tall, tall]), [[0, 1, 2], [3]], ENOUGH);

    expect(columns).toEqual([
      [1, 2],
      [0, 3],
    ]);
  });

  it('are found at the end of a column too', () => {
    const boxes = [ofSize(216, 720), low, low, low];
    const { columns } = betterPlaces(
      search(boxes, link(1, 2), link(2, 3)),
      [
        [0, 1],
        [3, 2],
      ],
      ENOUGH,
    );

    expect(columns).toEqual([[0], [3, 2, 1]]);
  });

  it('come from as many rounds as help', () => {
    const start = inColumns(12, 3);
    const once = betterPlaces(treeOf(12), start, ENOUGH);
    const again = betterPlaces(treeOf(12), once.columns, ENOUGH);

    expect(once.cost).toBeLessThan(withBestShapes(treeOf(12), start).cost);
    expect(again).toEqual(once);
  });

  it('are those of the start when nothing helps', () => {
    const { columns, shapes } = betterPlaces(search([tall, tall], link(0, 1)), [[0], [1]], ENOUGH);

    expect(columns).toEqual([[0], [1]]);
    expect(shapes).toEqual([0, 0]);
  });

  it('never leave a column empty, also where one less would be cheaper', () => {
    const pair = search([low, low], link(0, 1));

    expect(betterPlaces(pair, [[0], [1]], ENOUGH).columns).toEqual([[0], [1]]);
    expect(withBestShapes(pair, [[0, 1]]).cost).toBeLessThan(withBestShapes(pair, [[0], [1]]).cost);
  });

  it('let every box choose its shape again', () => {
    const either = [...ofSize(216, 480), ...ofSize(432, 240)];
    const boxes = [either, either, either];
    const { shapes } = betterPlaces(search(boxes, link(0, 2)), [[0, 1, 2]], ENOUGH);

    expect(shapes).toEqual([1, 1, 1]);
  });

  it('leave the columns they start from as they are', () => {
    const start = [
      [0, 1],
      [2, 3],
    ];

    betterPlaces(search([tall, tall, tall, tall], link(0, 3), link(1, 2)), start, ENOUGH);

    expect(start).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it('are the same with the links in another order and turned around', () => {
    const one = treeOf(14);
    const turned = [...one.links].reverse().map(({ first, second, toSecond, toFirst }) => ({
      first: second,
      second: first,
      toSecond: toFirst,
      toFirst: toSecond,
    }));
    const [found, foundTurned] = [one, searchFor(one.sizes, turned, GAPS)].map((each) =>
      betterPlaces(each, inColumns(14, 4), ENOUGH),
    );

    expect(foundTurned).toEqual(found);
  });
});

describe('the limit of the search', () => {
  it('gives the start back with its best shapes when it is 0', () => {
    const start = inColumns(12, 3);
    const [one, other] = [treeOf(12), treeOf(12)];

    expect(betterPlaces(one, start, 0)).toEqual(withBestShapes(other, start));
    expect(one.looked).toBe(other.looked);
  });

  it('counts each box and each line, each time that a cost is asked for', () => {
    const three = search([low, low, low], link(0, 1), link(1, 2));

    withBestShapes(three, [[0], [1], [2]]);

    expect(three.looked).toBe(4 * (3 + 2));
  });

  it('is asked for before each box, and always stops at the same step', () => {
    const [one, other] = [treeOf(60), treeOf(60)];
    const most = 100_000;
    const [first, second] = [one, other].map((each) => betterPlaces(each, inColumns(60, 6), most));

    expect(second).toEqual(first);
    expect(other.looked).toBe(one.looked);
    expect(one.looked).toBeGreaterThanOrEqual(most);
    expect(one.looked).toBeLessThan(most + 119 * (60 + 4 * 60));
  });

  describe('of five boxes with one size each', () => {
    const boxes = 5;
    const start = [[0, 1], [2, 3], [4]];

    /** How often a cost is asked for until the search ends. */
    const askedFor = (mostAsked: number): number => {
      const five = search([tall, low, tall, low, tall]);

      betterPlaces(five, start, mostAsked * boxes);

      return five.looked / boxes;
    };

    const forShapes = 1 + boxes;

    it('ends after the swaps of the box that it was reached at', () => {
      expect(askedFor(forShapes + 1)).toBe(forShapes + 4 + forShapes);
      expect(askedFor(forShapes + 5)).toBe(forShapes + 4 + 3 + forShapes);
    });

    it('ends after the moves of the box that it was reached at', () => {
      const forSwaps = 4 + 3 + 2 + 1;
      const forOneMove = 4 + start.length;

      expect(askedFor(forShapes + forSwaps + 1)).toBe(
        forShapes + forSwaps + forOneMove + forShapes,
      );
    });
  });
});
