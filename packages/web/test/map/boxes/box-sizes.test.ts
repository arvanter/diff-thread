import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  RING,
  boxSizes,
  filePlaces,
  placeSquaresInFile,
} from '../../../src/map/boxes/box-sizes.js';
import { fileNames } from '../../../src/map/boxes/file-names.js';
import { CardMode } from '../../../src/map/card-text.js';
import { cardLinks } from '../../../src/model/card-links.js';
import { fileGroups, type FileGroup, type GroupFile } from '../../../src/model/file-groups.js';
import { Dot } from '../../../src/ui/dot.js';
import { fileOfCards } from '../../helpers/cards-of-a-file.js';
import { madeUpChange } from '../../helpers/made-up-change.js';
import { mapByFolderChange } from '../../helpers/map-by-folder-change.js';

/** At the sides of a box. */
const SIDES = 24;

const file = (path: string, more: Partial<GroupFile> = {}): GroupFile => ({
  path,
  cards: [],
  lines: { added: 1, removed: 1 },
  cardsWithWarning: 0,
  isRemoved: false,
  isUnchanged: false,
  ...more,
});

/** `a.ts` and so on: one such file is not as wide as the title of a box. */
const filesNamed = (names: string): GroupFile[] =>
  names.split('').map((name) => file(`${name}.ts`));

/** Named after code with that name; without a name it has the files on their own. */
function groupOf(name: string | undefined, files: GroupFile[]): FileGroup {
  const [namedAfter] = name === undefined ? [] : madeUpChange([`any/${name}`]).codes;

  return { cards: [], files, ...(namedAfter === undefined ? {} : { namedAfter }) };
}

const rounded = (size: number): number => Number(size.toFixed(2));

/** `width × height`, with its files in one column, in two and in three. */
const sizesOf = (
  group: FileGroup,
  mode: CardMode = CardMode.compact,
  nameOf = fileNames(group.files.map(({ path }) => path)),
): string[] =>
  boxSizes(group, nameOf, mode).map(
    ({ width, height }) => `${String(rounded(width))} × ${String(rounded(height))}`,
  );

/** Of each file from the corner of its box. */
const placesIn = (
  group: FileGroup,
  size: { width: number; columns: number },
  mode: CardMode = CardMode.compact,
): number[][] =>
  filePlaces(group, size, mode).map(({ x, y, width, height }) =>
    [x, y, width, height].map(rounded),
  );

