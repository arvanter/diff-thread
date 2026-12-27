import { describe, expect, it } from 'vitest';
import { boxAt } from './helpers/box-at.js';
import {
  crossingPairs,
  crossingPlaces,
  linesBehindBoxes,
  linesOnTop,
  overlappingBoxes,
  type LineOfPlaces,
} from './helpers/drawn-lines.js';

type Places = readonly (readonly [x: number, y: number])[];

const line = (ends: LineOfPlaces['ends'], ...places: Places): LineOfPlaces => ({
  ends,
  points: places.map(([x, y]) => ({ x, y })),
});

const level = line([0, 1], [0, 60], [240, 60]);

describe('the pairs of lines that cross', () => {
  it('are found where two lines cut each other, level, upright or slanted', () => {
    const upright = line([2, 3], [120, 0], [120, 120]);
    const slanted = line([4, 5], [0, 0], [36, 0], [204, 120], [240, 120]);

    expect(crossingPairs([level, upright, slanted])).toEqual([
      [0, 1],
      [0, 2],
      [1, 2],
    ]);
  });

  it('are found where a line only touches another one, at its end or its corner', () => {
    expect(crossingPairs([level, line([2, 3], [120, 60], [120, 120])])).toEqual([[0, 1]]);
    expect(crossingPairs([level, line([2, 3], [60, 0], [120, 60], [180, 0])])).toEqual([[0, 1]]);
  });

  it('count once, however often they cross', () => {
    const twice = line([2, 3], [60, 0], [60, 120], [180, 120], [180, 0]);

    expect(crossingPairs([level, twice])).toEqual([[0, 1]]);
  });

  it('are none that share a box, that pass each other, or that run in one direction', () => {
    expect(crossingPairs([level, line([1, 2], [120, 0], [120, 120])])).toEqual([]);
    expect(crossingPairs([level, line([2, 3], [252, 0], [252, 120])])).toEqual([]);
    expect(crossingPairs([level, line([2, 3], [252, 60], [480, 60])])).toEqual([]);
    expect(crossingPairs([level, line([2, 3], [0, 72], [240, 72])])).toEqual([]);
  });
});

describe('the places where lines cross', () => {
  it('are one for each, also for lines that share a box', () => {
    const twice = line([1, 3], [60, 0], [60, 120], [180, 120], [180, 0]);

    expect(crossingPlaces([level, twice])).toEqual([
      { x: 60, y: 60 },
      { x: 180, y: 60 },
    ]);
  });

  it('are none where a line crosses itself', () => {
    expect(
      crossingPlaces([line([0, 1], [0, 60], [240, 60], [240, 0], [120, 0], [120, 120])]),
    ).toEqual([]);
  });
});

describe('the lines on top of each other', () => {
  it('are found on the same way, level, upright or slanted, also at a box of both', () => {
    const slanted = line([2, 3], [0, 0], [240, 120]);

    expect(linesOnTop([level, line([0, 2], [0, 60], [36, 60], [36, 0])])).toEqual([[0, 1]]);
    expect(linesOnTop([line([0, 1], [0, 0], [0, 60]), line([2, 3], [0, 48], [0, 120])])).toEqual([
      [0, 1],
    ]);
    expect(linesOnTop([slanted, line([4, 5], [120, 60], [360, 180])])).toEqual([[0, 1]]);
  });

  it('are none that cross, that follow each other, or that run beside each other', () => {
    expect(linesOnTop([level, line([2, 3], [120, 0], [120, 120])])).toEqual([]);
    expect(linesOnTop([level, line([2, 3], [240, 60], [480, 60])])).toEqual([]);
    expect(linesOnTop([level, line([2, 3], [0, 66], [240, 66])])).toEqual([]);
  });
});

describe('the boxes on top of each other', () => {
  it('are found, also one inside another, but not two that only touch', () => {
    const [large, inside] = [boxAt(0, 0, [240, 240]), boxAt(96, 96, [48, 48])];
    const [beside, below, apart] = [boxAt(240, 0), boxAt(0, 240), boxAt(960, 960)];

    expect(
      overlappingBoxes([large, beside, below, apart, inside, boxAt(-12, 96, [24, 24])]),
    ).toEqual([
      [0, 4],
      [0, 5],
    ]);
  });
});

describe('the lines behind a box', () => {
  const boxes = [boxAt(-240, 0), boxAt(240, 0), boxAt(60, 36, [120, 48])];

  it('are found behind any box, also one of their own', () => {
    const upright = line([0, 1], [120, 0], [120, 120]);
    const slanted = line([0, 1], [0, 0], [240, 120]);

    expect(linesBehindBoxes([level, upright, slanted], boxes)).toEqual([
      [0, 2],
      [1, 2],
      [2, 2],
    ]);
    expect(linesBehindBoxes([line([0, 1], [-60, 12], [240, 12])], boxes)).toEqual([[0, 0]]);
  });

  it('are none that only follow its edge or pass its corner', () => {
    expect(linesBehindBoxes([line([0, 1], [0, 36], [240, 36])], boxes)).toEqual([]);
    expect(linesBehindBoxes([line([0, 1], [0, 72], [96, 120])], boxes)).toEqual([]);
  });
});
