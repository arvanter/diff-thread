import { describe, expect, it } from 'vitest';
import type { Size } from '../../../src/map/card-text.js';
import type { BoxLink } from '../../../src/map/boxes/arrangement-cost.js';
import { placeLinkedBoxes, type LinkedBoxes } from '../../../src/map/boxes/linked-boxes.js';
import {
  crossingPairs,
  linesBehindBoxes,
  linesOnTop,
  overlappingBoxes,
  type LineOfPlaces,
} from '../../helpers/drawn-lines.js';

const ofSize = (width: number, height: number): Size[] => [{ width, height }];

const low = ofSize(216, 96);

/** For each height a box that can also be about twice as wide and half as tall. */
const inTwoShapes = (...heights: number[]): Size[][] =>
  heights.map((height) => [...ofSize(216, height), ...ofSize(408, height / 2)]);

/** The numbers say how many links lead to the second box, and how many to the first. */
const link = (
  first: number,
  second: number,
  [toSecond, toFirst]: readonly [number, number] = [1, 0],
): BoxLink => ({
  first,
  second,
  toSecond,
  toFirst,
});

const back = [0, 1] as const;

const linesOf = ({ lines }: LinkedBoxes, links: readonly BoxLink[]): LineOfPlaces[] =>
  links.map(({ first, second }, i) => ({
    ends: [first, second],
    points: lines[i]?.points ?? [],
  }));

const withoutWay = ({ lines }: LinkedBoxes): number =>
  lines.filter(({ hasFreeWay }) => !hasFreeWay).length;

/** How far the second column stands from the first, and the second box of the first one from the one above. */
function roomIn({ columns, boxes }: LinkedBoxes): { across: number; down: number } {
  const [first = [], second = []] = columns.map((column) =>
    column.flatMap((box) => boxes[box] ?? []),
  );
  const right = Math.max(...first.map(({ x, width }) => x + width));

  return {
    across: Math.min(...second.map(({ x }) => x)) - right,
    down: (first[1]?.y ?? 0) - (first[0]?.y ?? 0) - (first[0]?.height ?? 0),
  };
}

/** Box 0 at one place in columns of so many boxes, and all others linked with it. */
function usedByAll(
  hub: Size[],
  others: number,
  { inColumn, columnCount }: { inColumn: number; columnCount: number },
): { sizes: Size[][]; links: BoxLink[]; columns: number[][] } {
  const inEach = Math.ceil(others / columnCount);
  const numbers = Array.from({ length: others }, (_, i) => i + 1);
  const columns = Array.from({ length: columnCount }, (_, column) => [
    ...(column === inColumn ? [0] : []),
    ...numbers.slice(column * inEach, (column + 1) * inEach),
  ]);

  return {
    sizes: [hub, ...numbers.map(() => low)],
    links: numbers.map((box) => link(0, box, back)),
    columns,
  };
}

const inThirdOfFive = { inColumn: 2, columnCount: 5 };