describe('the size of a box', () => {
  const FOLDER_BOX = file('folder-box.tsx', {
    lines: { added: 191, removed: 0 },
    cardsWithWarning: 1,
  });

  it('is that of its file and the room around it, where the file is wider than the title', () => {
    const group = groupOf('Box', [FOLDER_BOX]);

    expect(sizesOf(group)).toEqual([`${String(170.66 + SIDES)} × 86`]);
    expect(sizesOf(group, CardMode.detailed)).toEqual([`${String(174.9 + SIDES)} × 102`]);
  });

  it('has no room for a ring where no card of the file has a warning', () => {
    const group = groupOf('Box', [{ ...FOLDER_BOX, cardsWithWarning: 0 }]);

    expect(sizesOf(group)).toEqual([`${String(154.66 + SIDES)} × 86`]);
    expect(sizesOf(group, CardMode.detailed)).toEqual([`${String(135.78 + SIDES)} × 102`]);
  });

  it('counts a ring as wide as the smallest dot', () => {
    const dot = createElement(Dot, { lines: { added: 0, removed: 0 }, isWarned: true });

    expect(renderToStaticMarkup(dot)).toContain(`width:${String(RING)}px;`);
  });

  it('has room for the title and the words at the end of it', () => {
    expect(sizesOf(groupOf('countWithFact', filesNamed('a')))).toEqual(['246.85 × 86']);
    expect(sizesOf(groupOf('Box.<template>', filesNamed('a')))).toEqual(['265.75 × 86']);
    expect(sizesOf(groupOf('n'.repeat(50), filesNamed('a')))).toEqual(['445.3 × 86']);
  });

  it('is 16 higher for the files on their own, which say why they are there', () => {
    const group = groupOf(undefined, filesNamed('a'));

    expect(sizesOf(group)).toEqual(['294.1 × 102']);
    expect(sizesOf(group, CardMode.detailed)).toEqual(['294.1 × 118']);
  });

  it('has up to three columns, never more than files, and no room for a column that stays empty', () => {
    expect(sizesOf(groupOf('B', filesNamed('a')))).toEqual(['133.45 × 86']);
    expect(sizesOf(groupOf('B', filesNamed('ab')))).toEqual(['133.45 × 122', '177.52 × 86']);
    expect(sizesOf(groupOf('B', filesNamed('abcd')))).toEqual([
      '133.45 × 194',
      '177.52 × 122',
      '177.52 × 122',
    ]);
    expect(sizesOf(groupOf('B', filesNamed('abcde')))).toEqual([
      '133.45 × 230',
      '177.52 × 158',
      '258.28 × 122',
    ]);
  });

  it('has as many columns as files for the files on their own', () => {
    const columnsOf = (name: string | undefined): number[] =>
      boxSizes(groupOf(name, filesNamed('abcdef')), (path) => path, CardMode.compact).map(
        ({ columns }) => columns,
      );

    expect(columnsOf(undefined)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(columnsOf('B')).toEqual([1, 2, 3]);
  });

  it('says how many columns it is for, also when the last one stays empty', () => {
    const columnsOf = (names: string): number[] =>
      boxSizes(groupOf('B', filesNamed(names)), (path) => path, CardMode.compact).map(
        ({ columns }) => columns,
      );

    expect(['a', 'ab', 'abcd', 'abcde'].map(columnsOf)).toEqual([
      [1],
      [1, 2],
      [1, 2, 3],
      [1, 2, 3],
    ]);
  });

  it('goes by the widest file, a name cut to 34 letters, and wide letters as two', () => {
    const short = file('a.ts');
    const widthWith = (path: string): string | undefined =>
      sizesOf(groupOf('B', [short, file(path)]))[0];

    expect(widthWith(`${'n'.repeat(37)}.ts`)).toBe(`${String(318.46 + SIDES)} × 122`);
    expect(widthWith('名前を持つ関数の長い名前.ts')).toBe('285.13 × 122');
    expect(widthWith(`${'n'.repeat(24)}.ts`)).toBe('285.13 × 122');
  });
});

describe('the boxes of the change that brought the map by folder', () => {
  const { codes, connections } = mapByFolderChange();
  const groups = fileGroups(codes, cardLinks(codes, connections));
  const nameOf = fileNames(groups.flatMap(({ files }) => files.map(({ path }) => path)));

  it('have the sizes that the kept places of the map are for', () => {
    expect(groups.map((group) => sizesOf(group, CardMode.compact, nameOf))).toEqual([
      ['191.09 × 292', '366.18 × 210', '541.27 × 164'],
      ['226.42 × 358', '436.84 × 214', '647.26 × 178'],
      ['237.4 × 188', '358.84 × 153', '530.26 × 96'],
      ['232.04 × 215', '448.08 × 143', '448.08 × 143'],
      ['209.05 × 107'],
      ['235.99 × 358', '455.98 × 214', '675.97 × 178'],
      ['248.18 × 348', '480.36 × 204', '712.54 × 168'],
      ['246.85 × 230', '414.84 × 158', '614.26 × 122'],
      ['256.3 × 96'],
    ]);
    expect(groups.map((group) => sizesOf(group, CardMode.detailed, nameOf))).toEqual([
      ['191.09 × 372', '366.18 × 258', '541.27 × 196'],
      ['226.42 × 486', '436.84 × 278', '647.26 × 226'],
      ['237.4 × 236', '358.84 × 185', '530.26 × 112'],
      ['232.04 × 279', '448.08 × 175', '448.08 × 175'],
      ['209.05 × 123'],
      ['227.95 × 486', '407.98 × 278', '603.97 × 226'],
      ['248.18 × 476', '480.36 × 268', '712.54 × 216'],
      ['246.85 × 310', '414.84 × 206', '614.26 × 154'],
      ['256.3 × 112'],
    ]);
  });
});

describe('a file with squares', () => {
  const withCards = (cards: string, path = 'folder-box.tsx'): GroupFile => ({
    ...fileOfCards(cards),
    path,
    lines: { added: 1, removed: 1 },
  });
  const widthOf = (cards: string, mode?: CardMode): string | undefined =>
    sizesOf(groupOf('B', [withCards(cards)]), mode)[0]?.split(' ')[0];
  const { compact, detailed } = CardMode;

  /** What the name needs, and the room at both sides of it. */
  const NAME = 114.66 + 16 + SIDES;

  it('has room beside its name for up to five, and for the ring of a warning on unchanged code', () => {
    expect(widthOf('c')).toBe(String(rounded(NAME + 8 + 9)));
    expect(widthOf('ccCcc')).toBe(String(rounded(NAME + 8 + 53)));
    expect(widthOf('cuU')).toBe(String(rounded(NAME + 8 + 9 + 16)));
    expect(widthOf('ccCcc', detailed)).toBe(widthOf('ccCcc'));
  });

  it('is no wider for more of them, which stand below its name', () => {
    expect(widthOf('cccccc')).toBe(String(rounded(NAME)));
    expect(widthOf('c'.repeat(28))).toBe(String(rounded(NAME)));
    expect(widthOf('c'.repeat(28), detailed)).toBe(String(rounded(NAME)));
  });

  it('is as high as its text with up to five, and has a row of 11 for each more that it needs', () => {
    const heightOf = (count: number, mode: CardMode): number | undefined =>
      filePlaces(groupOf('B', [withCards('c'.repeat(count))]), { width: 126, columns: 1 }, mode)[0]
        ?.height;

    expect([1, 5, 6, 8, 9, 28].map((count) => heightOf(count, compact))).toEqual([
      28, 28, 38, 38, 49, 71,
    ]);
    expect([1, 5, 6, 8, 9, 28].map((count) => heightOf(count, detailed))).toEqual([
      44, 44, 54, 54, 65, 87,
    ]);
  });

  it.each([compact, detailed])('has them all inside it, and none on its text: %s', (mode) => {
    const file = withCards('cCcucU'.repeat(5));
    const [place] = filePlaces(groupOf('B', [file]), { width: 126, columns: 1 }, mode);
    const squares = place === undefined ? [] : placeSquaresInFile(file, place, mode);

    expect(squares).toHaveLength(20);
    expect(Math.min(...squares.map(({ y }) => y))).toBe(mode === compact ? 25 : 41);
    expect(Math.max(...squares.map(({ y, height }) => y + height))).toBe((place?.height ?? 0) - 4);
    expect(Math.max(...squares.map(({ x, width }) => x + width))).toBeLessThanOrEqual(94);
  });

  it('moves the files below it in its column, and none beside it', () => {
    const files = ['c'.repeat(9), 'c', 'c', 'c'].map((cards, i) =>
      withCards(cards, `${String(i)}.ts`),
    );

    expect(
      placesIn(groupOf('B', files), { width: 236, columns: 2 }).map(([, y, , height]) => [
        y,
        height,
      ]),
    ).toEqual([
      [46, 49],
      [103, 28],
      [46, 28],
      [82, 28],
    ]);
  });

  it('has the rows of the width that its box gets on the grid of the map', () => {
    const narrow = groupOf('B', [withCards('c'.repeat(11))]);
    const [size] = boxSizes(narrow, (path) => path, compact);
    const heightAt = (width: number): number | undefined =>
      filePlaces(narrow, { width, columns: 1 }, compact)[0]?.height;

    expect(size?.width).toBeCloseTo(NAME);
    expect([size?.width ?? 0, 168].map(heightAt)).toEqual([49, 38]);
    expect(size?.height).toBe(46 + 38 + 12);
  });
});

describe('the places of the files in a box', () => {
  it('fill the first column from top to bottom, and then the next', () => {
    const [four, five] = ['abcd', 'abcde'].map((names) => groupOf('B', filesNamed(names))) as [
      FileGroup,
      FileGroup,
    ];

    expect(placesIn(four, { width: 133.45, columns: 1 })).toEqual([
      [12, 46, 109.45, 28],
      [12, 82, 109.45, 28],
      [12, 118, 109.45, 28],
      [12, 154, 109.45, 28],
    ]);
    expect(placesIn(four, { width: 177.52, columns: 2 })).toEqual([
      [12, 46, 72.76, 28],
      [12, 82, 72.76, 28],
      [92.76, 46, 72.76, 28],
      [92.76, 82, 72.76, 28],
    ]);
    expect(placesIn(five, { width: 177.52, columns: 2 })).toEqual([
      [12, 46, 72.76, 28],
      [12, 82, 72.76, 28],
      [12, 118, 72.76, 28],
      [92.76, 46, 72.76, 28],
      [92.76, 82, 72.76, 28],
    ]);
    expect(placesIn(five, { width: 258.28, columns: 3 }).map(([x, y]) => [x, y])).toEqual([
      [12, 46],
      [12, 82],
      [92.76, 46],
      [92.76, 82],
      [173.52, 46],
    ]);
  });

  it('leave no room for a column that stays empty', () => {
    const four = groupOf('B', filesNamed('abcd'));

    expect(placesIn(four, { width: 177.52, columns: 3 })).toEqual(
      placesIn(four, { width: 177.52, columns: 2 }),
    );
  });

  it('are as wide as the box less its sides, also when it is wider than they need', () => {
    const group = groupOf('countWithFact', filesNamed('a'));

    expect(placesIn(group, { width: 246.85, columns: 1 })).toEqual([[12, 46, 222.85, 28]]);
    expect(placesIn(group, { width: 266.85, columns: 1 })).toEqual([[12, 46, 242.85, 28]]);
  });

  it('are higher when detailed, and 16 lower in the box of the files on their own', () => {
    const [group, alone] = ['B', undefined].map((name) => groupOf(name, filesNamed('ab'))) as [
      FileGroup,
      FileGroup,
    ];

    expect(placesIn(group, { width: 144.66, columns: 1 }, CardMode.detailed)).toEqual([
      [12, 46, 120.66, 44],
      [12, 98, 120.66, 44],
    ]);
    expect(placesIn(alone, { width: 294.1, columns: 1 }).map(([, y]) => y)).toEqual([62, 98]);
  });
});
