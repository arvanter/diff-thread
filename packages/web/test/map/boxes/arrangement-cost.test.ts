import { describe, expect, it } from 'vitest';
import {
  arrangementCost,
  linkWeight,
  zoomInRoom,
  type BoxLink,
} from '../../../src/map/boxes/arrangement-cost.js';
import { roomForBoxes, type PlacedColumns } from '../../../src/map/boxes/columns.js';

/** Boxes of 216 × 96 with their left top corners there. */
function boxesAt(corners: readonly (readonly [number, number])[]): PlacedColumns {
  const placed = roomForBoxes(corners.length);

  placed.x.set(corners.map(([x]) => x));
  placed.y.set(corners.map(([, y]) => y));
  placed.widths.fill(216);
  placed.heights.fill(96);

  return placed;
}

const link = (first: number, second: number): BoxLink => ({
  first,
  second,
  toSecond: 1,
  toFirst: 0,
});

describe('the weight of a line', () => {
  it.each([
    [1, 1],
    [2, 2],
    [3, 2.5],
    [4, 3],
    [6, 3.5],
    [8, 4],
    [100, 7.5625],
  ])('of %i links is %f', (links, weight) => {
    expect(linkWeight(links)).toBe(weight);
  });
});

describe('the zoom at which a map fits', () => {
  it('is that of the side that needs the smaller one, with 24 pixels around the map', () => {
    expect(zoomInRoom({ width: 2732, height: 100 })).toBe(0.5);
    expect(zoomInRoom({ width: 100, height: 1214 })).toBe(0.5);
  });

  it('is at most 1', () => {
    expect(zoomInRoom({ width: 1342, height: 583 })).toBe(1);
    expect(zoomInRoom({ width: 0, height: 0 })).toBe(1);
  });
});

describe('what a map costs', () => {
  it('is the average of its lines, each with its weight, and what its zoom costs', () => {
    const placed = boxesAt([
      [0, 0],
      [348, 0],
      [348, 192],
    ]);
    const links = [link(0, 1), link(0, 2)];

    expect(arrangementCost({ ...placed, width: 564, height: 288 }, links, [2, 1])).toBeCloseTo(
      (2 * 348 + (348 + 192 + 60)) / 2 / 90 + 60,
      10,
    );
    expect(arrangementCost({ ...placed, width: 2732, height: 288 }, links, [2, 1])).toBeCloseTo(
      (2 * 348 + (348 + 192 + 60)) / 2 / 90 + 120,
      10,
    );
  });

  it('measures from the middle of a box to the middle of the other', () => {
    const placed = boxesAt([
      [0, 0],
      [600, 0],
    ]);

    placed.widths.set([400, 100]);
    placed.heights.set([300, 100]);

    expect(arrangementCost(placed, [link(0, 1)], [1])).toBeCloseTo((450 + 100 + 60) / 90 + 60, 10);
  });

  it('counts a bend for two boxes that are more than 40 apart both ways', () => {
    const lineTo = (x: number, y: number): number =>
      (arrangementCost(
        boxesAt([
          [0, 0],
          [x, y],
        ]),
        [link(0, 1)],
        [1],
      ) -
        60) *
      90;

    expect(lineTo(40, 400)).toBeCloseTo(440, 8);
    expect(lineTo(400, -40)).toBeCloseTo(440, 8);
    expect(lineTo(41, 400)).toBeCloseTo(501, 8);
    expect(lineTo(-400, 41)).toBeCloseTo(501, 8);
  });

  it('is only what the zoom costs without a line', () => {
    expect(arrangementCost(boxesAt([[0, 0]]), [], [])).toBe(60);
  });
});
