import { describe, expect, it } from 'vitest';
import {
  groupLayouts,
  type GroupLayout,
  type PlacedGroup,
} from '../../../src/map/boxes/group-layout.js';
import { cardInBox } from '../../../src/map/boxes/card-in-box.js';
import type { PlacedCardInBox } from '../../../src/map/boxes/file-shapes.js';
import { titleStripHeight } from '../../../src/map/boxes/box-sizes.js';
import { openLayouts } from '../../../src/map/boxes/open-layouts.js';
import { Direction, nearestSpot, placesOn } from '../../../src/map/boxes/nearest-spot.js';
import { CardMode } from '../../../src/map/card-text.js';
import { elementIdOf, type FileSpot } from '../../../src/map/map-state.js';
import { cardLinks } from '../../../src/model/card-links.js';
import { fileGroups, type FileGroup, type GroupFile } from '../../../src/model/file-groups.js';
import { groupLinks } from '../../../src/model/group-links.js';
import { bigChange } from '../../helpers/big-change.js';
import { found } from '../../helpers/found.js';
import { changeOf, madeUpChange, type MadeUpChange } from '../../helpers/made-up-change.js';
import { mapByFolderChange } from '../../helpers/map-by-folder-change.js';

const { left, right, up, down } = Direction;
const FILE = { width: 100, height: 28 };
const TITLE_HEIGHT = 44;
const SIDE = 10;
const BETWEEN = 8;

/** Where a box stands, how many columns its files are in, and how many files it has. */
type Drawn = readonly [x: number, y: number, columns: number, files: number];

interface NamedLayout {
  layout: GroupLayout;
  spots: ReadonlyMap<string, FileSpot>;
}

function boxOf([x, y, columns, count]: Drawn): PlacedGroup {
  const [group] = fileGroups(
    madeUpChange(Array.from({ length: count }, (_, i) => `f${String(i)}/f`)).codes,
    [],
  );

  if (group?.files.length !== count) {
    throw new Error('The files are not all in one group.');
  }

  return {
    group,
    x,
    y,
    width: 2 * SIDE + columns * (FILE.width + BETWEEN) - BETWEEN,
    height: TITLE_HEIGHT + Math.ceil(count / columns) * (FILE.height + BETWEEN),
    files: group.files.map((file, i) => ({
      file,
      name: file.path,
      x: SIDE + (i % columns) * (FILE.width + BETWEEN),
      y: TITLE_HEIGHT + Math.floor(i / columns) * (FILE.height + BETWEEN),
      ...FILE,
    })),
  };
}

/** The box `a` has the files `a1`, `a2` and so on, row by row. */
function drawn(boxes: Readonly<Record<string, Drawn>>): NamedLayout {
  const placed = Object.entries(boxes).map(([name, box]) => [name, boxOf(box)] as const);
  const spots = placed.flatMap(([name, { group }]): [string, FileSpot][] => [
    [name, { group }],
    ...group.files.map((file, i): [string, FileSpot] => [
      `${name}${String(i + 1)}`,
      { group, file },
    ]),
  ]);

  return {
    layout: { width: 1000, height: 1000, lines: [], groups: placed.map(([, box]) => box) },
    spots: new Map(spots),
  };
}

function nextTo({ layout, spots }: NamedLayout, from: string, direction: Direction): string {
  const start = spots.get(from);

  if (start === undefined) {
    throw new Error(`Nothing is ${from}`);
  }

  const next = nearestSpot(layout, start, direction);
  const [name = 'another spot'] =
    [...spots].find(([, { group, file }]) => group === next?.group && file === next.file) ?? [];

  return next === undefined ? 'none' : name;
}

interface Ways {
  all: FileSpot[];
  /** From each box and file, by its id, to where the arrow keys lead. */
  next: ReadonlyMap<string, string[]>;
  reachedFrom: (start: string) => number;
}

function waysOn(
  { codes, connections }: Pick<MadeUpChange, 'codes' | 'connections'>,
  mode: CardMode,
): Ways {
  const links = cardLinks(codes, connections);
  const groups = fileGroups(codes, links);
  const layout = groupLayouts({ groups, links: groupLinks(groups, links) })(mode);
  const all = groups.flatMap((group): FileSpot[] => [
    { group },
    ...group.files.map((file) => ({ group, file })),
  ]);
  const next = new Map(
    all.map((spot) => [
      elementIdOf(spot),
      Object.values(Direction).flatMap((direction) => {
        const found = nearestSpot(layout, spot, direction);

        return found === undefined ? [] : [elementIdOf(found)];
      }),
    ]),
  );

  const reachedFrom = (start: string): number => {
    const reached = new Set([start]);

    for (const spot of reached) {
      next.get(spot)?.forEach((other) => reached.add(other));
    }

    return reached.size;
  };

  return { all, next, reachedFrom };
}

