import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  boxLinesBetween,
  type BoxLine,
  type BoxLines,
  type BoxPair,
} from '../../../src/map/boxes/box-lines.js';
import { CardMode } from '../../../src/map/card-text.js';
import { straightLine, type StraightEnds } from '../../../src/map/boxes/straight-line.js';
import type { Box } from '../../../src/map/layout.js';
import { boxAt } from '../../helpers/box-at.js';
import {
  crossingPairs,
  crossingPlaces,
  linesBehindBoxes,
  linesOnTop,
  type LineOfPlaces,
} from '../../helpers/drawn-lines.js';

const ENOUGH = 2_000_000;

type Places = [x: number, y: number][];

interface RecordedMap {
  boxes: [x: number, y: number, width: number, height: number, columnsOfFiles: number][];
  lines: [from: number, to: number, ...places: Places][];
}

const recorded = JSON.parse(
  readFileSync(path.join(import.meta.dirname, '../../helpers/map-by-folder-places.json'), 'utf8'),
) as Record<CardMode, RecordedMap>;

function linesOfRecorded(mode: CardMode): { boxes: Box[]; pairs: BoxPair[]; drawn: BoxLines } {
  const boxes = recorded[mode].boxes.map(([x, y, width, height]) => boxAt(x, y, [width, height]));
  const pairs = recorded[mode].lines.map(([from, to]): BoxPair => [from, to]);

  return { boxes, pairs, drawn: boxLinesBetween(boxes, pairs, ENOUGH) };
}

const inBothModes = {
  [CardMode.compact]: linesOfRecorded(CardMode.compact),
  [CardMode.detailed]: linesOfRecorded(CardMode.detailed),
};

const placesOf = ({ points }: BoxLine): Places => points.map(({ x, y }) => [x, y]);

const linesOf = ({ lines }: BoxLines, pairs: readonly BoxPair[]): LineOfPlaces[] =>
  lines.flatMap(({ points }, i) => {
    const ends = pairs[i];

    return ends === undefined ? [] : [{ ends, points }];
  });

const linkedWithFirst = (count: number): BoxPair[] =>
  Array.from({ length: count }, (_, i) => [0, i + 1]);

/** So many in a row, and then the next row. */
const rowsOf = (count: number, inRow: number, [right, down]: readonly [number, number]): Box[] =>
  Array.from({ length: count }, (_, i) =>
    boxAt((i % inRow) * right, Math.floor(i / inRow) * down, [216, 96]),
  );

describe.each([CardMode.compact, CardMode.detailed])('the lines of the big change, %s', (mode) => {
  const { boxes: placed, pairs, drawn } = inBothModes[mode];
  const { lines } = recorded[mode];

  it('are those of the trial, point by point', () => {
    expect(drawn.lines.map(placesOf)).toEqual(lines.map(([, , ...places]) => places));
  });

  it('cross no more often than the design allows', () => {
    const made = linesOf(drawn, pairs);

    expect(crossingPairs(made)).toHaveLength(mode === CardMode.compact ? 13 : 14);
    expect(crossingPlaces(made)).toHaveLength(drawn.crossings);
    expect(drawn).toMatchObject(
      mode === CardMode.compact
        ? { crossings: 17, length: 16_392, withoutWay: 0, looked: 282_224 }
        : { crossings: 15, length: 18_984, withoutWay: 0, looked: 277_453 },
    );
  });

  it('run behind no box and on top of no other line', () => {
    const made = linesOf(drawn, pairs);

    expect(linesBehindBoxes(made, placed)).toEqual([]);
    expect(linesOnTop(made)).toEqual([]);
  });
});

