import { describe, expect, it } from 'vitest';
import type { BoxPair } from '../../../src/map/boxes/box-lines.js';
import { straightGuess } from '../../../src/map/boxes/straight-guess.js';
import type { Box } from '../../../src/map/layout.js';
import { boxAt } from '../../helpers/box-at.js';

const linked = (...pairs: BoxPair[]): { first: number; second: number }[] =>
  pairs.map(([first, second]) => ({ first, second }));

/** Four boxes whose middles are the corners of a square: 0 and 1 above, 2 and 3 below. */
const square = [
  boxAt(0, 0, [24, 24]),
  boxAt(240, 0, [24, 24]),
  boxAt(0, 240, [24, 24]),
  boxAt(240, 240, [24, 24]),
];

describe('the guess with straight lines', () => {
  it('is nothing for lines that stay clear of each other and of all boxes', () => {
    expect(straightGuess(square, linked([0, 1], [2, 3]))).toBe(0);
    expect(straightGuess(square, [])).toBe(0);
  });

  it('counts 1 for two lines that cross, in whichever way they run', () => {
    expect(straightGuess(square, linked([0, 3], [1, 2]))).toBe(1);
    expect(straightGuess(square, linked([3, 0], [1, 2]))).toBe(1);
    expect(straightGuess(square, linked([1, 2], [0, 3]))).toBe(1);
  });

  it('counts each pair of lines that cross', () => {
    const three = [0, 120, 240].flatMap((x) => [
      boxAt(x, 0, [24, 24]),
      boxAt(240 - x, 480, [24, 24]),
    ]);

    expect(straightGuess(three, linked([0, 1], [2, 3], [4, 5]))).toBe(3);
  });

  it('leaves out two lines that share a box', () => {
    expect(straightGuess(square, linked([0, 3], [0, 1], [1, 3], [2, 3]))).toBe(0);
  });

  it('counts two lines that only touch', () => {
    const boxes = [
      boxAt(0, 0, [24, 24]),
      boxAt(240, 0, [24, 24]),
      boxAt(120, 0, [24, 24]),
      boxAt(120, 240, [24, 24]),
    ];

    expect(straightGuess(boxes, linked([0, 1]))).toBe(1);
    expect(straightGuess(boxes, linked([0, 1], [2, 3]))).toBe(2);
  });

  it('counts 1 for each box that a line passes, but not for those at its ends', () => {
    const inARow = [0, 120, 240, 360].map((x) => boxAt(x, 0, [48, 48]));
    const below = [0, 120, 240, 360].map((y) => boxAt(0, y, [48, 48]));

    for (const boxes of [inARow, below]) {
      expect(straightGuess(boxes, linked([0, 1]))).toBe(0);
      expect(straightGuess(boxes, linked([0, 2]))).toBe(1);
      expect(straightGuess(boxes, linked([3, 0]))).toBe(2);
    }
  });

  it('counts a box that a line passes only at a corner', () => {
    const ends = [boxAt(0, 0, [24, 24]), boxAt(240, 240, [24, 24])];
    const above = (x: number): Box[] => [...ends, boxAt(x, 36, [96, 96])];
    const below = (x: number): Box[] => [...ends, boxAt(x, 132, [96, 96])];

    expect([above(132), below(36)].map((boxes) => straightGuess(boxes, linked([0, 1])))).toEqual([
      1, 1,
    ]);
    expect([above(144), below(24)].map((boxes) => straightGuess(boxes, linked([0, 1])))).toEqual([
      0, 0,
    ]);
  });

  it('counts a box with a corner on a line that rises', () => {
    const ends = [boxAt(0, 240, [24, 24]), boxAt(240, 0, [24, 24])];

    expect(straightGuess([...ends, boxAt(132, 132, [96, 96])], linked([0, 1]))).toBe(1);
    expect(straightGuess([...ends, boxAt(144, 132, [96, 96])], linked([0, 1]))).toBe(0);
  });

  it('counts a box that a line runs along', () => {
    const acrossAt12 = [boxAt(0, 0, [24, 24]), boxAt(480, 0, [24, 24])];
    const downAt12 = [boxAt(0, 0, [24, 24]), boxAt(0, 480, [24, 24])];
    const guesses = [
      [...acrossAt12, boxAt(240, 12, [48, 48])],
      [...acrossAt12, boxAt(240, -36, [48, 48])],
      [...downAt12, boxAt(12, 240, [48, 48])],
      [...downAt12, boxAt(-36, 240, [48, 48])],
    ].map((boxes) => straightGuess(boxes, linked([0, 1])));

    expect(guesses).toEqual([1, 1, 1, 1]);
  });

  it('leaves out a box that stands in line with a line but beyond its end', () => {
    const inARow = [0, 120, 240].map((x) => boxAt(x, 0, [48, 48]));

    expect(straightGuess(inARow, linked([0, 1]))).toBe(0);
    expect(straightGuess(inARow, linked([1, 2]))).toBe(0);
  });
});
