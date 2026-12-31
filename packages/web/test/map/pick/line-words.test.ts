import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Box } from '../../../src/map/layout.js';
import {
  wordsOnLines,
  type LinesOnMap,
  type LitLine,
  type OtherLine,
} from '../../../src/map/pick/line-words.js';
import { LinkWay } from '../../../src/model/link-way.js';

type Place = [x: number, y: number];

const FOUR_USE_IT = { ins: 4, outs: 0 };
const BOTH = { ins: 4, outs: 3 };

function lineOf(...places: readonly Place[]): Pick<LitLine, 'points'> {
  return { points: places.map(([x, y]) => ({ x, y })) };
}

function lit(line: Pick<LitLine, 'points'>, more: Partial<LitLine> = {}): LitLine {
  return { ...line, boxes: [0, 1], ...FOUR_USE_IT, ...more };
}

function boxOf([left, top]: Place, [right, bottom]: Place): Box {
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function rounded(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** The middle of the words of each line, and whether they stand side by side. */
function placesOn(lines: readonly LitLine[], around: Partial<LinesOnMap> = {}) {
  return wordsOnLines({ others: [], boxes: [], ...around, lit: lines }).map(
    (words) =>
      words && [
        rounded(words.x + words.width / 2),
        rounded(words.y + words.height / 2),
        words.isInRow ? 'side by side' : 'one above the other',
      ],
  );
}

function placeOn(line: LitLine, around?: Partial<LinesOnMap>) {
  return placesOn([line], around)[0];
}

describe('what the words on a line say', () => {
  it.each([
    [1, 0, [['referenced by 1', LinkWay.in]]],
    [4, 0, [['referenced by 4', LinkWay.in]]],
    [0, 1, [['references 1', LinkWay.out]]],
    [0, 12, [['references 12', LinkWay.out]]],
    [
      1,
      3,
      [
        ['referenced by 1', LinkWay.in],
        ['references 3', LinkWay.out],
      ],
    ],
  ])('for %i in and %i out', (ins, outs, said) => {
    const [words] = wordsOnLines({
      lit: [lit(lineOf([0, 0], [600, 0]), { ins, outs })],
      others: [],
      boxes: [],
    });

    expect(words?.parts.map(({ text, way }) => [text, way])).toEqual(said);
  });
});

describe('the size of the words on a line', () => {
  it.each([
    ['one of them', { long: 400, numbers: FOUR_USE_IT, width: 130.625, height: 22 }],
    ['both side by side', { long: 400, numbers: BOTH, width: 236.725, height: 22 }],
    ['both, one above the other', { long: 180, numbers: BOTH, width: 130.625, height: 44 }],
  ])('is counted: %s', (_, { long, numbers, width, height }) => {
    const [words] = wordsOnLines({
      lit: [lit(lineOf([0, 0], [long, 0]), numbers)],
      others: [],
      boxes: [],
    });

    expect([words?.width, words?.height].map((size) => rounded(size ?? 0))).toEqual([
      width,
      height,
    ]);
  });
});

describe('the place of the words on a line', () => {
  it('is the middle of a level line, of one that goes down, and of a slanted one', () => {
    expect(
      [lineOf([0, 100], [400, 100]), lineOf([100, 400], [100, 0]), lineOf([0, 0], [300, 100])].map(
        (line) => placeOn(lit(line)),
      ),
    ).toEqual([
      [199, 100, 'side by side'],
      [100, 200, 'side by side'],
      [150, 50, 'side by side'],
    ]);
  });

  it('is no other when a point is there twice', () => {
    expect(placeOn(lit(lineOf([0, 0], [0, 0], [400, 0], [400, 0])))).toEqual([
      199,
      0,
      'side by side',
    ]);
  });

  it('is 13 from both ends, and right above a level line that is too short for that', () => {
    expect(
      [lineOf([0, 0], [158, 0]), lineOf([0, 0], [156, 0])].map((line) => placeOn(lit(line))),
    ).toEqual([
      [79, 0, 'side by side'],
      [78, -17, 'side by side'],
    ]);
  });

  it('is 9 from a bend', () => {
    const betweenBends = (long: number) => lineOf([0, 0], [0, 20], [long, 20], [long, 40]);

    expect(
      [
        lineOf([0, 0], [154, 0], [154, 20]),
        lineOf([0, 0], [152, 0], [152, 20]),
        betweenBends(150),
        betweenBends(148),
      ].map((line) => placeOn(lit(line))),
    ).toEqual([
      [79, 0, 'side by side'],
      [76, -17, 'side by side'],
      [75, 20, 'side by side'],
      [74, 3, 'side by side'],
    ]);
  });

  it('is clear of both ends of a slanted piece', () => {
    const slanted = lineOf([0, 0], [20, 0], [60, 10], [80, 10]);

    expect(placeOn(lit(slanted))).toEqual([10, -17, 'side by side']);
  });

  it('is the first of two that are as good', () => {
    expect(placeOn(lit(lineOf([0, 0], [160, 0]), BOTH))).toEqual([79, 0, 'one above the other']);
  });

  it('has both side by side above a line that is too short for one above the other', () => {
    expect(placeOn(lit(lineOf([0, 0], [100, 0]), BOTH))).toEqual([50, -17, 'side by side']);
  });

  it('is nowhere on a line too short for them, when there is a box right above it', () => {
    const boxes = [boxOf([0, -27], [98, -20])];

    expect(placeOn(lit(lineOf([0, 0], [98, 0])), { boxes })).toBeUndefined();
  });

  it('is on a level piece, when that is less than 209 further from the middle', () => {
    expect([300, 500].map((down) => placeOn(lit(lineOf([0, 0], [180, 0], [180, down]))))).toEqual([
      [105, 0, 'side by side'],
      [180, 160, 'side by side'],
    ]);
  });
});

describe('the place of the words beside a box', () => {
  const DOWN = lit(lineOf([0, 0], [0, 400]));
  const besideAll = (left: number) => ({ boxes: [boxOf([left, 0], [100, 400])] });

  it('is one where they don’t touch it', () => {
    const line = lit(lineOf([0, 0], [400, 0]));

    expect(
      [-11, -10].map((bottom) => placeOn(line, { boxes: [boxOf([190, -50], [400, bottom])] })),
    ).toEqual([
      [199, 0, 'side by side'],
      [123, 0, 'side by side'],
    ]);
  });

  it('is to the other side of a line that goes down, while that runs 9 inside the words', () => {
    expect([20, 10, 9].map((left) => placeOn(DOWN, besideAll(left)))).toEqual([
      [-46, 200, 'side by side'],
      [-56, 200, 'side by side'],
      undefined,
    ]);
  });

  it('is further along that line, when that is less than 8 for each pixel to a side', () => {
    const besideMiddle = (left: number) => ({ boxes: [boxOf([left, 100], [100, 300])] });

    expect([59, 49].map((left) => placeOn(DOWN, besideMiddle(left)))).toEqual([
      [-7, 200, 'side by side'],
      [0, 88, 'side by side'],
    ]);
  });

  /** Level, down between two boxes, level for `level`, and down between two boxes again. */
  function betweenBoxes(level: number, down: number) {
    const [first, second] = [260, 260 + level];
    const beside = (x: number, top: number) => [
      boxOf([x - 60, top + 30], [x - 8, top + down - 30]),
      boxOf([x + 8, top + 30], [x + 60, top + down - 30]),
    ];

    return {
      line: lineOf([0, 0], [first, 0], [first, down], [second, down], [second, 2 * down]),
      boxes: [...beside(first, 0), ...beside(second, down)],
    };
  }

  it('is one above the other near the middle, rather than side by side 335 further away', () => {
    expect(
      [350, 380].map((down) => {
        const { line, boxes } = betweenBoxes(174, down);

        return placeOn(lit(line, BOTH), { boxes });
      }),
    ).toEqual([
      [132, 0, 'side by side'],
      [335, 380, 'one above the other'],
    ]);
  });

  it('is right above the line near the middle, rather than on it 500 further away', () => {
    expect(
      [600, 630].map((down) => {
        const { line, boxes } = betweenBoxes(136, down);

        return placeOn(lit(line), { boxes });
      }),
    ).toEqual([
      [185, 0, 'side by side'],
      [328, 613, 'side by side'],
    ]);
  });
});

describe('the place of the words beside other lines', () => {
  const across = (x: number, isFurther: boolean): OtherLine => ({
    ...lineOf([x, -50], [x, 50]),
    isFurther,
  });
  /** On the line itself, from its start on. */
  const below = (end: number, isFurther: boolean): OtherLine => ({
    ...lineOf([0, 0], [end, 0]),
    isFurther,
  });

  it.each([
    ['softer', true],
    ['very faint', false],
  ])('is a pixel away from a %s one where it can, and else on it', (_, isFurther) => {
    expect([
      placeOn(lit(lineOf([0, 0], [400, 0])), { others: [across(201, isFurther)] }),
      placeOn(lit(lineOf([0, 0], [158, 0])), { others: [across(79, isFurther)] }),
    ]).toEqual([
      [133, 0, 'side by side'],
      [79, 0, 'side by side'],
    ]);
  });

  it('is rather on a very faint one than on a softer one', () => {
    const others = [across(80, true), across(120, false)];

    expect(placeOn(lit(lineOf([0, 0], [240, 0])), { others })).toEqual([147, 0, 'side by side']);
  });

  it('is on a very faint one, when a free one is more than 100 further away', () => {
    const line = lit(lineOf([0, 0], [600, 0]));

    expect([320, 340].map((end) => placeOn(line, { others: [below(end, false)] }))).toEqual([
      [387, 0, 'side by side'],
      [299, 0, 'side by side'],
    ]);
  });

  it('is on a softer one, when a free one is more than 500 further away', () => {
    const line = lit(lineOf([0, 0], [1400, 0]));

    expect([1070, 1150].map((end) => placeOn(line, { others: [below(end, true)] }))).toEqual([
      [1137, 0, 'side by side'],
      [699, 0, 'side by side'],
    ]);
  });

  it('is to the left of a line that goes down, when it is as good to the right', () => {
    const others = [-66, 66].map((x) => ({ ...lineOf([x, 0], [x, 400]), isFurther: false }));

    expect(placeOn(lit(lineOf([0, 0], [0, 400])), { others })).toEqual([-1, 200, 'side by side']);
  });

  it('is the first along the line, when a free one and one on a faint line cost the same', () => {
    const others = [{ ...lineOf([266, 0], [600, 0]), isFurther: false }];

    expect(placeOn(lit(lineOf([0, 0], [600, 0])), { others })).toEqual([199, 0, 'side by side']);
  });

  it('is the first of them with a box between, where fractions would not add up the same', () => {
    const others = [below(350, false)];
    const boxes = [boxOf([349, -50], [350, -5])];

    expect(placeOn(lit(lineOf([0, 0], [600, 0])), { others, boxes })).toEqual([
      283,
      0,
      'side by side',
    ]);
  });

  it('counts each piece of another line', () => {
    const others = [{ ...lineOf([0, 0], [340, 0], [340, 5], [0, 5]), isFurther: false }];

    expect(placeOn(lit(lineOf([0, 0], [600, 0])), { others })).toEqual([407, 0, 'side by side']);
  });

  it('is never on another lit line, and there is none when nothing else is free', () => {
    const crossing = lit(lineOf([50, -300], [50, 100]), { boxes: [0, 2] });

    expect(placesOn([lit(lineOf([0, 0], [100, 0])), crossing])).toEqual([
      undefined,
      [50, -100, 'side by side'],
    ]);
  });
});

describe('the words that find no place in today’s size on one row each', () => {
  const lookOn = (lines: readonly LitLine[], boxes: readonly Box[]) =>
    wordsOnLines({ lit: lines, others: [], boxes }).map(
      (words) =>
        words && [
          words.isBroken === true ? 'number below' : 'whole',
          words.isSmall === true ? 'small' : 'normal',
          rounded(words.x + words.width / 2),
          rounded(words.y + words.height / 2),
        ],
    );
  const level = (long: number, y = 0) => lineOf([0, y], [long, y]);
  const rightAbove = (long: number): Box => boxOf([0, -40], [long, -23]);
  const closeTo = (long: number): Box[] => [
    boxOf([0, -20], [long, -12]),
    boxOf([0, 12], [long, 20]),
  ];

  it.each([
    [
      'their number below them',
      { long: 118, boxes: [rightAbove(118)] },
      ['number below', 'normal', 58, 0],
    ],
    ['smaller letters', { long: 142, boxes: closeTo(142) }, ['whole', 'small', 71, 0]],
    ['both', { long: 106, boxes: [rightAbove(106)] }, ['number below', 'small', 53, 0]],
    ['none of these', { long: 104, boxes: [rightAbove(104)] }, undefined],
  ])('are there in the first way with room, here %s', (_, { long, boxes }, look) => {
    expect(lookOn([lit(level(long))], boxes)).toEqual([look]);
  });

  it('go in two rows before they get smaller', () => {
    expect(lookOn([lit(level(142))], [rightAbove(142)])).toEqual([
      ['number below', 'normal', 70, 0],
    ]);
  });

  it('get smaller before they stand in two rows right above the line, or over a softer one', () => {
    const besideTheLine = [boxOf([-60, -60], [0, -23]), boxOf([110, -60], [170, -23])];
    const [overSofter] = wordsOnLines({
      lit: [lit(level(120))],
      others: [{ ...lineOf([17, -50], [17, 50]), isFurther: true }],
      boxes: [rightAbove(120)],
    });

    expect(lookOn([lit(level(110))], besideTheLine)).toEqual([['number below', 'small', 55, 0]]);
    expect([overSofter?.isBroken, overSofter?.isSmall]).toEqual([true, true]);
  });

  it('get smaller before those for both directions stand in four rows', () => {
    const above = [
      boxOf([-100, -60], [0, -23]),
      boxOf([150, -60], [250, -23]),
      boxOf([0, -60], [150, -45]),
    ];

    expect(lookOn([lit(level(150), BOTH)], above)).toEqual([['whole', 'small', 75, 0]]);
  });

  it('keep clear of another lit line', () => {
    const lines = [lit(level(142)), lit(lineOf([0, 20], [142, 20]), { boxes: [0, 2] })];

    expect(lookOn(lines, [rightAbove(142)])).toEqual([
      ['whole', 'small', 71, 0],
      ['whole', 'small', 71, 20],
    ]);
  });

  it('come after those that have their place, which don’t move for them', () => {
    const long = lit(level(440), { boxes: [1, 2] });
    const short = lit(lineOf([140, 32], [260, 32]));
    const boxes = [boxOf([140, 2], [146, 7])];

    expect(lookOn([short, long], boxes)).toEqual([
      ['number below', 'small', 199, 32],
      ...lookOn([long], boxes),
    ]);
  });
});

describe('the words on two lit lines close together', () => {
  const FIRST = lineOf([0, 0], [598, 0]);
  const SECOND = lineOf([0, 20], [598, 20]);

  it.each([
    ['lower number', [0, 5], [1, 2]],
    ['higher number, when the lower one is the same', [0, 3], [0, 5]],
    ['lower number, as a number and not as a word', [2, 11], [10, 11]],
    ['lower number, wherever that stands', [5, 0], [1, 2]],
  ])('go by the boxes, first by the %s', (_, first, second) => {
    const boxesOf = ([one = 0, other = 0]: readonly number[]) => ({
      boxes: [one, other] as const,
    });
    const lines = [lit(FIRST, boxesOf(first)), lit(SECOND, boxesOf(second))];

    expect(placesOn(lines)).toEqual([
      [299, 0, 'side by side'],
      [167, 20, 'side by side'],
    ]);
    expect(placesOn([...lines].reverse())).toEqual(placesOn(lines).reverse());
  });
});

describe('the words on two lit lines between the same boxes', () => {
  it('go by the points of the lines, not by which is given first', () => {
    const lines = [
      lit(lineOf([0, 0], [598, 0]), { boxes: [0, 1] }),
      lit(lineOf([0, 20], [598, 20]), { boxes: [1, 0] }),
    ];

    expect([placesOn(lines), placesOn([...lines].reverse()).reverse()]).toEqual(
      Array.from(lines, () => [
        [299, 0, 'side by side'],
        [167, 20, 'side by side'],
      ]),
    );
  });
});

describe('the words on very many lit lines', () => {
  it('are there for each of forty lines of one box, twenty at each side', () => {
    const lines = Array.from({ length: 40 }, (_, index) => {
      const [side, row] = [index % 2 === 0 ? 1 : -1, Math.floor(index / 2)];
      const [start, lane, end] = [5 * row, side * (60 + 12 * row), 90 * (row - 10)];

      return lit(lineOf([0, start], [lane, start], [lane, end], [600 * side, end]), {
        ...BOTH,
        boxes: [0, index + 1],
      });
    });

    expect(wordsOnLines({ lit: lines, others: [], boxes: [] }).filter(Boolean)).toHaveLength(40);
  });

  it('are looked for in a million places at most, so that the last lines can have none', () => {
    const covered = (box: number) =>
      lit(lineOf([200 * box, 0], [200 * box, 2400]), { ...BOTH, boxes: [0, box] });
    const free = lit(lineOf([0, 5000], [400, 5000]), { boxes: [0, 9] });
    const boxes = [boxOf([0, 0], [2000, 4000])];

    expect(
      [
        [covered(1), covered(2), free],
        [covered(1), covered(2), covered(3), free],
        [free, covered(3), covered(2), covered(1)],
        [{ ...free, boxes: [0, 0] as const }, covered(1), covered(2), covered(3)],
      ].map((lines) => placesOn(lines, { boxes }).map((place) => place !== undefined)),
    ).toEqual([
      [false, false, true],
      [false, false, false, false],
      [false, false, false, false],
      [true, false, false, false],
    ]);
  });

  it('are left out sooner with a smaller limit, for the lines that come last', () => {
    const lines = [2, 1].map((box) =>
      lit(lineOf([0, 100 * box], [400, 100 * box]), { boxes: [0, box] }),
    );

    expect(
      [1, 2].map((limit) => placesOn(lines, { limit }).map((place) => place !== undefined)),
    ).toEqual([
      [false, true],
      [true, true],
    ]);
  });
});

interface RecordedPick {
  /** By the numbers of the two boxes. */
  lit: Record<string, { ins: number; outs: number; at: string; isInRow: boolean }>;
  softer: string;
}

interface RecordedMap {
  boxes: Box[];
  lines: Record<string, string>;
  picks: Record<string, RecordedPick>;
}

const RECORD = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, '../../helpers/words-on-lines.json'), 'utf8'),
) as Record<string, RecordedMap>;

