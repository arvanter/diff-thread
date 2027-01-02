import { describe, expect, it } from 'vitest';
import { fileNames } from '../../../src/map/boxes/file-names.js';
import { openedBox, type OpenedBox } from '../../../src/map/boxes/opened-box.js';
import { CardMode } from '../../../src/map/card-text.js';
import type { Box } from '../../../src/map/layout.js';
import { cardLinks, userCounts } from '../../../src/model/card-links.js';
import { fileGroups, type FileGroup } from '../../../src/model/file-groups.js';
import {
  crossingPairs,
  linesBehindBoxes,
  linesOnTop,
  overlappingBoxes,
  type LineOfPlaces,
} from '../../helpers/drawn-lines.js';
import { linksBetween } from '../../helpers/linked.js';
import { changeOf, madeUpChange, type CardsAndLinks } from '../../helpers/made-up-change.js';
import { mapByFolderChange } from '../../helpers/map-by-folder-change.js';
import { fullStep, modified, story, symbolAt } from '../../helpers/review-package.js';

const BOTH = [CardMode.compact, CardMode.detailed] as const;

interface BoxOfChange {
  group: FileGroup;
  opened: (mode: CardMode) => OpenedBox;
}

function boxesOf({ codes, links }: CardsAndLinks): BoxOfChange[] {
  const groups = fileGroups(codes, links);
  const nameOf = fileNames(groups.flatMap(({ files }) => files.map(({ path }) => path)));
  const usersOf = userCounts(links);

  return groups.map((group) => ({ group, opened: openedBox(group, { links, nameOf, usersOf }) }));
}

const nameOf = ({ namedAfter }: FileGroup): string =>
  namedAfter?.node.code.symbol.qualifiedName ?? '';

type InOrder = <Thing>(all: readonly Thing[]) => Thing[];

const asTheyAre: InOrder = (all) => [...all];

const turnedAround: InOrder = (all) => [...all].reverse();

const mixed: InOrder = (all) =>
  [0, 1, 2, 3, 4, 5, 6].flatMap((start) => all.filter((_, i) => i % 7 === start));

function bigBoxes(inOrder: InOrder = asTheyAre): BoxOfChange[] {
  const { codes, connections } = mapByFolderChange();

  return boxesOf({ codes: inOrder(codes), links: cardLinks(inOrder(codes), inOrder(connections)) });
}

const big = bigBoxes();

function firstBox(change: CardsAndLinks, mode: CardMode): OpenedBox {
  const [first] = boxesOf(change);

  if (first === undefined) {
    throw new Error('There is no box');
  }

  return first.opened(mode);
}

const linesOf = ({ files, lines }: OpenedBox): LineOfPlaces[] =>
  lines.map(({ link, points }) => ({
    ends: [
      files.findIndex(({ file }) => file === link.first),
      files.findIndex(({ file }) => file === link.second),
    ],
    points,
  }));

const isInside = (inner: Box, { width, height }: Pick<Box, 'width' | 'height'>): boolean =>
  inner.x >= 0 &&
  inner.y >= 0 &&
  inner.x + inner.width <= width &&
  inner.y + inner.height <= height;

const middlesOf = ({ files }: OpenedBox): number[] => files.map(({ x, width }) => x + width / 2);

/** From one bend beside its first file right to one beside its second file, or without any. */
const isStraight = ({ length }: readonly unknown[]): boolean => length === 2 || length === 4;

/** The files of each column by their paths, from left to right. */
function columnsOf(box: OpenedBox): string[][] {
  const middles = middlesOf(box);
  const inOrder = [...new Set(middles)].sort((one, other) => one - other);

  return inOrder.map((middle) =>
    box.files
      .filter((_, i) => middles[i] === middle)
      .sort((one, other) => one.y - other.y)
      .map(({ file }) => file.path),
  );
}

/** Without the cards and the links themselves. */
const placesIn = ({ files, lines, ...size }: OpenedBox): unknown => ({
  files: files.map(({ name, cards = [], x, y, width, height }) => ({
    name,
    at: [x, y, width, height],
    cards: cards.map(({ content, x: left, y: top, width: wide, height: high }) => [
      content.title.name.whole,
      content.details,
      [left, top, wide, high],
    ]),
  })),
  lines: lines.map(({ link, points, hasFreeWay }) => ({
    between: [link.first.path, link.second.path],
    points,
    hasFreeWay,
  })),
  size,
});