/** One column, three columns, and two columns below the first. */
const BOXES = drawn({ a: [0, 0, 1, 3], b: [200, 0, 3, 5], c: [0, 220, 2, 3] });

describe('the nearest box or file in a direction', () => {
  it.each([
    ['a', { left: 'none', right: 'b', up: 'none', down: 'a1' }],
    ['a1', { left: 'none', right: 'b', up: 'a', down: 'a2' }],
    ['a3', { left: 'none', right: 'b4', up: 'a2', down: 'c' }],
    ['b', { left: 'a', right: 'none', up: 'none', down: 'b1' }],
    ['b1', { left: 'a', right: 'b2', up: 'b', down: 'b4' }],
    ['b2', { left: 'b1', right: 'b3', up: 'b', down: 'b5' }],
    ['b3', { left: 'b2', right: 'none', up: 'b', down: 'b5' }],
    ['b5', { left: 'b4', right: 'b3', up: 'b2', down: 'c' }],
    ['c', { left: 'none', right: 'b5', up: 'a3', down: 'c1' }],
    ['c2', { left: 'c1', right: 'b5', up: 'c', down: 'c3' }],
    ['c3', { left: 'none', right: 'c2', up: 'c1', down: 'none' }],
  ])('is known from each side of “%s”', (from, expected) => {
    const found = Object.fromEntries(
      [left, right, up, down].map((direction) => [direction, nextTo(BOXES, from, direction)]),
    );

    expect(found).toEqual(expected);
  });

  it('is the box straight ahead, and not a nearer one that is further to the side', () => {
    const boxes = drawn({ a: [0, 0, 1, 1], aside: [140, 120, 1, 1], ahead: [260, 0, 1, 1] });

    expect(nextTo(boxes, 'a', right)).toBe('ahead');
  });

  it('is the first in the order of Tab when two are as near', () => {
    const boxes = drawn({ a: [0, 200, 1, 1], above: [200, 100, 1, 1], below: [200, 277, 1, 1] });

    expect(nextTo(boxes, 'a', right)).toBe('above1');
  });

  it('is that one too when their places are no whole numbers', () => {
    const boxes = drawn({
      a: [422 / 3, 0, 1, 1],
      right: [842 / 3, 200, 1, 1],
      left: [2 / 3, 200, 1, 1],
    });

    expect(nextTo(boxes, 'a1', down)).toBe('right');
  });

  it('counts only what begins at the edge that the arrow points to, or beyond it', () => {
    const boxes = drawn({ a: [0, 0, 1, 1], touches: [120, 0, 1, 1], overlaps: [119, 200, 1, 1] });

    expect(nextTo(boxes, 'a', right)).toBe('touches');
    expect(nextTo(boxes, 'overlaps', left)).toBe('a1');
  });

  it.each([CardMode.compact, CardMode.detailed])(
    'leads from every box and file of a big change to every other one: %s',
    (mode) => {
      const { all, next, reachedFrom } = waysOn(mapByFolderChange(), mode);

      expect(all.length).toBeGreaterThan(40);
      expect([...next.keys()].filter((start) => reachedFrom(start) < all.length)).toEqual([]);
    },
  );

  it.each([
    ['many links', changeOf(bigChange(15).walkthrough)],
    ['no link', madeUpChange(Array.from({ length: 40 }, (_, i) => `f${String(i)}/f`))],
  ])('leads to every other one on a change with %s too', (_, change) => {
    const { all, next, reachedFrom } = waysOn(change, CardMode.compact);

    expect(all.length).toBeGreaterThan(40);
    expect([...next.keys()].filter((start) => reachedFrom(start) < all.length)).toEqual([]);
  });
});

type Opened = 'Folder' | 'all';

/** All places of the recorded big change with these boxes opened, and where each arrow leads. */
function waysWithOpen(opened: Opened, mode: CardMode): Ways {
  const { codes, connections } = mapByFolderChange();
  const links = cardLinks(codes, connections);
  const groups = fileGroups(codes, links);
  const open = new Set(groups.filter((group) => opened === 'all' || nameOf(group) === opened));
  const layout = openLayouts({ groups, links: groupLinks(groups, links) }, links)(mode, open);
  const all = placesOn(layout).map(({ spot }) => spot);
  const next = new Map(
    all.map((spot) => [
      elementIdOf(spot),
      [left, right, up, down].flatMap((direction) => {
        const nearest = nearestSpot(layout, spot, direction);

        return nearest === undefined ? [] : [elementIdOf(nearest)];
      }),
    ]),
  );

  return { all, next, reachedFrom: (start) => reachedBy(next, start) };
}

function nameOf({ namedAfter }: FileGroup): string | undefined {
  return namedAfter?.node.code.symbol.qualifiedName;
}

