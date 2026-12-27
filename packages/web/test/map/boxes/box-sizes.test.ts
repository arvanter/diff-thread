import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RING, boxSizes, filePlaces } from '../../../src/map/boxes/box-sizes.js';
import { fileNames } from '../../../src/map/boxes/file-names.js';
import { CardMode } from '../../../src/map/card-text.js';
import { cardLinks } from '../../../src/model/card-links.js';
import { fileGroups, type FileGroup, type GroupFile } from '../../../src/model/file-groups.js';
import { Dot } from '../../../src/ui/dot.js';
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

  it('have the sizes that the places of the new map were tried with', () => {
    expect(groups.map((group) => sizesOf(group, CardMode.compact, nameOf))).toEqual([
      ['211.04 × 230', '406.08 × 158', '601.12 × 122'],
      ['227.42 × 338', '438.84 × 194', '650.26 × 158'],
      ['237.4 × 158', '438.84 × 122', '650.26 × 86'],
      ['211.04 × 194', '406.08 × 122', '406.08 × 122'],
      ['209.05 × 86'],
      ['235.99 × 338', '455.98 × 194', '675.97 × 158'],
      ['260.18 × 338', '504.36 × 194', '748.54 × 158'],
      ['246.85 × 230', '438.84 × 158', '650.26 × 122'],
      ['256.3 × 86'],
    ]);
    expect(groups.map((group) => sizesOf(group, CardMode.detailed, nameOf))).toEqual([
      ['198.9 × 310', '381.8 × 206', '564.7 × 154'],
      ['209.05 × 466', '381.8 × 258', '564.7 × 206'],
      ['237.4 × 206', '381.8 × 154', '564.7 × 102'],
      ['206.46 × 258', '396.92 × 154', '396.92 × 154'],
      ['209.05 × 102'],
      ['227.95 × 466', '407.98 × 258', '603.97 × 206'],
      ['220.18 × 466', '424.36 × 258', '628.54 × 206'],
      ['246.85 × 310', '381.8 × 206', '564.7 × 154'],
      ['256.3 × 102'],
    ]);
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