describe('the columns of the linked boxes', () => {
  const three = [ofSize(216, 384), ofSize(216, 384), ofSize(216, 384)];

  it('have the users on the left, whatever the order of the boxes', () => {
    expect(placeLinkedBoxes(three, [link(0, 1), link(1, 2)]).columns).toEqual([[0], [1], [2]]);
    expect(placeLinkedBoxes(three, [link(0, 1, back), link(1, 2, back)]).columns).toEqual([
      [2],
      [1],
      [0],
    ]);
  });

  it('are turned around for one heavy line, but not for one that goes both ways', () => {
    const toTheRight = [link(0, 2), link(1, 2)];

    expect(placeLinkedBoxes(three, [link(0, 1, [0, 8]), ...toTheRight]).columns).toEqual([
      [2],
      [1],
      [0],
    ]);
    expect(placeLinkedBoxes(three, [link(0, 1, [1, 7]), ...toTheRight]).columns).toEqual([
      [0],
      [1],
      [2],
    ]);
  });

  it('stay as they are when as much runs to the left as to the right', () => {
    const tall = ofSize(216, 480);
    const wideAndNarrow = [ofSize(600, 432), ofSize(48, 480), ofSize(600, 384)];
    const bothWays = [1, 1] as const;

    expect(placeLinkedBoxes([tall, tall], [link(0, 1, bothWays)]).columns).toEqual([[0], [1]]);
    expect(
      placeLinkedBoxes(wideAndNarrow, [link(2, 0, [4, 4]), link(0, 1), link(1, 2)]).columns,
    ).toEqual([[0], [1], [2]]);
  });

  it('are asked for their users as they stand, and not as other columns did', () => {
    const sizes = [ofSize(96, 192), ofSize(216, 528), ofSize(408, 96), ofSize(600, 144)];

    expect(
      placeLinkedBoxes(sizes, [link(0, 2), link(1, 3, [0, 2]), link(2, 3, [2, 0])]).columns,
    ).toEqual([[2, 3], [1], [0]]);
  });

  it('are at most six', () => {
    const sizes = Array.from({ length: 14 }, () => ofSize(216, 480));
    const links = Array.from({ length: 13 }, (_, i) => link(i, i + 1));

    expect(placeLinkedBoxes(sizes, links).columns).toHaveLength(6);
  });

  it('can be one for two boxes', () => {
    const { columns, boxes } = placeLinkedBoxes([low, low], [link(0, 1)]);

    expect(columns).toEqual([[0, 1]]);
    expect(boxes).toEqual([
      { x: 0, y: 0, width: 216, height: 96, shape: 0 },
      { x: 0, y: 192, width: 216, height: 96, shape: 0 },
    ]);
  });

  it('are the fewer ones of two maps that cost the same', () => {
    expect(placeLinkedBoxes([low, low], []).columns).toEqual([[0, 1]]);
  });

  it('are two for two tall boxes', () => {
    const tall = ofSize(216, 480);

    expect(placeLinkedBoxes([tall, tall], [link(0, 1)]).columns).toEqual([[0], [1]]);
  });

  it('are none without a box', () => {
    expect(placeLinkedBoxes([], [])).toEqual({ columns: [], boxes: [], lines: [] });
  });
});

describe('the shape of a linked box', () => {
  const [narrow, wide, widest] = [
    { width: 216, height: 900 },
    { width: 430, height: 470 },
    { width: 640, height: 330 },
  ];

  it('is the one that makes the whole map cheapest, on the grid', () => {
    const { boxes } = placeLinkedBoxes(
      [[narrow, wide, widest], low, low],
      [link(0, 1), link(0, 2)],
    );

    expect(boxes[0]).toMatchObject({ width: 432, height: 480, shape: 1 });
  });

  it('is chosen again until a round changes nothing', () => {
    const tall = [ofSize(216, 624), ofSize(408, 336), ofSize(600, 240)].flat();
    const small = [ofSize(216, 240), ofSize(408, 144), ofSize(600, 144)].flat();
    const { columns, boxes } = placeLinkedBoxes(
      [tall, small, tall],
      [link(0, 2, [3, 3]), link(1, 2, [3, 0])],
      { columns: [[0], [1, 2]] },
    );

    expect(columns).toEqual([[0], [1, 2]]);
    expect(boxes.map(({ shape }) => shape)).toEqual([1, 1, 1]);
  });

  it('depends on all links between two boxes, both ways', () => {
    const [first, second, third] = [
      [576, 384, 192],
      [624, 384, 288],
      [624, 624, 288],
    ].map((heights) => heights.map((height, i) => ({ width: 216 + 192 * i, height })));
    const links = [link(0, 1, [4, 5]), link(0, 2, [4, 1]), link(1, 2, [2, 4])];

    expect(placeLinkedBoxes([first ?? [], second ?? [], third ?? []], links).columns).toEqual([
      [0],
      [1],
      [2],
    ]);
  });

  it('stays the first when another one is no better', () => {
    const { boxes } = placeLinkedBoxes([[narrow, narrow], low], [link(0, 1)]);

    expect(boxes[0]).toMatchObject({ shape: 0 });
  });
});

