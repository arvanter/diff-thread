import { describe, expect, it } from 'vitest';
import type { BoxLink } from '../../../src/map/boxes/arrangement-cost.js';
import { cornerButton } from '../../../src/map/boxes/box-sizes.js';
import type { Point } from '../../../src/map/boxes/lane-grid.js';
import type { LinkedBoxes } from '../../../src/map/boxes/linked-boxes.js';
import { openLayouts } from '../../../src/map/boxes/open-layouts.js';
import { pickOnGroups } from '../../../src/map/boxes/pick-on-groups.js';
import { withRoomForWords } from '../../../src/map/boxes/room-for-words.js';
import { CardMode } from '../../../src/map/card-text.js';
import { LineState } from '../../../src/map/boxes/box-line.js';
import type { LineLinks } from '../../../src/model/group-links.js';
import { PickedKind, type Picked } from '../../../src/model/paths.js';
import { reviewOf, type Review } from '../../../src/model/review.js';
import type { Box } from '../../../src/map/layout.js';
import { mapByFolderReview } from '../../helpers/map-by-folder-change.js';
import { smallChange } from '../../helpers/small-change.js';

const BETWEEN_FILES = 84;
const BETWEEN_BOXES = 132;
const WIDTH = 200;
const HEIGHT = 300;

type Ends = [first: number, second: number];

interface Placed {
  room: number;
  columns: number[][];
  lines: { ends: Ends; points: readonly [x: number, y: number][] }[];
}

const meet = (one: Box, other: Box): boolean =>
  one.x < other.x + other.width &&
  other.x < one.x + one.width &&
  one.y < other.y + other.height &&
  other.y < one.y + one.height;

const aPlace = (x: number, y: number): Point => ({ x, y });

/** Each column has its boxes one below the other. */
function placedIn({ room, columns, lines }: Placed): LinkedBoxes {
  const boxes = columns
    .flatMap((column, across) =>
      column.map((box, down) => ({
        box,
        ...aPlace(across * (WIDTH + room), down * (HEIGHT + 100)),
        width: WIDTH,
        height: HEIGHT,
        shape: 0,
      })),
    )
    .sort((one, other) => one.box - other.box)
    .map(({ box: _, ...place }) => place);

  return {
    columns,
    boxes,
    lines: lines.map(({ points }) => ({
      points: points.map(([x, y]) => aPlace(x, y)),
      hasFreeWay: true,
    })),
  };
}

const linked = (pieces: number): LineLinks['toFirst'] =>
  Array.from({ length: pieces }, () => ({ from: {}, to: {} }) as LineLinks['toFirst'][number]);

const linksOf = (toFirst: number, toSecond = 0): LineLinks => ({
  toFirst: linked(toFirst),
  toSecond: linked(toSecond),
});

const pairsOf = ({ lines }: Placed): BoxLink[] =>
  lines.map(({ ends: [first, second] }) => ({ first, second, toFirst: 1, toSecond: 1 }));

function withRoom(placed: Placed, links: readonly LineLinks[]): LinkedBoxes {
  return withRoomForWords(placedIn(placed), pairsOf(placed), links);
}

const twoBoxes = (room: number, right = WIDTH + room): Placed => ({
  room,
  columns: [[0], [1]],
  lines: [
    {
      ends: [0, 1],
      points: [
        [WIDTH, 50],
        [right, 50],
      ],
    },
  ],
});

const roomIn = ({ boxes: [first, second] }: LinkedBoxes): number =>
  (second?.x ?? 0) - (first?.x ?? 0) - (first?.width ?? 0);