function recorded(size: string, pick: string) {
  const { boxes, lines, picks } = RECORD[size] ?? { boxes: [], lines: {}, picks: {} };
  const { lit: ofPick, softer } = picks[pick] ?? { lit: {}, softer: '' };
  const pointsOf = (name: string) =>
    lineOf(
      ...(lines[name] ?? '').split(' ').map((point): Place => {
        const [x = 0, y = 0] = point.split(',').map(Number);

        return [x, y];
      }),
    );

  return {
    lines: {
      boxes,
      lit: Object.entries(ofPick).map(([name, { ins, outs }]) => {
        const [first = 0, second = 0] = name.split(' ').map(Number);

        return lit(pointsOf(name), { boxes: [first, second], ins, outs });
      }),
      others: Object.keys(lines)
        .filter((name) => !(name in ofPick))
        .map((name) => ({ ...pointsOf(name), isFurther: softer.split(', ').includes(name) })),
    },
    places: Object.values(ofPick).map(({ at, isInRow }) => [...at.split(' ').map(Number), isInRow]),
  };
}

describe('the words beside a pick in the change that brought the map by folder', () => {
  it.each([
    ['compact', 'the box Folder', 8],
    ['compact', 'the file folders.ts', 7],
    ['compact', 'the card PageMemory', 4],
    ['detailed', 'the box Folder', 8],
    ['detailed', 'the file folders.ts', 7],
    ['detailed', 'the card PageMemory', 4],
  ])('stand where the approved trial has them: %s, %s', (size, pick, many) => {
    const { lines, places } = recorded(size, pick);
    const found = (each: LinesOnMap) =>
      wordsOnLines(each).map(
        (words) =>
          words && [...[words.x, words.y, words.width, words.height].map(rounded), words.isInRow],
      );
    const turnedAround = {
      boxes: [...lines.boxes].reverse(),
      lit: [...lines.lit].reverse(),
      others: [...lines.others].reverse(),
    };

    expect(places).toHaveLength(many);
    expect(found(lines)).toEqual(places);
    expect(found(turnedAround)).toEqual([...places].reverse());
  });
});