function reachedBy(next: Ways['next'], start: string): number {
  const reached = new Set([start]);

  for (const spot of reached) {
    next.get(spot)?.forEach((other) => reached.add(other));
  }

  return reached.size;
}

/** The box `a` with two files opened, the first with four cards in two columns, beside the closed box `b`. */
function drawnOpen(): NamedLayout {
  const { layout, spots } = drawn({ a: [0, 0, 1, 2], b: [400, 0, 1, 3] });
  const beside = found(layout.groups[1]);
  const { codes } = madeUpChange(['f0/one', 'f0/two', 'f0/three', 'f0/four', 'f1/only']);
  const group = found(fileGroups(codes, [])[0]);
  const [first, second] = [found(group.files[0]), found(group.files[1])];

  const cardsOf = ({ cards }: GroupFile): PlacedCardInBox[] =>
    cards.map((card, i) => ({
      content: cardInBox(card, () => 0),
      x: 8 + (i % 2) * 108,
      y: 36 + Math.floor(i / 2) * 32,
      ...FILE,
    }));
  const at = { x: SIDE, width: 224 };
  const files = [
    {
      file: first,
      name: 'f0',
      ...at,
      y: titleStripHeight(group),
      height: 104,
      cards: cardsOf(first),
    },
    { file: second, name: 'f1', ...at, y: 200, height: 72, cards: cardsOf(second) },
  ];
  const opened = { group, x: 0, y: 0, width: 244, height: 282, files, lines: [] };

  const names: [string, FileSpot][] = [
    ['a', { group }],
    ['a1', { group, file: first }],
    ...first.cards.map((card, i): [string, FileSpot] => [
      `a1.${String(i + 1)}`,
      { group, file: first, card },
    ]),
    ['a2', { group, file: second }],
    ...second.cards.map((card): [string, FileSpot] => ['a2.1', { group, file: second, card }]),
  ];

  return {
    layout: { ...layout, groups: [opened, beside] },
    spots: new Map([...[...spots].filter(([name]) => name.startsWith('b')), ...names]),
  };
}

describe('the nearest box, file or card in a direction, with a box opened', () => {
  const OPEN = drawnOpen();

  const partOf = (spot: FileSpot): unknown =>
    'card' in spot ? spot.card : (spot.file ?? spot.group);
  const names = new Map([...OPEN.spots].map(([name, spot]) => [partOf(spot), name]));

  const nameAt = (from: string, direction: Direction): string | undefined => {
    const next = nearestSpot(OPEN.layout, found(OPEN.spots.get(from)), direction);

    return next === undefined ? 'none' : names.get(partOf(next));
  };

  it('has them in the order of Tab: a file before its cards', () => {
    expect(placesOn(OPEN.layout).map(({ spot }) => names.get(partOf(spot)))).toEqual([
      ...['a', 'a1', 'a1.1', 'a1.2', 'a1.3', 'a1.4', 'a2', 'a2.1'],
      ...['b', 'b1', 'b2', 'b3'],
    ]);
  });

  it.each([
    ['a', { left: 'none', right: 'b', up: 'none', down: 'a1' }],
    ['a1', { left: 'none', right: 'b1', up: 'a', down: 'a1.1' }],
    ['a1.1', { left: 'none', right: 'a1.2', up: 'a1', down: 'a1.3' }],
    ['a1.2', { left: 'a1.1', right: 'b2', up: 'a1', down: 'a1.4' }],
    ['a1.3', { left: 'none', right: 'a1.4', up: 'a1.1', down: 'a2' }],
    ['a1.4', { left: 'a1.3', right: 'b3', up: 'a1.2', down: 'a2' }],
    ['a2', { left: 'none', right: 'b3', up: 'a1.3', down: 'a2.1' }],
    ['a2.1', { left: 'none', right: 'a1.4', up: 'a2', down: 'none' }],
    ['b2', { left: 'a1', right: 'none', up: 'b1', down: 'b3' }],
    ['b3', { left: 'a1.2', right: 'none', up: 'b2', down: 'a2' }],
  ])('is known from each side of “%s”', (from, expected) => {
    expect(
      Object.fromEntries([left, right, up, down].map((way) => [way, nameAt(from, way)])),
    ).toEqual(expected);
  });

  const OPENED: Opened[] = ['Folder', 'all'];

  it.each(
    OPENED.flatMap((opened) =>
      [CardMode.compact, CardMode.detailed].map((mode) => ({ opened, mode })),
    ),
  )(
    'leads from every box, file and card of a big change to every other one: $opened, $mode',
    ({ opened, mode }) => {
      const { all, next, reachedFrom } = waysWithOpen(opened, mode);

      expect(all.filter((spot) => 'card' in spot).length).toBeGreaterThan(20);
      expect([...next.keys()].filter((start) => reachedFrom(start) < all.length)).toEqual([]);
    },
  );
});
