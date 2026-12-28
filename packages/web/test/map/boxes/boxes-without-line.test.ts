import { describe, expect, it } from 'vitest';
import { zoomInRoom } from '../../../src/map/boxes/arrangement-cost.js';
import { placeWithoutLine } from '../../../src/map/boxes/boxes-without-line.js';
import { areaOf, type BoxesAndLines } from '../../../src/map/boxes/map-area.js';
import type { Size } from '../../../src/map/card-text.js';
import { boxAt } from '../../helpers/box-at.js';
import { overlappingBoxes } from '../../helpers/drawn-lines.js';

const ofSize = (width: number, height: number): Size[] => [{ width, height }];

const low = ofSize(216, 96);

/** One box with a line, of this size. */
const others = (width: number, height: number): BoxesAndLines => ({
  boxes: [boxAt(0, 0, [width, height])],
  lines: [],
});

const none: BoxesAndLines = { boxes: [], lines: [] };

const placesOf = (sizes: readonly (readonly Size[])[], linked: BoxesAndLines): number[][] =>
  placeWithoutLine(sizes, linked).map(({ x, y }) => [x, y]);

describe('the boxes without a line', () => {
  it('stand below a flat map, 96 from it', () => {
    expect(placesOf([low], others(1200, 96))).toEqual([[0, 192]]);
  });

  it('stand beside a tall map, 132 from it', () => {
    expect(placesOf([low], others(216, 600))).toEqual([[348, 0]]);
  });

  it('stand below when the whole map fits as large both ways', () => {
    expect(placesOf([low], others(216, 96))).toEqual([[0, 192]]);
  });

  it('share rows as wide as the map, in their order, with 48 between them', () => {
    expect(placesOf([low, low, low, low, low], others(1000, 96))).toEqual([
      [0, 192],
      [264, 192],
      [528, 192],
      [0, 336],
      [264, 336],
    ]);
  });

  it('fill the width of a wide map, and stay in one column beside a tall one', () => {
    const lows = Array.from({ length: 13 }, () => low);
    const below = placesOf(lows, others(3000, 96));

    expect(below.filter(([, y]) => y === 192)).toHaveLength(11);
    expect(below.at(-1)).toEqual([264, 336]);
    expect(placesOf(lows.slice(0, 5), others(96, 2016))).toEqual(
      [0, 1, 2, 3, 4].map((row) => [228, 144 * row]),
    );
  });

  it('get a row below the highest box of the one before', () => {
    expect(placesOf([low, ofSize(216, 192), low, low], others(744, 96))).toEqual([
      [0, 192],
      [264, 192],
      [528, 192],
      [0, 432],
    ]);
  });

  it('can stand in a row that is wider than the map', () => {
    expect(placesOf([low], others(96, 96))).toEqual([[0, 192]]);
    expect(placesOf([ofSize(2400, 96), low], others(216, 96))).toEqual([
      [0, 192],
      [0, 336],
    ]);
  });

  it('have the room between them in a row of eight', () => {
    const places = placesOf(
      Array.from({ length: 8 }, () => ofSize(216, 2016)),
      none,
    );

    expect(places).toEqual(Array.from({ length: 8 }, (_, i) => [264 * i, 0]));
  });

  it('are the whole map when no box has a line', () => {
    const places = placesOf(
      Array.from({ length: 9 }, () => low),
      none,
    );

    expect(places.slice(0, 4)).toEqual([
      [0, 0],
      [264, 0],
      [528, 0],
      [0, 144],
    ]);
    expect(places.at(-1)).toEqual([528, 288]);
  });

  it('are clear of a line that runs outside of all boxes', () => {
    const lines = [
      {
        points: [
          { x: -24, y: 48 },
          { x: -24, y: -48 },
          { x: 240, y: -48 },
          { x: 240, y: 120 },
        ],
      },
    ];

    expect(placesOf([low], { ...others(216, 96), lines })).toEqual([[-24, 216]]);
    expect(placesOf([low], { ...others(216, 600), lines })).toEqual([[372, -48]]);
  });

  it('stand closer to the others and to each other with a smaller room', () => {
    const closer = (sizes: readonly (readonly Size[])[], linked: BoxesAndLines): number[][] =>
      placeWithoutLine(sizes, linked, { across: 84, down: 72 }).map(({ x, y }) => [x, y]);

    expect(closer([low, low, low, low, low], others(1000, 96))).toEqual([
      [0, 168],
      [252, 168],
      [504, 168],
      [756, 168],
      [0, 300],
    ]);
    expect(closer([low], others(216, 600))).toEqual([[300, 0]]);
  });

  it('are none when each box has a line', () => {
    expect(placesOf([], others(216, 96))).toEqual([]);
  });
});