describe('columns that are given', () => {
  it('keep their boxes and their order, also when most lines run to the left', () => {
    const columns = [[1, 0], [2]];
    const links = [link(0, 2, back), link(1, 2, back)];

    expect(placeLinkedBoxes([low, low, low], links, { columns }).columns).toEqual(columns);
  });

  it('have to hold each box once', () => {
    const placeIn = (columns: number[][]) => () =>
      placeLinkedBoxes([low, low], [link(0, 1)], { columns });

    expect(placeIn([[0]])).toThrow('each of 2 boxes once');
    expect(placeIn([[0, 1], [1]])).toThrow('each of 2 boxes once');
    expect(placeIn([[0], [2]])).toThrow('each of 2 boxes once');
    expect(placeIn([[0], [], [1]])).toThrow('is empty');
  });
});

describe('more room between the boxes', () => {
  it('comes when a line finds no way, and is the least that helps', () => {
    const { sizes, links, columns } = usedByAll(low, 27, inThirdOfFive);
    const map = placeLinkedBoxes(sizes, links, { columns });

    expect(roomIn(map)).toEqual({ across: 204, down: 144 });
    expect(withoutWay(map)).toBe(0);
    expect(map.columns).toEqual(columns);
  });

  it('is tried once when the limit is reached at once', () => {
    const { sizes, links, columns } = usedByAll(low, 27, inThirdOfFive);
    const map = placeLinkedBoxes(sizes, links, { columns, mostLooked: 0 });

    expect(roomIn(map)).toEqual({ across: 204, down: 144 });
    expect(withoutWay(map)).toBe(0);
  });

  it('gets no further step after the limit, though a line has no way yet', () => {
    const { sizes, links, columns } = usedByAll(low, 27, { inColumn: 0, columnCount: 5 });
    const map = placeLinkedBoxes(sizes, links, { columns, mostLooked: 0 });

    expect(roomIn(map)).toEqual({ across: 204, down: 144 });
    expect(withoutWay(map)).toBeGreaterThan(0);
  });

  it('shares its limit with the lines that were drawn before', () => {
    const { sizes, links, columns } = usedByAll(low, 27, { inColumn: 0, columnCount: 5 });
    const map = placeLinkedBoxes(sizes, links, { columns, mostLooked: 400_000 });

    expect(roomIn(map)).toEqual({ across: 204, down: 144 });
    expect(withoutWay(map)).toBe(6);
  });

  it('lets the boxes choose their shapes again', () => {
    const { sizes, links, columns } = usedByAll(low, 27, inThirdOfFive);
    const either = [...ofSize(216, 312), ...ofSize(264, 96)];
    const map = placeLinkedBoxes(
      sizes.map((shapes, box) => (box === 3 ? either : shapes)),
      links,
      { columns, mostLooked: 0 },
    );

    expect(roomIn(map).across).toBe(204);
    expect(map.boxes[3]).toMatchObject({ height: 312, shape: 0 });
  });

  it('is that of the fewest lines without a way, and the least of equal ones', () => {
    const { sizes, links, columns } = usedByAll(low, 27, { inColumn: 0, columnCount: 5 });
    const map = placeLinkedBoxes(sizes, links, { columns, mostLooked: 600_000 });

    expect(roomIn(map)).toEqual({ across: 276, down: 192 });
    expect(withoutWay(map)).toBe(5);
  });

  it('doesn’t come when it helps no line', () => {
    const { sizes, links, columns } = usedByAll(ofSize(48, 48), 14, {
      inColumn: 1,
      columnCount: 3,
    });
    const map = placeLinkedBoxes(sizes, links, { columns, mostLooked: 300_000 });

    expect(roomIn(map)).toEqual({ across: 132, down: 96 });
    expect(withoutWay(map)).toBe(2);
  });
});

describe('a smaller room between the boxes', () => {
  const gaps = { across: 84, down: 72 };

  it('brings the same boxes closer together, in the same columns', () => {
    const links = [link(0, 1), link(0, 2)];
    const columns = [[0], [1, 2]];
    const map = placeLinkedBoxes([low, low, low], links, { columns });
    const closer = placeLinkedBoxes([low, low, low], links, { columns, gaps });

    expect(closer.columns).toEqual(columns);
    expect(closer.boxes.map(({ x }) => x)).toEqual([0, 300, 300]);
    expect(map.boxes.map(({ x }) => x)).toEqual([0, 348, 348]);
    expect((closer.boxes[2]?.y ?? 0) - (closer.boxes[1]?.y ?? 0)).toBe(96 + 72);
  });

  it('gets wider from there when a line finds no way', () => {
    const { sizes, links, columns } = usedByAll(low, 27, inThirdOfFive);
    const map = placeLinkedBoxes(sizes, links, { columns, gaps });
    const { across, down } = roomIn(map);

    expect((across - gaps.across) / 72).toBe((down - gaps.down) / 48);
    expect(across).toBeGreaterThan(gaps.across);
    expect(withoutWay(map)).toBe(0);
  });
});

