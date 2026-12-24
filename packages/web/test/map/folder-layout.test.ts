import { describe, expect, it } from 'vitest';
import type { FolderLevel } from '../../src/model/folders.js';
import { reviewOf } from '../../src/model/review.js';
import {
  folderLayoutOf,
  type FolderLayout,
  type FolderSizes,
  type PlacedFolder,
} from '../../src/map/folder-layout.js';
import type { Box } from '../../src/map/layout.js';
import { cardSize, cardText, CardMode } from '../../src/map/card-text.js';
import { bigChange } from '../helpers/big-change.js';
import { FIXTURE_NAMES, walkthroughOfFixture } from '../helpers/fixtures.js';
import { linksBetween } from '../helpers/linked.js';
import { modified, packageOf, story, symbolIn } from '../helpers/review-package.js';

const linked = linksBetween(symbolIn);

function levelOf(paths: readonly string[], ...links: string[]): FolderLevel {
  const [level] = reviewOf(
    packageOf({
      stories: paths.map((path) => story(modified(symbolIn(path)))),
      edgeUses: linked(...links),
    }),
  ).folderLevels;

  if (level === undefined) {
    throw new Error('There is no level.');
  }

  return level;
}

const SIZES: FolderSizes = {
  isOpen: () => true,
  ofCard: () => ({ width: 200, height: 40 }),
};

const boxOf = ({ x, y, width, height }: Box): number[] => [x, y, width, height];

const areApart = (one: Box, other: Box): boolean =>
  one.x + one.width <= other.x ||
  other.x + other.width <= one.x ||
  one.y + one.height <= other.y ||
  other.y + other.height <= one.y;

function overlaps(boxes: readonly Box[]): Box[][] {
  return boxes.flatMap((one, index) =>
    boxes
      .slice(index + 1)
      .filter((other) => !areApart(one, other))
      .map((other) => [one, other]),
  );
}

function outside({ width, height, cards, uses }: PlacedFolder): Box[] {
  return [...cards, ...uses].filter(
    (box) => box.x < 0 || box.y < 0 || box.x + box.width > width || box.y + box.height > height,
  );
}

describe('the boxes of folders', () => {
  it('have their cards in a grid below their links, and stand next to each other while there is room', () => {
    const { folders } = levelOf(
      ['src/a/x', 'src/a/y', 'src/a/z', 'src/b/w', 'src/c/v'],
      'src/a/x > src/b/w',
    );
    const layout = folderLayoutOf(folders, { ...SIZES, isOpen: ({ path }) => path === 'src/a' });
    const [first] = layout.folders;

    expect(layout.folders.map(boxOf)).toEqual([
      [0, 0, 512, 224],
      [584, 0, 340, 64],
      [0, 296, 340, 64],
    ]);
    expect(first?.uses.map(boxOf)).toEqual([[31, 52, 297, 24]]);
    expect(first?.cards.map(boxOf)).toEqual([
      [24, 104, 200, 40],
      [288, 104, 200, 40],
      [24, 160, 200, 40],
    ]);
    expect(layout.folders.map(({ cards }) => cards.length)).toEqual([3, 0, 0]);
    expect([layout.width, layout.height]).toEqual([924, 360]);
  });

  it('are three in a row when all are closed', () => {
    const { folders } = levelOf(['src/a/x', 'src/b/w', 'src/c/v', 'src/d/u']);
    const layout = folderLayoutOf(folders, { ...SIZES, isOpen: () => false });

    expect(layout.folders.map(({ x, y }) => [x, y])).toEqual([
      [0, 0],
      [412, 0],
      [824, 0],
      [0, 136],
    ]);
  });

  it('count the room between them, and start each row at the left', () => {
    const wide = Array.from({ length: 9 }, (_, index) => `src/b/w${String(index)}`);
    const { folders } = levelOf(['src/a/x', ...wide]);
    const layout = folderLayoutOf(folders, { ...SIZES, isOpen: ({ path }) => path === 'src/b' });
    const five = levelOf(['src/a/x', 'src/b/w', 'src/c/v', 'src/d/u', 'src/e/t']);

    expect(layout.folders.map(boxOf)).toEqual([
      [0, 0, 340, 64],
      [0, 136, 776, 252],
    ]);
    expect(
      folderLayoutOf(five.folders, { ...SIZES, isOpen: () => false })
        .folders.slice(3)
        .map(({ x, y }) => [x, y]),
    ).toEqual([
      [0, 136],
      [412, 136],
    ]);
  });

  it('are none without a folder', () => {
    expect(folderLayoutOf([], SIZES)).toEqual({ folders: [], lines: [], width: 0, height: 0 });
  });

  const layoutsOf = (levels: readonly FolderLevel[]): FolderLayout[] =>
    levels.flatMap(({ folders }) =>
      [CardMode.compact, CardMode.detailed].flatMap((mode) =>
        [() => true, () => false, ({ id }: { id: string }) => id.endsWith('1')].map((isOpen) =>
          folderLayoutOf(folders, {
            isOpen,
            ofCard: (node) => cardSize(cardText(node, mode), mode),
          }),
        ),
      ),
    );

  it.each([
    ...FIXTURE_NAMES.map((name) => ({ name, change: () => packageOf(walkthroughOfFixture(name)) })),
    { name: 'a big change', change: () => bigChange(40) },
  ])('never overlap, nor their cards and links, in $name', ({ change }) => {
    for (const { folders } of layoutsOf(reviewOf(change()).folderLevels)) {
      expect(overlaps(folders)).toEqual([]);

      for (const folder of folders) {
        expect(overlaps([...folder.cards, ...folder.uses])).toEqual([]);
        expect(outside(folder)).toEqual([]);
      }
    }
  });
});

describe('the lines between folders', () => {
  it('go from the row of a link to the title of the other folder, open or closed', () => {
    const { folders } = levelOf(
      ['src/a/x', 'src/b/w', 'src/c/v'],
      'src/a/x > src/b/w',
      'src/a/x > src/c/v',
      'src/c/v - src/a/x',
    );
    const layout = folderLayoutOf(folders, { ...SIZES, isOpen: ({ path }) => path === 'src/c' });

    expect(
      layout.lines.map(({ use, line, head }) => [use.from.path, use.to.path, line, head]),
    ).toEqual([
      ['src/a', 'src/b', 'M328 64C370 64 362 26 404 26', 'M412 26l-9 -5v10z'],
      ['src/a', 'src/c', 'M328 92C400 92 744 26 816 26', 'M824 26l-9 -5v10z'],
      ['src/c', 'src/a', 'M855 74C783 74 420 36 348 36', 'M340 36l9 -5v10z'],
    ]);
  });

  it('end at the side of the other folder’s box, also when that is open and wide', () => {
    const { folders } = levelOf(['src/a/x', 'src/a/y', 'src/a/z', 'src/b/w'], 'src/b/w > src/a/x');
    const layout = folderLayoutOf(folders, SIZES);

    expect(layout.folders.map(({ x, width }) => [x, width])).toEqual([
      [0, 512],
      [584, 340],
    ]);
    expect(layout.lines.map(({ head }) => head)).toEqual(['M512 36l9 -5v10z']);
  });
});