describe('the room for words between two columns', () => {
  it.each([
    [{ of: 'files', room: BETWEEN_FILES, words: 'one direction' }, linksOf(4), 108],
    [{ of: 'files', room: BETWEEN_FILES, words: 'both' }, linksOf(4, 3), 144],
    [{ of: 'files', room: BETWEEN_FILES, words: 'both, with two digits' }, linksOf(12, 3), 156],
    [{ of: 'boxes', room: BETWEEN_BOXES, words: 'one direction' }, linksOf(4), 132],
    [{ of: 'boxes', room: BETWEEN_BOXES, words: 'both' }, linksOf(4, 3), 144],
    [{ of: 'boxes', room: BETWEEN_BOXES, words: 'both, with two digits' }, linksOf(12, 3), 156],
  ])('is enough: $of, $words', ({ room }, links, needed) => {
    const { boxes, lines } = withRoom(twoBoxes(room), [links]);

    expect(roomIn({ columns: [], boxes, lines })).toBe(needed);
    expect(lines[0]?.points).toEqual([aPlace(WIDTH, 50), aPlace(WIDTH + needed, 50)]);
  });

  it('moves all that is further to the right by the same, and nothing up or down', () => {
    const placed: Placed = {
      room: BETWEEN_FILES,
      columns: [[0, 1], [2], [3]],
      lines: [
        {
          ends: [0, 2],
          points: [
            [200, 50],
            [284, 50],
          ],
        },
        {
          ends: [1, 3],
          points: [
            [200, 450],
            [530, 450],
            [530, 250],
            [568, 250],
          ],
        },
      ],
    };
    const before = placedIn(placed);
    const after = withRoom(placed, [linksOf(4), linksOf(4)]);

    expect(after.boxes.map(({ x }, i) => x - (before.boxes[i]?.x ?? 0))).toEqual([0, 0, 24, 24]);
    expect(after.boxes.map(({ y }) => y)).toEqual(before.boxes.map(({ y }) => y));
    expect(after.lines.map(({ points }) => points.map(({ x, y }) => [x, y]))).toEqual([
      [
        [200, 50],
        [308, 50],
      ],
      [
        [200, 450],
        [554, 450],
        [554, 250],
        [592, 250],
      ],
    ]);
  });

  it('stays for a line that has room enough, and for one with a bend', () => {
    const passing: Placed = {
      room: BETWEEN_FILES,
      columns: [[0], [1], [2]],
      lines: [
        {
          ends: [0, 2],
          points: [
            [200, 350],
            [568, 350],
          ],
        },
      ],
    };
    const bent = twoBoxes(BETWEEN_FILES);

    bent.lines = [
      {
        ends: [0, 1],
        points: [
          [200, 50],
          [242, 50],
          [242, 90],
          [284, 90],
        ],
      },
    ];

    expect([passing, bent].map((placed) => withRoom(placed, [linksOf(12, 3)]))).toEqual(
      [passing, bent].map(placedIn),
    );
  });

  describe('with another line close by', () => {
    /** Box 0 at the left; the second line bends 10 below the first, right in the middle. */
    const closeBy = (ends: Ends, below: number): Placed => ({
      room: BETWEEN_BOXES,
      columns: [
        [0, 3],
        [1, 2],
      ],
      lines: [
        {
          ends: [0, 1],
          points: [
            [200, 50],
            [332, 50],
          ],
        },
        {
          ends,
          points: [
            [200, 50 + below],
            [266, 50 + below],
            [266, 450],
            [332, 450],
          ],
        },
      ],
    });
    const LINKS = [linksOf(4), linksOf(4)];

    it('is more when both belong to one pick', () => {
      expect(roomIn(withRoom(closeBy([0, 2], 10), LINKS))).toBeGreaterThan(BETWEEN_BOXES);
    });

    it('is the same when no pick lights both, or when it is 20 away', () => {
      expect(
        [closeBy([3, 2], 10), closeBy([0, 2], 20)].map((placed) => roomIn(withRoom(placed, LINKS))),
      ).toEqual([BETWEEN_BOXES, BETWEEN_BOXES]);
    });
  });

  it('is the same with the links of a change in another order', () => {
    const { groupedFiles, linkedCards } = reviewOf(mapByFolderReview());
    const open = new Set(groupedFiles.groups);
    const turned = [...linkedCards].reverse();

    expect(openLayouts(groupedFiles, turned)(CardMode.compact, open)).toEqual(
      openLayouts(groupedFiles, linkedCards)(CardMode.compact, open),
    );
  });
});

/** Of all picks together: the lit lines, those of them without words, and words on a round button. */
function litLinesOf(review: Review, mode: CardMode, isOpen: boolean): number[] {
  const { groups } = review.groupedFiles;
  const layoutOf = openLayouts(review.groupedFiles, review.linkedCards);
  const layout = layoutOf(mode, new Set(isOpen ? groups : []));
  const picks: Picked[] = [
    ...groups.map((group): Picked => ({ kind: PickedKind.group, group })),
    ...groups.flatMap(({ files }) =>
      files.map((file): Picked => ({ kind: PickedKind.file, file })),
    ),
    ...groups.flatMap(({ cards }) =>
      cards.map(({ node }): Picked => ({ kind: PickedKind.code, code: node.code })),
    ),
  ];
  const sum = { lit: 0, words: 0, onButtons: 0 };

  for (const picked of picks) {
    const pick = pickOnGroups(review, layout, picked);

    if (pick !== undefined) {
      const inBoxes = layout.groups.map(({ group }) => pick.looksOf(group));
      const looks = [
        ...layout.lines.map(pick.lookOfLine),
        ...layout.groups.flatMap(({ lines = [] }, i) =>
          lines.flatMap((line) => inBoxes[i]?.lookOfLine(line) ?? []),
        ),
      ];

      sum.lit += looks.filter(({ look }) => look?.state === LineState.lit).length;
      sum.words += [pick, ...inBoxes].flatMap(({ words }) => words).length;
      sum.onButtons += layout.groups
        .map(cornerButton)
        .flatMap((button) => pick.words.filter((words) => meet(button, words))).length;
    }
  }

  return [sum.lit, sum.lit - sum.words, sum.onButtons];
}

describe.each([
  {
    change: 'the change that brought the map by folder',
    review: reviewOf(mapByFolderReview()),
    closed: { lit: 514, compact: 0, detailed: 0 },
    open: { lit: 833, compact: 6, detailed: 3 },
  },
  {
    change: 'the small change',
    review: reviewOf(smallChange()),
    closed: { lit: 6, compact: 0, detailed: 0 },
    open: { lit: 14, compact: 0, detailed: 0 },
  },
])('the lit lines without words, in $change', ({ review, closed, open }) => {
  it.each([
    [{ mode: CardMode.compact, state: 'closed' }, closed.lit, closed.compact],
    [{ mode: CardMode.detailed, state: 'closed' }, closed.lit, closed.detailed],
    [{ mode: CardMode.compact, state: 'open' }, open.lit, open.compact],
    [{ mode: CardMode.detailed, state: 'open' }, open.lit, open.detailed],
  ])(
    'are few, and no words lie on a round button, with $mode cards and all boxes $state',
    ({ mode, state }, lit, without) => {
      expect(litLinesOf(review, mode, state === 'open')).toEqual([lit, without, 0]);
    },
  );
});