describe('the sizes of the boxes without a line', () => {
  const inThreeWays = [...ofSize(216, 900), ...ofSize(432, 480), ...ofSize(648, 336)];

  it('have so many columns of files that the whole map fits larger, or as many as there are', () => {
    expect(placeWithoutLine([low, inThreeWays], others(1000, 96))).toEqual([
      { x: 0, y: 192, width: 216, height: 96, shape: 0 },
      { x: 264, y: 192, width: 648, height: 336, shape: 2 },
    ]);
  });

  it('are those with fewer columns of files when more don’t help', () => {
    expect(placeWithoutLine([[...low, ...ofSize(408, 72)]], none)).toEqual([
      { x: 0, y: 0, width: 216, height: 96, shape: 0 },
    ]);
  });

  it('are the first of those that are the same', () => {
    const shapes = [1, 2, 2, 2].map((columns) => ({
      width: 216 * columns,
      height: 1920 / columns,
    }));

    expect(placeWithoutLine([shapes], none).map(({ shape }) => shape)).toEqual([1]);
    expect(
      placeWithoutLine([[...shapes, { width: 648, height: 96 }]], none).map(({ shape }) => shape),
    ).toEqual([4]);
  });

  it('are also tried where only the height is another', () => {
    const asWideAsItsTitle = [...ofSize(432, 1920), ...ofSize(432, 960)];

    expect(placeWithoutLine([asWideAsItsTitle], none)).toEqual([
      { x: 0, y: 0, width: 432, height: 960, shape: 1 },
    ]);
  });

  it('are on the grid', () => {
    expect(placeWithoutLine([ofSize(211.04, 102)], none)).toEqual([
      { x: 0, y: 0, width: 216, height: 120, shape: 0 },
    ]);
  });
});

describe('a map of 14 boxes with one line', () => {
  it('fits at more than 60 %, with no box on top of another', () => {
    const linked: BoxesAndLines = {
      boxes: [boxAt(0, 0, [216, 240]), boxAt(348, 0, [216, 240])],
      lines: [
        {
          points: [
            { x: 216, y: 120 },
            { x: 348, y: 120 },
          ],
        },
      ],
    };
    const inThreeWays = [...ofSize(211, 230), ...ofSize(402, 158), ...ofSize(593, 122)];
    const rows = placeWithoutLine(
      Array.from({ length: 12 }, () => inThreeWays),
      linked,
    );
    const boxes = [...linked.boxes, ...rows];

    expect(rows).toHaveLength(12);
    expect(overlappingBoxes(boxes)).toEqual([]);
    expect(zoomInRoom(areaOf({ boxes, lines: [] }))).toBeGreaterThan(0.6);
  });
});

describe('the area of a map', () => {
  it('has all boxes and lines in it, and the place 0, 0', () => {
    const lines = [
      {
        points: [
          { x: 24, y: -36 },
          { x: 24, y: 300 },
        ],
      },
    ];

    expect(areaOf({ boxes: [boxAt(48, 24, [216, 96])], lines })).toEqual({
      x: 0,
      y: -36,
      width: 264,
      height: 336,
    });
    expect(areaOf(none)).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});
