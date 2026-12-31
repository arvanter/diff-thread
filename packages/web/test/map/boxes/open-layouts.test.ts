import type { ReviewPackage } from '@diffthread/core/types';
import { describe, expect, it, vi } from 'vitest';
import { boxSizes } from '../../../src/map/boxes/box-sizes.js';
import {
  groupLayouts,
  namesIn,
  placeThings,
  type GroupedBoxes,
  type GroupLayout,
  type PlacedGroup,
} from '../../../src/map/boxes/group-layout.js';
import { openLayouts, type OpenLayouts } from '../../../src/map/boxes/open-layouts.js';
import { openedBox } from '../../../src/map/boxes/opened-box.js';
import { CardMode } from '../../../src/map/card-text.js';
import type { Box } from '../../../src/map/layout.js';
import { cardLinks, userCounts, type LinkedCards } from '../../../src/model/card-links.js';
import { fileGroups, type FileGroup } from '../../../src/model/file-groups.js';
import { groupLinks } from '../../../src/model/group-links.js';
import { reviewOf } from '../../../src/model/review.js';
import { aroundAPick } from '../../helpers/around-a-pick.js';
import { bigChange } from '../../helpers/big-change.js';
import {
  linesBehindBoxes,
  linesOnTop,
  overlappingBoxes,
  type LineOfPlaces,
} from '../../helpers/drawn-lines.js';
import { everyFile } from '../../helpers/every-file.js';
import { asTheyAre, mixed, turnedAround, type InOrder } from '../../helpers/in-order.js';
import { madeUpChange } from '../../helpers/made-up-change.js';
import { mapByFolderChange } from '../../helpers/map-by-folder-change.js';