describe('the choice among the places that were found', () => {
  it('is that of the cheapest drawing, also when it is the third', () => {
    const links = [link(0, 1), link(0, 2), link(1, 2, back)];
    const { columns } = placeLinkedBoxes(inTwoShapes(480, 576, 576), links);

    expect(columns).toEqual([[2], [0], [1]]);
  });

  it('counts the crossings of a drawing', () => {
    const sizes = [288, 480, 288, 288, 480].map((height) => ofSize(216, height));
    const links = [link(0, 1), link(0, 2, back), link(1, 3), link(2, 4, back), link(3, 4)];

    expect(placeLinkedBoxes(sizes, links).columns).toEqual([[4], [0, 2], [1], [3]]);
  });

  it('is among the same boxes with other shapes too', () => {
    const links = [link(0, 2), link(0, 3), link(1, 3, back)];
    const { columns } = placeLinkedBoxes(inTwoShapes(576, 192, 192, 288), links);

    expect(columns).toEqual([
      [0, 2],
      [3, 1],
    ]);
  });

  it('is never one column for three boxes', () => {
    const sizes = inTwoShapes(96, 384, 96);

    expect(placeLinkedBoxes(sizes, [link(0, 1), link(0, 2, back)]).columns).toEqual([[2, 0], [1]]);
  });

  it('is the cheapest start when nothing may be tried', () => {
    const three = inTwoShapes(384, 384, 96);
    const all = [link(0, 1), link(0, 2, back), link(1, 2, back)];
    const five = inTwoShapes(288, 384, 288, 576, 480);
    const some = [link(0, 1), link(0, 4, back), link(1, 2), link(3, 4)];

    expect(placeLinkedBoxes(three, all, { mostTried: 0 }).columns).toEqual([[2], [1], [0]]);
    expect(placeLinkedBoxes(five, some, { mostTried: 0 }).columns).toEqual([[3], [4, 0], [1, 2]]);
  });
});

