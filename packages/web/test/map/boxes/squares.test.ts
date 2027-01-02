import { describe, expect, it } from 'vitest';
import {
  getHeightBelowName,
  placeSquares,
  getWidthBesideName,
} from '../../../src/map/boxes/squares.js';
import type { Box } from '../../../src/map/layout.js';
import { overlappingBoxes } from '../../helpers/drawn-lines.js';

/** Of a file that has eight squares in a full row. */
const WIDTH = 102;
const BELOW = 25;
const HEIGHT = 28;
/** The line with the name, from the upper edge of the file. */
const NAME_ENDS = 24;

const placesOf = (count: number, atEnd = 0): Box[] =>
  placeSquares(count, { width: WIDTH, below: BELOW, atEnd });

/** From the left of each row, by how far down it is. */
const rowsOf = (places: readonly Box[]): number[][] =>
  [...new Set(places.map(({ y }) => y))].map((row) =>
    places.filter(({ y }) => y === row).map(({ x }) => x),
  );

const FULL_ROW = [8, 19, 30, 41, 52, 63, 74, 85];

describe('the squares of a file', () => {
  it('are none for no card', () => {
    expect(placesOf(0)).toEqual([]);
    expect([getWidthBesideName(0), getHeightBelowName(0, WIDTH)]).toEqual([0, 0]);
  });

  it('stand at the right end of the row of the name, up to five', () => {
    expect(placesOf(1)).toEqual([{ x: 85, y: 10, width: 9, height: 9 }]);
    expect(rowsOf(placesOf(5))).toEqual([[41, 52, 63, 74, 85]]);
    expect([1, 5].map(getWidthBesideName)).toEqual([9, 53]);
    expect([1, 5].map((count) => getHeightBelowName(count, WIDTH))).toEqual([0, 0]);
  });

  it('leave the end of that row to a ring', () => {
    expect(rowsOf(placesOf(2, 16))).toEqual([[58, 69]]);
  });

  it.each([
    { count: 6, rows: [FULL_ROW.slice(0, 6)] },
    { count: 8, rows: [FULL_ROW] },
    { count: 9, rows: [FULL_ROW, [8]] },
    { count: 28, rows: [FULL_ROW, FULL_ROW, FULL_ROW, FULL_ROW.slice(0, 4)] },
  ])('begin below the name for more, in as many rows as they need: $count', ({ count, rows }) => {
    const places = placesOf(count);

    expect(rowsOf(places)).toEqual(rows);
    expect(places[0]?.y).toBe(BELOW);
    expect(getWidthBesideName(count)).toBe(0);
    expect(getHeightBelowName(count, WIDTH)).toBe(11 * rows.length);
  });

  it.each([1, 5, 6, 8, 9, 28])(
    'are all inside the file, on top of no other and not on the name: %i',
    (count) => {
      const places = placesOf(count);
      const nameEnds = WIDTH - 16 - getWidthBesideName(count);

      expect(places).toHaveLength(count);
      expect(overlappingBoxes(places)).toEqual([]);

      for (const { x, y, width, height } of places) {
        expect([x >= 8, x + width <= WIDTH - 8]).toEqual([true, true]);
        expect(y + height).toBeLessThan(HEIGHT + getHeightBelowName(count, WIDTH));
        expect(y >= NAME_ENDS || x >= nameEnds).toBe(true);
      }
    },
  );

  it('have a row for each in a file that is too narrow for two', () => {
    const narrow = { width: 30, below: BELOW, atEnd: 0 };

    expect(rowsOf(placeSquares(6, narrow))).toEqual([[8], [8], [8], [8], [8], [8]]);
    expect(rowsOf(placeSquares(6, { ...narrow, width: 20 }))).toHaveLength(6);
  });
});