describe('the lines between boxes', () => {
  const crossedAtFirst = [boxAt(0, 0), boxAt(372, 0), boxAt(744, 216), boxAt(0, 432)];
  const twoPairs: BoxPair[] = [
    [0, 2],
    [1, 3],
  ];

  it('cross nowhere when nine boxes are linked with their neighbours and around the outside', () => {
    const boxes = rowsOf(9, 3, [348, 192]);
    const pairs: BoxPair[] = [0, 3, 6].flatMap((left): BoxPair[] => [
      [left, left + 1],
      [left + 1, left + 2],
    ]);
    const below: BoxPair[] = [0, 1, 2].flatMap((top): BoxPair[] => [
      [top, top + 3],
      [top + 3, top + 6],
    ]);
    const outside: BoxPair[] = [
      [0, 2],
      [0, 6],
      [2, 8],
      [6, 8],
    ];
    const all = [...pairs, ...below, ...outside];
    const made = linesOf(boxLinesBetween(boxes, all, ENOUGH), all);

    expect(made).toHaveLength(16);
    expect(crossingPlaces(made)).toEqual([]);
    expect(linesBehindBoxes(made, boxes)).toEqual([]);
    expect(linesOnTop(made)).toEqual([]);
  });

  it('leave one long edge around its middle, 24 apart', () => {
    const others = [-216, 48, 312, 576].map((y) => boxAt(1572, y));
    const { lines } = boxLinesBetween(
      [boxAt(0, 0, [1200, 480]), ...others],
      linkedWithFirst(4),
      ENOUGH,
    );

    expect(lines.map((line) => placesOf(line)[0])).toEqual([
      [1200, 216],
      [1200, 240],
      [1200, 264],
      [1200, 288],
    ]);
  });

  it('are drawn once more when all are known, which can save a crossing', () => {
    expect(boxLinesBetween(crossedAtFirst, twoPairs, 0).crossings).toBe(1);
    expect(boxLinesBetween(crossedAtFirst, twoPairs, ENOUGH).crossings).toBe(0);
  });

  it('are the same in any order of the pairs, and with the two boxes of a pair turned around', () => {
    const { boxes: placed, pairs, drawn } = inBothModes[CardMode.compact];
    const turned = pairs.map(([from, to], i): BoxPair => (i % 2 === 0 ? [from, to] : [to, from]));
    const other = boxLinesBetween(placed, [...turned].reverse(), ENOUGH);

    expect(drawn.lines).toHaveLength(29);
    expect({ ...other, lines: [...other.lines].reverse() }).toEqual(drawn);
    expect(boxLinesBetween(placed, pairs, ENOUGH)).toEqual(drawn);
  });

  it('are drawn in the order of the boxes when they are as far apart', () => {
    const boxes = [boxAt(0, 216), boxAt(480, 0), boxAt(480, 432)];
    const pairs: BoxPair[] = [
      [0, 2],
      [0, 1],
    ];

    expect(boxLinesBetween(boxes, pairs, ENOUGH).lines.map(placesOf)).toEqual([
      [
        [120, 336],
        [120, 492],
        [480, 492],
      ],
      [
        [240, 276],
        [600, 276],
        [600, 120],
      ],
    ]);
  });

  it('all get their first search, and no further round begins at the limit', () => {
    const first = boxLinesBetween(crossedAtFirst, twoPairs, 0);
    const last = boxLinesBetween(crossedAtFirst, twoPairs, ENOUGH);
    const { looked } = first;

    expect(first.lines.map(({ hasFreeWay }) => hasFreeWay)).toEqual([true, true]);
    expect(boxLinesBetween(crossedAtFirst, twoPairs, looked)).toEqual(first);
    expect(boxLinesBetween(crossedAtFirst, twoPairs, looked + 1).looked).toBeGreaterThan(looked);
    expect(boxLinesBetween(crossedAtFirst, twoPairs, looked + 1)).toEqual(last);
    expect(boxLinesBetween(crossedAtFirst, twoPairs, last.looked)).toEqual(last);
  });

  it('can’t be drawn to a box that isn’t there', () => {
    expect(() => boxLinesBetween([boxAt(0, 0)], [[0, 1]], ENOUGH)).toThrow('There is no box 1');
  });

  it('are one for two boxes, and none from a box to itself', () => {
    const boxes = [boxAt(0, 0), boxAt(480, 0)];
    const twice: BoxPair[] = [
      [0, 1],
      [1, 0],
    ];

    expect(() => boxLinesBetween(boxes, twice, ENOUGH)).toThrow('Two lines between 0 and 1');
    expect(() => boxLinesBetween(boxes, [[1, 1]], ENOUGH)).toThrow('A line from 1 to itself');
  });
});