describe('the map of the linked boxes', () => {
  it('is rather one with fewer lines without a way', () => {
    const boxes = Array.from({ length: 18 }, (_, box) => box);
    const sizes = boxes.map((box) => (box === 10 ? ofSize(48, 96) : ofSize(96, 96)));
    const links = boxes.filter((box) => box !== 10).map((box) => link(10, box));
    const map = placeLinkedBoxes(sizes, links, { mostTried: 60_000, mostLooked: 400_000 });

    expect(map.columns).toHaveLength(6);
    expect(withoutWay(map)).toBe(1);
  });

  it('is rather one with more crossings than one with lines without a way', () => {
    const hubs = [0, 1, 2, 3];
    const others = Array.from({ length: 19 }, (_, i) => hubs.length + i);
    const sizes = [
      ...hubs.map(() => ofSize(120, 120)),
      ...others.map(() => [...ofSize(96, 72), ...ofSize(144, 48)]),
    ];
    const links = others.flatMap((box) =>
      hubs.filter((hub) => (2 * box + hub) % 6 !== 0).map((hub) => link(hub, box, back)),
    );

    expect(withoutWay(placeLinkedBoxes(sizes, links))).toBe(0);
  });

  it('has the whole limit for swaps and moves, whatever its starts took', () => {
    const boxes = Array.from({ length: 16 }, (_, box) => box);
    const sizes = boxes.map((box) => inTwoShapes(96 + 96 * (box % 5)).flat());
    const links = boxes
      .flatMap((box) => [3, 5, 7].map((step) => link(box, box + step)))
      .filter(({ second }) => second < boxes.length);
    const crossingsWith = (mostTried: number): number =>
      crossingPairs(linesOf(placeLinkedBoxes(sizes, links, { mostTried }), links)).length;

    expect(crossingsWith(100_000)).toBeLessThan(crossingsWith(0));
  });

  it('is the one with the best guess when the limit allows one drawing', () => {
    const sizes = [384, 96, 480, 384, 576].map((height) => ofSize(216, height));
    const links = [link(0, 1), link(0, 2), link(0, 4), link(1, 3), link(2, 3), link(2, 4)];

    expect(placeLinkedBoxes(sizes, links, { mostLooked: 1 }).columns).toEqual([
      [1, 3],
      [0],
      [2],
      [4],
    ]);
    expect(placeLinkedBoxes(sizes, links).columns).toEqual([[4], [0], [2], [1, 3]]);
  });

  it('has one limit for all drawings together', () => {
    const sizes = [624, 576, 528, 240, 192, 432].map((height) => ofSize(216, height));
    const links = [
      link(0, 1, [3, 0]),
      link(0, 2, [2, 0]),
      link(0, 3),
      link(0, 4),
      link(1, 2, [2, 0]),
      link(1, 3),
      link(1, 5, [0, 2]),
      link(2, 3, [1, 1]),
      link(2, 4, [0, 3]),
      link(2, 5, back),
      link(3, 4, [1, 3]),
      link(3, 5, [1, 1]),
      link(4, 5, [3, 1]),
    ];

    expect(placeLinkedBoxes(sizes, links, { mostLooked: 100_000 }).columns).toEqual([
      [0],
      [1],
      [2],
      [3, 4],
      [5],
    ]);
  });

  it('leaves a later drawing only what the ones before it left of the limit', () => {
    const sizes = inTwoShapes(480, 96, 96, 96, 480, 480);
    const links = [
      ...[1, 3, 4, 5].map((box) => link(0, box, back)),
      link(0, 2),
      link(1, 2, back),
      link(1, 5),
      ...[2, 3].map((box) => link(box, 4, back)),
      link(3, 5),
      link(4, 5),
    ];

    expect(placeLinkedBoxes(sizes, links, { mostLooked: 60_000 }).columns).toEqual([
      [2, 4],
      [1, 5, 3],
      [0],
    ]);
  });

  it('is the same with the links in another order and turned around', () => {
    const { sizes, links } = usedByAll(
      [...ofSize(216, 480), ...ofSize(408, 240)],
      6,
      inThirdOfFive,
    );
    const all = [...links, link(1, 2), link(2, 5, [1, 2]), link(3, 4, [3, 0])];
    const turned = all.map(({ first, second, toSecond, toFirst }) =>
      link(second, first, [toFirst, toSecond]),
    );
    const map = placeLinkedBoxes(sizes, all);
    const other = placeLinkedBoxes(sizes, turned.reverse());

    expect(map.lines).toHaveLength(9);
    expect({ ...other, lines: [...other.lines].reverse() }).toEqual(map);
  });

  describe('of 60 boxes', () => {
    const sizes = Array.from({ length: 60 }, (_, box) =>
      [1, 2, 3].map((files) => ({
        width: 24 + 192 * files,
        height: 48 + 48 * Math.ceil((1 + ((box * 7) % 9)) / files),
      })),
    );
    const links = Array.from({ length: 59 }, (_, i) =>
      link(Math.floor(i / 3), i + 1, [1 + (i % 4), i % 5 === 0 ? 1 : 0]),
    );
    const map = placeLinkedBoxes(sizes, links, { mostLooked: 1 });

    it('has a place for each, on top of no other', () => {
      const { boxes, columns } = map;
      const overlapping = overlappingBoxes(boxes);

      expect(boxes).toHaveLength(60);
      expect(columns.flat().sort((one, other) => one - other)).toEqual([...sizes.keys()]);
      expect(overlapping).toEqual([]);
    });

    it('has a line for each two linked boxes, behind no box and on top of no other line', () => {
      const lines = linesOf(map, links);

      expect(map.lines).toHaveLength(59);
      expect(withoutWay(map)).toBe(0);
      expect(linesBehindBoxes(lines, map.boxes)).toEqual([]);
      expect(linesOnTop(lines)).toEqual([]);
    });
  });
});