describe('the opened boxes of the big change', () => {
  it.each([
    [
      CardMode.compact,
      [
        'Folder: 1368 × 672, files 5, cards 68, lines 8, crossings 0',
        'AnyLayout: 1296 × 672, files 8, cards 41, lines 14, crossings 1',
        'PathLineKind: 1032 × 648, files 3, cards 38, lines 3, crossings 0',
        'MapState: 888 × 624, files 4, cards 37, lines 5, crossings 0',
        'MapLayout: 360 × 576, files 1, cards 28, lines 0, crossings 0',
        'MapByFolder: 960 × 672, files 8, cards 27, lines 11, crossings 0',
        'PickedKind: 1128 × 576, files 8, cards 25, lines 11, crossings 0',
        'countWithFact: 960 × 504, files 5, cards 15, lines 5, crossings 0',
        'MapLegendProps: 336 × 576, files 1, cards 14, lines 0, crossings 0',
      ],
    ],
    [
      CardMode.detailed,
      [
        'Folder: 2352 × 960, files 5, cards 68, lines 8, crossings 0',
        'AnyLayout: 2136 × 816, files 8, cards 41, lines 14, crossings 1',
        'PathLineKind: 1752 × 720, files 3, cards 38, lines 3, crossings 0',
        'MapState: 1632 × 768, files 4, cards 37, lines 5, crossings 0',
        'MapLayout: 1128 × 600, files 1, cards 28, lines 0, crossings 0',
        'MapByFolder: 1680 × 768, files 8, cards 27, lines 11, crossings 0',
        'PickedKind: 1728 × 744, files 8, cards 25, lines 11, crossings 0',
        'countWithFact: 1368 × 624, files 5, cards 15, lines 5, crossings 0',
        'MapLegendProps: 672 × 456, files 1, cards 14, lines 0, crossings 0',
      ],
    ],
  ] as const)('are as large as this, with these files and lines: %s', (mode, expected) => {
    const found = big.map(({ group, opened }) => {
      const box = opened(mode);
      const cards = box.files.flatMap((file) => file.cards ?? []);
      const counts = Object.entries({
        files: box.files,
        cards,
        lines: box.lines,
        crossings: crossingPairs(linesOf(box)),
      }).map(([what, all]) => `${what} ${String(all.length)}`);
      const size = `${String(box.width)} × ${String(box.height)}`;

      return `${nameOf(group)}: ${[size, ...counts].join(', ')}`;
    });

    expect(found).toEqual(expected);
  });

  describe.each(BOTH)('%s', (mode) => {
    const opened = big.map((box) => box.opened(mode));

    it('have each card inside its file and each file and line inside the box', () => {
      for (const box of opened) {
        const corners = box.lines.flatMap(({ points }) =>
          points.map((at) => ({ ...at, width: 0, height: 0 })),
        );

        expect(box.files.length).toBeGreaterThan(0);
        expect([...box.files, ...corners].filter((each) => !isInside(each, box))).toEqual([]);

        for (const file of box.files) {
          expect(file.cards).toHaveLength(file.file.cards.length);
          expect(file.cards?.filter((card) => !isInside(card, file))).toEqual([]);
          expect(overlappingBoxes(file.cards ?? [])).toEqual([]);
        }
      }
    });

    it('have no file on top of another, and each line free', () => {
      for (const box of opened) {
        expect(overlappingBoxes(box.files)).toEqual([]);
        expect(linesBehindBoxes(linesOf(box), box.files)).toEqual([]);
        expect(linesOnTop(linesOf(box))).toEqual([]);
        expect(box.lines.every(({ hasFreeWay }) => hasFreeWay)).toBe(true);
      }
    });

    it.each([
      ['turned around', turnedAround],
      ['mixed', mixed],
    ])('are the same with the cards and links %s', (_, inOrder) => {
      const others = bigBoxes(inOrder).map((box) => box.opened(mode));

      expect(others.map(placesIn)).toEqual(opened.map(placesIn));
    });
  });

  it('have their files in the same columns with both kinds of cards', () => {
    const [compact, detailed] = BOTH.map((mode) =>
      big.map(({ opened }) => columnsOf(opened(mode))),
    );

    expect(detailed).toEqual(compact);
  });
});

