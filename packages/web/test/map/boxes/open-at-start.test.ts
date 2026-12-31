import { beforeEach, describe, expect, it, vi } from 'vitest';
import { groupLayouts, isOpenBox, type GroupLayout } from '../../../src/map/boxes/group-layout.js';
import { placeLinkedBoxes } from '../../../src/map/boxes/linked-boxes.js';
import {
  openLayouts,
  type LayoutsOfChange,
  type OpenLayouts,
} from '../../../src/map/boxes/open-layouts.js';
import { CardMode, type Size } from '../../../src/map/card-text.js';
import { cardLinks } from '../../../src/model/card-links.js';
import { fileGroups, type FileGroup } from '../../../src/model/file-groups.js';
import { groupLinks } from '../../../src/model/group-links.js';
import { overlappingBoxes } from '../../helpers/drawn-lines.js';
import { found } from '../../helpers/found.js';
import { asTheyAre, mixed, turnedAround, type InOrder } from '../../helpers/in-order.js';
import { madeUpChange, type MadeUpChange } from '../../helpers/made-up-change.js';
import { mapByFolderChange } from '../../helpers/map-by-folder-change.js';

vi.mock('../../../src/map/boxes/linked-boxes.js', { spy: true });

const BOTH = [CardMode.compact, CardMode.detailed] as const;

/** Each piece of a file uses the other, so that the file has a box of its own. */
const pair = (file: string): string[] => [
  `${file}/${file}1 > ${file}/${file}2`,
  `${file}/${file}2 > ${file}/${file}1`,
];

/** Three boxes with a line and one without, of a file with long names. */
const SMALL = madeUpChange(
  [
    ...['a', 'b', 'c'].flatMap((file) => [`${file}/${file}1`, `${file}/${file}2`]),
    ...['aNameThatIsLongerThanAllOthers', 'n2', 'n3'].map((name) => `n/${name}`),
  ],
  ...['a', 'b', 'c'].flatMap(pair),
  'a/a1 > b/b1',
  'c/c1 > b/b2',
);

/** Two boxes with a line and two without, which keep their rows. */
const TWO_ALONE = madeUpChange(
  ['a', 'b', 'c', 'n'].flatMap((file) => [`${file}/${file}1`, `${file}/${file}2`]),
  ...['a', 'b', 'c', 'n'].flatMap(pair),
  'a/a1 > b/b1',
);

interface Placed {
  groups: FileGroup[];
  layouts: LayoutsOfChange;
}

function placed(
  { codes, connections }: Pick<MadeUpChange, 'codes' | 'connections'>,
  inOrder: InOrder = asTheyAre,
): Placed {
  const links = cardLinks(inOrder(codes), inOrder(connections));
  const groups = fileGroups(inOrder(codes), links);

  return { groups, layouts: openLayouts({ groups, links: groupLinks(groups, links) }, links) };
}

const nameOf = ({ files }: FileGroup): string => files.map(({ path }) => path).join();

const placesIn = ({ groups, lines, width, height }: GroupLayout): unknown => ({
  boxes: groups.map(({ group, files, lines: inside, ...box }) => [
    nameOf(group),
    box,
    files.map(({ file, x, y, cards }) => [file.path, x, y, cards?.length]),
    inside?.map(({ points }) => points),
  ]),
  lines: lines.map(({ points }) => points),
  size: [width, height],
});

const isOpenIn = ({ groups }: GroupLayout): boolean[] => groups.map(isOpenBox);

/** From left to right, each with its boxes from top to bottom. */
function columnsOf({ groups, lines }: GroupLayout): string[][] {
  const linked = groups.filter(({ group }) =>
    lines.some(({ link }) => link.first === group || link.second === group),
  );
  const middleOf = ({ x, width }: (typeof linked)[number]): number => x + width / 2;
  const middles = [...new Set(linked.map(middleOf))].sort((one, other) => one - other);

  return middles.map((middle) =>
    linked
      .filter((box) => middleOf(box) === middle)
      .sort((one, other) => one.y - other.y)
      .map(({ group }) => nameOf(group)),
  );
}

/** Where the box without a line is, seen from all others. */
function sideOf({ groups, lines }: GroupLayout): string {
  const alone = found(groups.find(({ group }) => nameOf(group) === 'src/n.ts'));
  const lowest = Math.max(
    ...groups.filter((box) => box !== alone).map(({ y, height }) => y + height),
  );

  expect(lines).not.toHaveLength(0);

  return alone.y >= lowest ? 'below' : 'beside';
}

beforeEach(() => {
  vi.mocked(placeLinkedBoxes).mockClear();
});