describe('a line without a free way', () => {
  /** One small box, and so many others around it that are all linked with it. */
  function around(count: number): { boxes: Box[]; pairs: BoxPair[]; drawn: BoxLines } {
    const spots = rowsOf(35, 7, [348, 240]);
    const boxes = [...spots.splice(17, 1), ...spots.slice(0, count)];
    const pairs = linkedWithFirst(count);

    return { boxes, pairs, drawn: boxLinesBetween(boxes, pairs, ENOUGH) };
  }

  it('is there with its mark, and lies on top of no other', () => {
    const { boxes, pairs, drawn } = around(32);
    const made = linesOf(drawn, pairs);
    const free = made.filter((_, i) => drawn.lines[i]?.hasFreeWay);

    expect(made).toHaveLength(32);
    expect(free).toHaveLength(28);
    expect(drawn).toMatchObject({ withoutWay: 4, length: 21_972, looked: 276_157 });
    expect(linesOnTop(made)).toEqual([]);
    expect(linesBehindBoxes(free, boxes)).toEqual([]);
  });

  it('is rare: with 28 others every one finds a way', () => {
    const { boxes, pairs, drawn } = around(28);
    const made = linesOf(drawn, pairs);

    expect(made).toHaveLength(28);
    expect(drawn.withoutWay).toBe(0);
    expect(linesBehindBoxes(made, boxes)).toEqual([]);
    expect(linesOnTop(made)).toEqual([]);
  });

  it('is searched again in every round, and the same in any order of the pairs', () => {
    const small = (x: number, y: number): Box => boxAt(x, y, [48, 48]);
    const others = Array.from({ length: 14 }, (_, i) =>
      small((i % 5) * 180, Math.floor(i / 5) * 180),
    );
    const boxes = [...others, small(360, 540)];
    const drawn = boxLinesBetween(
      boxes,
      others.map((_, i): BoxPair => [i, 14]),
      ENOUGH,
    );
    const turned = boxLinesBetween(boxes, others.map((_, i): BoxPair => [14, i]).reverse(), ENOUGH);

    expect(drawn).toMatchObject({ withoutWay: 2, looked: 277_773 });
    expect({ ...turned, lines: [...turned.lines].reverse() }).toEqual(drawn);
  });

  it('runs 36 pixels straight out of both boxes, and between these ends in one piece', () => {
    const { drawn } = around(32);
    const straight = drawn.lines.filter(({ hasFreeWay }) => !hasFreeWay).map(placesOf);

    expect(straight).toEqual([
      [
        [1044, 522],
        [1008, 522],
        [252, 42],
        [216, 42],
      ],
      [
        [1260, 534],
        [1296, 534],
        [2052, 42],
        [2088, 42],
      ],
      [
        [1260, 522],
        [1296, 522],
        [2052, 762],
        [2088, 762],
      ],
      [
        [1044, 534],
        [1008, 534],
        [252, 1002],
        [216, 1002],
      ],
    ]);
  });

  it('leaves by a side when 72 pixels are between the boxes, else by the top or bottom', () => {
    const tooFar = 39_600;
    const between = (...boxes: Box[]): Places[] =>
      boxLinesBetween(boxes, [[0, 1]], ENOUGH).lines.map(placesOf);

    expect(between(boxAt(0, 0), boxAt(300, tooFar))).toEqual([
      [
        [114, 120],
        [114, 156],
        [414, tooFar - 36],
        [414, tooFar],
      ],
    ]);
    expect(between(boxAt(312, 0), boxAt(0, tooFar))).toEqual([
      [
        [312, 54],
        [270, 54],
        [282, tooFar + 54],
        [240, tooFar + 54],
      ],
    ]);
  });

  it('has a row or a column of its own, also far from its boxes', () => {
    const boxes = [
      boxAt(1044, 480, [216, 96]),
      boxAt(3000, 492, [216, 96]),
      boxAt(3348, 492, [216, 96]),
    ];
    const ends: StraightEnds = [];
    const made = linkedWithFirst(2).map((pair): LineOfPlaces => ({
      ends: pair,
      points: straightLine(boxes, pair, ends),
    }));

    expect(made.map(({ points }) => points.at(-1))).toEqual([
      { x: 3000, y: 534 },
      { x: 3348, y: 546 },
    ]);
    expect(linesOnTop(made)).toEqual([]);
  });

  it('takes a free place at its box before one that is only free in its row', () => {
    const inOneRow = [boxAt(3000, 480, [216, 96]), boxAt(3348, 480, [216, 96])];
    const users = [0, 1, 2, 3, 4].map((i) => boxAt(0, 1200 + i * 240));
    const ends: StraightEnds = [];
    const made = [0, 1, 1, 1, 0].map((used, i): LineOfPlaces => ({
      ends: [used, i + 2],
      points: straightLine([...inOneRow, ...users], [used, i + 2], ends),
    }));

    expect(made.map(({ points }) => points[0]?.y)).toEqual([522, 534, 510, 546, 534]);
    expect(linesOnTop(made)).toEqual([]);
  });

  it('never runs in the middle between two boxes, where other lines do', () => {
    const boxes = [boxAt(312, 0), boxAt(0, 39_600), boxAt(156, 3000), boxAt(156, 3600)];
    const pairs: BoxPair[] = [
      [0, 1],
      [2, 3],
    ];
    const drawn = boxLinesBetween(boxes, pairs, ENOUGH);

    expect(drawn.lines.map(({ hasFreeWay }) => hasFreeWay)).toEqual([false, true]);
    expect(linesOnTop(linesOf(drawn, pairs))).toEqual([]);
  });

  it('has only its two ends when they are level', () => {
    expect(straightLine([boxAt(0, 0), boxAt(960, 0)], [0, 1], [])).toEqual([
      { x: 240, y: 54 },
      { x: 960, y: 54 },
    ]);
    expect(straightLine([boxAt(0, 0), boxAt(0, 960)], [0, 1], [])).toEqual([
      { x: 114, y: 120 },
      { x: 114, y: 960 },
    ]);
  });

  it('shares its place at an edge only when none is left halfway between two others', () => {
    const others = rowsOf(18, 2, [372, 192]).map((box) => ({ ...box, x: box.x + 300 }));
    const { lines } = boxLinesBetween(
      [boxAt(0, 480, [48, 48]), ...others],
      linkedWithFirst(18),
      ENOUGH,
    );
    const starts = lines.filter(({ hasFreeWay }) => !hasFreeWay).map((line) => placesOf(line)[0]);

    expect(starts.map((start) => start?.[0])).toEqual([48, 48, 48, 48, 48, 48]);
    expect(starts.map((start) => start?.[1]).sort((a = 0, b = 0) => a - b)).toEqual([
      486, 498, 498, 510, 510, 522,
    ]);
  });

  it('stays around the middle of an edge, like the other lines', () => {
    const others = rowsOf(22, 2, [372, 192]).map((box) => ({ ...box, x: box.x + 300 }));
    const { lines } = boxLinesBetween(
      [boxAt(0, 456, [48, 96]), ...others],
      linkedWithFirst(22),
      ENOUGH,
    );
    const starts = lines.filter(({ hasFreeWay }) => !hasFreeWay).map((line) => placesOf(line)[0]);

    expect(starts.map((start) => (start?.[1] ?? 0) - 456).sort((a, b) => a - b)).toEqual([
      30, 42, 42, 54, 54, 66,
    ]);
  });
});