describe('an opened box', () => {
  const placesOf = ({ files }: OpenedBox): number[][] =>
    files.map(({ x, y, width, height }) => [x, y, width, height]);

  it('has 108 between two columns, and its sides and its title around the files', () => {
    const change = madeUpChange(['a/a', 'b/b', 'c/c'], 'a/a > b/b', 'b/b > c/c');
    const box = firstBox(change, CardMode.compact);

    expect(placesOf(box)).toEqual([
      [12, 46, 120, 72],
      [240, 46, 120, 72],
      [468, 46, 120, 72],
    ]);
    expect([box.width, box.height]).toEqual([600, 144]);
    expect(box.lines.map(({ points }) => points)).toEqual([
      [
        { x: 132, y: 82 },
        { x: 240, y: 82 },
      ],
      [
        { x: 360, y: 82 },
        { x: 468, y: 82 },
      ],
    ]);
  });

  it('has 72 between two files above each other', () => {
    const box = firstBox(madeUpChange(['a/a', 'b/b'], 'a/a > b/b'), CardMode.compact);

    expect(placesOf(box)).toEqual([
      [48, 46, 120, 72],
      [48, 190, 120, 72],
    ]);
    expect([box.width, box.height]).toEqual([216, 288]);
  });

  it('has no line inside one file, and names its files as it is told', () => {
    const change = madeUpChange(['index/a', 'index/b'], 'index/a > index/b');
    const [first] = fileGroups(change.codes, change.links);
    const box =
      first &&
      openedBox(first, {
        links: change.links,
        nameOf: (path) => `of ${path}`,
        usersOf: () => 0,
      })(CardMode.compact);

    expect(box?.lines).toEqual([]);
    expect(box?.files.map(({ name }) => name)).toEqual(['of src/index.ts']);
  });

  it('names two files with one name in two boxes after their folders too', () => {
    const fileAt = (name: string): ReturnType<typeof symbolAt> => symbolAt(`src/${name}.ts`, name);
    const [first, ...others] = ['x/index', 'x/a', 'y/index', 'y/b'].map((name) =>
      modified(fileAt(name)),
    );

    if (first === undefined) {
      throw new Error('There is no code');
    }

    const change = changeOf({
      stories: [story(first, ...others.map((code) => fullStep(code, 1)))],
      edgeUses: linksBetween(fileAt)('x/index > x/a', 'y/index > y/b'),
    });

    expect(
      boxesOf(change).map(({ opened }) => opened(CardMode.compact).files.map(({ name }) => name)),
    ).toEqual([
      ['x/index.ts', 'a.ts'],
      ['y/index.ts', 'y/b.ts'],
    ]);
  });

  it('has its files in the middle when its title needs more room', () => {
    const { codes, links } = madeUpChange([`a/${'n'.repeat(34)}`]);
    const [group] = fileGroups(codes, links);
    const [namedAfter] = codes;
    const box =
      group &&
      namedAfter &&
      openedBox(
        { ...group, namedAfter },
        { links, nameOf: () => 'a.ts', usersOf: () => 0 },
      )(CardMode.compact);

    expect(box?.width).toBe(528);
    expect(box && placesOf(box)).toEqual([[96, 46, 336, 72]]);
  });

  it('has the files on their own 36 apart, below a title of two lines', () => {
    const box = firstBox(madeUpChange(['a/a', 'b/b', 'c/c']), CardMode.compact);

    expect(box.lines).toEqual([]);
    expect(placesOf(box)).toEqual([
      [132, 62, 120, 72],
      [132, 170, 120, 72],
      [132, 278, 120, 72],
    ]);
  });

  it('says which lines find no way to a file that 30 others use, and has only these behind files', () => {
    const users = Array.from({ length: 30 }, (_, i) => `u${String(i)}/u${String(i)}`);
    const box = firstBox(
      madeUpChange(['a/a', 'a/b', 'a/c', ...users], ...users.map((user) => `${user} > a/a`)),
      CardMode.compact,
    );
    const withoutWay = box.lines.filter(({ hasFreeWay }) => !hasFreeWay);
    const behind = linesBehindBoxes(linesOf(box), box.files).map(([line]) => box.lines[line]);

    expect(box.lines).toHaveLength(30);
    expect(withoutWay).toHaveLength(6);
    expect(withoutWay.filter(({ points }) => !isStraight(points))).toEqual([]);
    expect(behind.filter((line) => line?.hasFreeWay !== false)).toEqual([]);
  });
});