describe('a small change', () => {
  it.each(BOTH)('starts with all its boxes open, %s', (mode) => {
    const { groups, layouts } = placed(SMALL);
    const start = layouts(mode);

    expect(groups).toHaveLength(4);
    expect(isOpenIn(start)).toEqual([true, true, true, true]);
    expect(overlappingBoxes(start.groups)).toEqual([]);
    expect(layouts(mode, new Set(groups))).toBe(start);
  });

  it.each(BOTH)('keeps its columns and the side of a box without a line, %s', (mode) => {
    const { groups, layouts } = placed(SMALL);
    const start = layouts(mode);

    expect(columnsOf(start).flat()).toHaveLength(3);

    for (const open of [new Set<FileGroup>(), ...groups.map((group) => new Set([group]))]) {
      const map = layouts(mode, open);

      expect(isOpenIn(map)).toEqual(groups.map((group) => open.has(group)));
      expect(columnsOf(map)).toEqual(columnsOf(start));
      expect(sideOf(map)).toBe(sideOf(start));
    }

    expect(placesIn(layouts(mode))).toEqual(placesIn(start));
  });

  it.each([
    ['turned around', turnedAround],
    ['mixed', mixed],
  ])('has the same places with its code %s, all open and with one closed', (_, inOrder) => {
    const [before, after] = [placed(SMALL), placed(SMALL, inOrder)];
    const withoutFirst = ({ groups }: Placed): Set<FileGroup> =>
      new Set(groups.filter((group) => nameOf(group) !== 'src/a.ts'));

    for (const mode of BOTH) {
      const [one, other] = [before, after].map(({ layouts }) => placesIn(layouts(mode)));

      expect(other).toEqual(one);
      expect(placesIn(after.layouts(mode, withoutFirst(after)))).toEqual(
        placesIn(before.layouts(mode, withoutFirst(before))),
      );
    }
  });

  it.each([
    ['all open', (groups: readonly FileGroup[]) => new Set(groups)],
    ['one open', (groups: readonly FileGroup[]) => new Set(groups.slice(0, 1))],
    ['all closed', () => new Set<FileGroup>()],
  ])('has its boxes and files in the same columns with both kinds of cards, %s', (_, openOf) => {
    const { groups, layouts } = placed(SMALL);
    const [compact, detailed] = BOTH.map((mode) => layouts(mode, openOf(groups)));

    expect(columnsOf(found(detailed))).toEqual(columnsOf(found(compact)));
    expect(sideOf(found(detailed))).toBe(sideOf(found(compact)));
  });

  it.each<[string, (layouts: OpenLayouts, groups: readonly FileGroup[]) => void]>([
    ['the other kind of cards', (layouts) => layouts(CardMode.detailed)],
    ['all boxes closed', (layouts) => layouts(CardMode.compact, new Set())],
    ['one box open', (layouts, groups) => layouts(CardMode.detailed, new Set(groups.slice(0, 1)))],
  ])('is the same map when something else was asked for first: %s', (_, askFirst) => {
    const [before, after] = [placed(TWO_ALONE), placed(TWO_ALONE)];

    askFirst(after.layouts, after.groups);

    expect(isOpenIn(before.layouts(CardMode.compact))).not.toContain(false);

    for (const mode of BOTH) {
      for (const open of [undefined, 0, 1, before.groups.length]) {
        const [one, other] = [before, after].map(({ groups, layouts }) =>
          placesIn(layouts(mode, open === undefined ? open : new Set(groups.slice(0, open)))),
        );

        expect(other).toEqual(one);
      }
    }
  });

  it('is asked about once, and only when a map is asked for', () => {
    const { groups, layouts } = placed(SMALL);

    expect(placeLinkedBoxes).not.toHaveBeenCalled();

    layouts(CardMode.compact, new Set());

    const timesNow = vi.mocked(placeLinkedBoxes).mock.calls.length;

    expect(timesNow).toBe(groups.length + 2);

    layouts(CardMode.compact, new Set());

    expect(placeLinkedBoxes).toHaveBeenCalledTimes(timesNow);
  });
});

describe('the big change', () => {
  it('starts closed, as before, and works out one box at most to know it', () => {
    const big = mapByFolderChange();
    const { groups, layouts } = placed(big);
    const start = layouts(CardMode.compact);

    expect(vi.mocked(placeLinkedBoxes).mock.calls.length).toBeLessThanOrEqual(2);
    expect(isOpenIn(start)).toEqual(groups.map(() => false));

    const links = cardLinks(big.codes, big.connections);

    expect(placesIn(start)).toEqual(
      placesIn(groupLayouts({ groups, links: groupLinks(groups, links) })(CardMode.compact)),
    );
  });

  it('is found out in far less than a second', () => {
    const { layouts } = placed(mapByFolderChange());
    const before = performance.now();

    layouts(CardMode.compact);

    expect(performance.now() - before).toBeLessThan(1000);
  });
});

describe('the boxes that start open in a window', () => {
  const smallest = ({ width, height }: Size): Size => ({
    width: Math.ceil(width * 0.6 + 48),
    height: Math.ceil(height * 0.6 + 48),
  });

  it('are all of a small change where its opened map can be read, and else none', () => {
    const { groups, layouts } = placed(SMALL);
    const room = smallest(layouts(CardMode.compact, new Set(groups)));

    expect(layouts.opensIn(room)).toEqual(new Set(groups));
    expect(layouts.opensIn({ ...room, width: room.width - 1 })).toEqual(new Set());
    expect(layouts.opensIn({ ...room, height: room.height - 1 })).toEqual(new Set());
  });

  it('are those of the room that boxes are arranged for where the window has no size', () => {
    const [small, big] = [placed(SMALL), placed(mapByFolderChange())];

    expect(small.layouts.opensIn()).toEqual(new Set(small.groups));
    expect(big.layouts.opensIn()).toEqual(new Set());
  });

  it('are also those of a big change in a very large one, which moves no box', () => {
    const change = mapByFolderChange();
    const [asked, other] = [placed(change), placed(change)];
    const room = smallest(other.layouts(CardMode.compact, new Set(other.groups)));

    expect(asked.layouts.opensIn(room)).toEqual(new Set(asked.groups));
    expect(asked.layouts.opensIn({ ...room, width: room.width - 1 })).toEqual(new Set());

    for (const count of [0, 1, asked.groups.length]) {
      const [one, two] = [asked, other].map(({ groups, layouts }) =>
        placesIn(layouts(CardMode.compact, new Set(groups.slice(0, count)))),
      );

      expect(one).toEqual(two);
    }
  });
});