vi.mock('../../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

const BOTH = [CardMode.compact, CardMode.detailed] as const;

const NAMES = [
  'Folder',
  'AnyLayout',
  'PathLineKind',
  'MapState',
  'MapLayout',
  'MapByFolder',
  'PickedKind',
  'countWithFact',
  'MapLegendProps',
] as const;

interface Change {
  grouped: GroupedBoxes;
  cards: readonly LinkedCards[];
}

const layoutsOf = ({ grouped, cards }: Change): OpenLayouts => openLayouts(grouped, cards);

function recordedChange(inOrder: InOrder = asTheyAre): Change {
  const { codes, connections } = mapByFolderChange();
  const cards = cardLinks(inOrder(codes), inOrder(connections));
  const groups = fileGroups(inOrder(codes), cards);

  return { grouped: { groups, links: groupLinks(groups, cards) }, cards };
}

function changeIn(reviewPackage: ReviewPackage): Change {
  const { groupedFiles, linkedCards } = reviewOf(reviewPackage);

  return { grouped: groupedFiles, cards: linkedCards };
}

const nameOf = ({ namedAfter, files }: FileGroup): string =>
  namedAfter?.node.code.symbol.qualifiedName ?? files[0]?.path ?? '';

/** The groups with these names, in the order of the names. */
const named = ({ grouped }: Change, ...names: readonly string[]): Set<FileGroup> =>
  new Set(names.flatMap((name) => grouped.groups.filter((group) => nameOf(group) === name)));

const everyBox = ({ grouped }: Change): Set<FileGroup> => new Set(grouped.groups);

/** The middles of the boxes in one column are below each other. */
function columnsOf<Placed extends Box>(
  boxes: readonly Placed[],
  nameIn: (box: Placed) => string,
): string[][] {
  const middleOf = ({ x, width }: Placed): number => x + width / 2;
  const middles = [...new Set(boxes.map(middleOf))].sort((one, other) => one - other);

  return middles.map((middle) =>
    boxes
      .filter((box) => middleOf(box) === middle)
      .sort((one, other) => one.y - other.y)
      .map(nameIn),
  );
}

const boxName = ({ group }: PlacedGroup): string => nameOf(group);

const boxColumns = ({ groups }: Pick<GroupLayout, 'groups'>): string[][] =>
  columnsOf(groups, boxName);

/** Only files with a line have a column; there is a list for each box. */
const fileColumns = ({ groups }: GroupLayout): string[][][] =>
  groups.map(({ files, lines = [] }) => {
    const linked = new Set(lines.flatMap(({ link }) => [link.first, link.second]));

    return columnsOf(
      files.filter(({ file }) => linked.has(file)),
      ({ file }) => file.path,
    );
  });

const linesOf = ({ groups, lines }: GroupLayout): LineOfPlaces[] =>
  lines.map(({ link, points }) => ({
    ends: [
      groups.findIndex(({ group }) => group === link.first),
      groups.findIndex(({ group }) => group === link.second),
    ],
    points,
  }));

const fileLinesOf = ({ files, lines = [] }: PlacedGroup): LineOfPlaces[] =>
  lines.map(({ link, points }) => ({
    ends: [
      files.findIndex(({ file }) => file === link.first),
      files.findIndex(({ file }) => file === link.second),
    ],
    points,
  }));

/** The size of a box, and what is in it, without the cards and the links themselves. */
const shapeOf = ({
  group,
  width,
  height,
  files,
  lines,
}: Omit<PlacedGroup, 'x' | 'y'>): unknown => ({
  name: nameOf(group),
  size: [width, height],
  files: files.map(({ name, x, y, cards, ...file }) => ({
    name,
    at: [x, y, file.width, file.height],
    cards: cards?.map((card) => [
      card.content.title.name.whole,
      card.content.details,
      card.x,
      card.y,
      card.width,
    ]),
  })),
  lines: lines?.map(({ points, hasFreeWay }) => ({ points, hasFreeWay })),
});

const shapesWithout = ({ groups }: GroupLayout, open: ReadonlySet<FileGroup>): unknown[] =>
  groups.filter(({ group }) => !open.has(group)).map(shapeOf);

const placesIn = ({ groups, lines, width, height }: GroupLayout): unknown => ({
  boxes: groups.map((box) => [box.x, box.y, shapeOf(box)]),
  lines: lines.map(({ points, hasFreeWay }) => ({ points, hasFreeWay })),
  size: [width, height],
});

/** The places that a search of its own gives, which knows nothing of the map from before. */
function placedAnew(
  { grouped, cards }: Change,
  open: ReadonlySet<FileGroup>,
  mode: CardMode = CardMode.compact,
): Pick<GroupLayout, 'groups'> {
  const { groups, links } = grouped;
  const onTheMap = { links: cards, nameOf: namesIn(groups), usersOf: userCounts(cards) };
  const { boxes } = placeThings({ things: groups, links }, (group) =>
    open.has(group) ? [openedBox(group, onTheMap)(mode)] : boxSizes(group, onTheMap.nameOf, mode),
  );

  return {
    groups: groups.flatMap((group, i) => {
      const box = boxes[i];

      return box === undefined ? [] : [{ ...box, group, files: [] }];
    }),
  };
}

const big = recordedChange();
const bigMap = layoutsOf(big);

describe.each(BOTH)('the big change, %s', (mode) => {
  const closed = groupLayouts(big.grouped)(mode);

  it('has the closed map while no box is open', () => {
    expect(placesIn(bigMap(mode))).toEqual(placesIn(closed));
    expect(placesIn(bigMap(mode, new Set()))).toEqual(placesIn(closed));
  });

  it.each(NAMES)('keeps all other boxes and has each line free with %s open', (name) => {
    const open = named(big, name);
    const map = bigMap(mode, open);
    const lines = linesOf(map);

    expect(open.size).toBe(1);
    expect(boxColumns(map)).toEqual(boxColumns(closed));
    expect(shapesWithout(map, open)).toEqual(shapesWithout(closed, open));
    expect(overlappingBoxes(map.groups)).toEqual([]);
    expect(map.lines.every(({ link }, i) => link === big.grouped.links[i])).toBe(true);
    expect(lines).toHaveLength(29);
    expect(map.lines.every(({ hasFreeWay }) => hasFreeWay)).toBe(true);
    expect(linesBehindBoxes(lines, map.groups)).toEqual([]);
    expect(linesOnTop(lines)).toEqual([]);
  });

  it('has the opened box itself in its place, with its cards and lines', () => {
    const onTheMap = {
      links: big.cards,
      nameOf: namesIn(big.grouped.groups),
      usersOf: userCounts(big.cards),
    };
    const open = named(big, 'Folder');
    const [group] = open;
    const box = bigMap(mode, open).groups.find((placed) => placed.group === group);

    expect(box && shapeOf(box)).toEqual(
      group && shapeOf({ group, ...openedBox(group, onTheMap)(mode) }),
    );
    expect(box?.files.flatMap(({ cards = [] }) => cards)).toHaveLength(68);
    expect(box?.lines).toHaveLength(8);
  });

  it('keeps its columns with every box open, and has no line behind a box or a file', () => {
    const map = bigMap(mode, everyBox(big));

    expect(boxColumns(map)).toEqual(boxColumns(closed));
    expect(linesBehindBoxes(linesOf(map), map.groups)).toEqual([]);
    expect(map.groups.flatMap(fileLinesOf)).toHaveLength(57);
    expect(map.groups.flatMap((box) => linesBehindBoxes(fileLinesOf(box), box.files))).toEqual([]);
  });

  it('begins at 0, and ends with its last box or line', () => {
    const map = bigMap(mode, named(big, 'Folder', 'MapState'));
    const corners = map.groups.flatMap(({ x, y, width, height }) => [
      { x, y },
      { x: x + width, y: y + height },
    ]);
    const places = [...corners, ...map.lines.flatMap(({ points }) => points)];
    const [xs, ys] = [places.map(({ x }) => x), places.map(({ y }) => y)];

    expect([Math.min(...xs), Math.min(...ys)]).toEqual([0, 0]);
    expect([Math.max(...xs), Math.max(...ys)]).toEqual([map.width, map.height]);
  });

  it.each([
    ['turned around', turnedAround],
    ['mixed', mixed],
  ])('is the same with the cards and links %s', (_, inOrder) => {
    const other = recordedChange(inOrder);
    const otherMap = layoutsOf(other);

    for (const names of [['Folder'], ['AnyLayout', 'MapState'], NAMES]) {
      expect(placesIn(otherMap(mode, named(other, ...names)))).toEqual(
        placesIn(bigMap(mode, named(big, ...names))),
      );
    }
  });

  it('opens a box in less than a second', () => {
    const map = layoutsOf(big);

    map(mode);

    const start = performance.now();

    map(mode, named(big, 'AnyLayout'));

    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('the big change', () => {
  it('would have other boxes elsewhere with a search of its own for each map', () => {
    const elsewhere = boxColumns(placedAnew(big, named(big, 'Folder')));

    expect(boxColumns(placedAnew(big, new Set()))).toEqual(boxColumns(bigMap(CardMode.compact)));
    expect(elsewhere).not.toEqual(boxColumns(bigMap(CardMode.compact)));
  });

  it.each([
    ['no box', []],
    ['one box', ['Folder']],
    ['two boxes', ['AnyLayout', 'PathLineKind']],
  ])('keeps the columns of boxes and files with both kinds of cards, with %s open', (_, names) => {
    const [compact, detailed] = [
      bigMap(CardMode.compact, named(big, ...names)),
      bigMap(CardMode.detailed, named(big, ...names)),
    ];

    expect(boxColumns(detailed)).toEqual(boxColumns(compact));
    expect(fileColumns(detailed)).toEqual(fileColumns(compact));
    expect(fileColumns(compact).filter((columns) => columns.length > 0)).toHaveLength(names.length);
  });
});

describe.each(BOTH)('a map that was asked for before, %s', (mode) => {
  it('is the one from before when a box is opened and closed again', () => {
    const map = layoutsOf(big);
    const before = map(mode);

    map(mode, named(big, 'Folder'));

    expect(map(mode) === before).toBe(true);
  });

  it('is the closed one also when that is asked for only after an opened one', () => {
    const map = layoutsOf(big);

    map(mode, named(big, 'Folder'));

    expect(placesIn(map(mode))).toEqual(placesIn(bigMap(mode)));
  });

  it('is the same whatever was opened first, or opened and closed in between', () => {
    const [one, other] = [layoutsOf(big), layoutsOf(big)];

    one(mode, named(big, 'Folder'));
    other(mode, named(big, 'MapState'));
    other(mode, named(big, 'MapState', 'PickedKind'));
    other(mode, named(big, 'MapState', 'PickedKind', 'Folder'));

    expect(placesIn(other(mode, named(big, 'MapState', 'Folder')))).toEqual(
      placesIn(one(mode, named(big, 'Folder', 'MapState'))),
    );
  });

  it('is the same object, also with the boxes in the set the other way round', () => {
    const map = layoutsOf(big);
    const opened = map(mode, named(big, 'Folder', 'MapState'));

    expect(map(mode, named(big, 'MapState', 'Folder')) === opened).toBe(true);
    expect(map(mode) === map(mode, new Set())).toBe(true);
  });

  it('is the same object after the other kind of cards', () => {
    const map = layoutsOf(big);
    const open = named(big, 'Folder');
    const opened = map(mode, open);

    for (const other of BOTH) {
      map(other, open);
    }

    expect(map(mode, open) === opened).toBe(true);
  });

  it('is the same object after other boxes were opened, until 20 others were asked for later', () => {
    const change = changeIn(bigChange(7));
    const map = layoutsOf(change);
    const { groups } = change.grouped;
    const pairs = groups.flatMap((one, i) => groups.slice(i + 1).map((other) => [one, other]));
    const others = pairs.slice(0, 20).map((open) => new Set(open));
    const open = everyBox(change);
    const opened = map(mode, open);

    expect(others).toHaveLength(20);

    others.slice(1).forEach((other) => map(mode, other));

    expect(map(mode, open) === opened).toBe(true);

    others.forEach((other) => map(mode, other));

    const anew = map(mode, open);

    expect(anew === opened).toBe(false);
    expect(anew).toEqual(opened);
  });

  it('is the same when the other kind of cards was asked for first', () => {
    const map = layoutsOf(big);
    const open = named(big, 'Folder');

    for (const other of [...BOTH].reverse()) {
      map(other, open);
    }

    expect(placesIn(map(mode, open))).toEqual(placesIn(bigMap(mode, open)));
  });
});

interface WithoutLine {
  isBelow: boolean;
  rows: string[][];
  shapes: unknown[];
}

/** How the boxes without a line stand, and the shapes of those that are closed. */
function withoutLine(
  { grouped }: Change,
  { groups }: Pick<GroupLayout, 'groups'>,
  open: ReadonlySet<FileGroup> = new Set(),
): WithoutLine {
  const linked = new Set(grouped.links.flatMap(({ first, second }) => [first, second]));
  const alone = groups.filter(({ group }) => !linked.has(group));
  const others = groups.filter(({ group }) => linked.has(group));
  const tops = [...new Set(alone.map(({ y }) => y))].sort((one, other) => one - other);

  return {
    isBelow: Math.min(...tops) >= Math.max(0, ...others.map(({ y, height }) => y + height)),
    rows: tops.map((top) => alone.filter(({ y }) => y === top).map(boxName)),
    shapes: alone
      .filter(({ group }) => !open.has(group))
      .map(({ width, height }) => [width, height]),
  };
}

describe.each([
  [CardMode.compact, [2, 2, 2, 2, 2]],
  [CardMode.detailed, [3, 3, 3, 1]],
])('boxes without a line, %s', (mode, rowsOfTen) => {
  /** With one box below two that have a line. */
  const flat = changeIn(everyFile());
  /** With one box beside eight that have a line. */
  const tall = changeIn(aroundAPick());
  /** With ten boxes, none of which has a line. */
  const loose = changeIn(bigChange(10));
  const storyBox = (story: number): string =>
    `Story${String(story)}Service.loadEverythingThatStep1Needs`;

  it('would stand on another side, or in other rows, with a search of its own for each map', () => {
    const anew = (change: Change, ...names: string[]): WithoutLine =>
      withoutLine(change, placedAnew(change, named(change, ...names), mode));

    expect(anew(flat).isBelow).toBe(true);
    expect(anew(flat, 'OrdersAfterDeliveryPage.refund', 'oldRefund').isBelow).toBe(false);
    expect(anew(loose).rows.map(({ length }) => length)).toEqual(rowsOfTen);
    expect(anew(loose, storyBox(3)).rows).not.toEqual(anew(loose).rows);
    expect(anew(loose, storyBox(3), storyBox(7)).rows).not.toEqual(anew(loose).rows);
  });

  it.each([
    ['the first', ['OrdersAfterDeliveryPage.refund']],
    ['the second', ['oldRefund']],
    ['both', ['OrdersAfterDeliveryPage.refund', 'oldRefund']],
  ])('stay below the others with %s of these open', (_, names) => {
    const map = layoutsOf(flat);
    const open = named(flat, ...names);
    const closed = map(mode);
    const opened = map(mode, open);

    expect(open.size).toBe(names.length);
    expect(withoutLine(flat, closed)).toMatchObject({ isBelow: true, rows: [['src/alone.ts']] });
    expect(withoutLine(flat, opened)).toEqual(withoutLine(flat, closed));
    expect(overlappingBoxes(opened.groups)).toEqual([]);
    expect(map(mode) === closed).toBe(true);
  });

  it.each([
    ['one is open', [3]],
    ['two are open', [3, 7]],
    ['the same two were opened the other way round', [7, 3]],
  ])('keep their rows and shapes when none has a line and %s', (_, stories) => {
    const map = layoutsOf(loose);
    const closed = map(mode);
    const open = named(loose, ...stories.map(storyBox));

    for (const story of stories) {
      map(mode, named(loose, storyBox(story)));
    }

    const opened = map(mode, open);
    const before = withoutLine(loose, closed, open);

    expect(open.size).toBe(stories.length);
    expect(before.rows.map(({ length }) => length)).toEqual(rowsOfTen);
    expect(withoutLine(loose, opened, open)).toEqual(before);
    expect(overlappingBoxes(opened.groups)).toEqual([]);
    expect([
      Math.min(...opened.groups.map(({ x }) => x)),
      Math.min(...opened.groups.map(({ y }) => y)),
    ]).toEqual([0, 0]);
    expect(map(mode) === closed).toBe(true);
  });

  it.each([
    ['with a line', 'b3', 'src/n.ts'],
    ['without one', 'src/n.ts', 'b3'],
  ])('stay beside the others when the box %s is opened first', (_, first, second) => {
    const map = layoutsOf(tall);
    const closed = map(mode);
    const [one, both] = [named(tall, first), named(tall, first, second)];
    const opened = [map(mode, one), map(mode, both)];
    const alone = map(mode, named(tall, second));
    const atOnce = layoutsOf(tall);

    expect([one.size, both.size]).toEqual([1, 2]);

    for (const layout of [...opened, alone]) {
      expect(withoutLine(tall, layout)).toMatchObject({ isBelow: false, rows: [['src/n.ts']] });
      expect(overlappingBoxes(layout.groups)).toEqual([]);
      expect(linesBehindBoxes(linesOf(layout), layout.groups)).toEqual([]);
    }

    expect(opened.map(placesIn).at(-1)).toEqual(placesIn(atOnce(mode, both)));
    expect(placesIn(alone)).toEqual(placesIn(atOnce(mode, named(tall, second))));
    expect(map(mode) === closed).toBe(true);
  });

  it('is the whole map when a change has only one', () => {
    const { codes, links } = madeUpChange(['a/a', 'b/b'], 'a/a > b/b');
    const groups = fileGroups(codes, links);
    const map = openLayouts({ groups, links: [] }, links);
    const closed = map(mode);
    const opened = map(mode, new Set(groups));
    const [box] = opened.groups;

    expect(opened.groups).toHaveLength(1);
    expect(box).toMatchObject({ x: 0, y: 0, width: opened.width, height: opened.height });
    expect(box?.files.map(({ cards }) => cards?.length)).toEqual([1, 1]);
    expect(map(mode) === closed).toBe(true);
    expect(closed.groups[0]?.files.map(({ cards }) => cards)).toEqual([undefined, undefined]);
  });
});

describe('a set of open boxes', () => {
  it('that aren’t on the map opens none', () => {
    const map = layoutsOf(big);

    expect(map(CardMode.compact, everyBox(recordedChange())) === map(CardMode.compact)).toBe(true);
  });

  it('gives an empty map for a change without a box', () => {
    const map = openLayouts({ groups: [], links: [] }, []);

    expect(map(CardMode.detailed, everyBox(big))).toEqual({
      groups: [],
      lines: [],
      width: 0,
      height: 0,
    });
  });
});
