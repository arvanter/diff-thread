import { describe, expect, it } from 'vitest';
import { cardInBox, type CardInBox } from '../../../src/map/boxes/card-in-box.js';
import { cardPlaces, fileShapes, type FileShape } from '../../../src/map/boxes/file-shapes.js';
import { CardMode } from '../../../src/map/card-text.js';
import { madeUpChange } from '../../helpers/made-up-change.js';

const letterOf = (index: number): string => String.fromCharCode(65 + Math.floor(index / 26));

/** Changed code with two letters in its name, each 56.38 wide, and detailed 196.98. */
const cardsFor = (count: number): CardInBox[] =>
  madeUpChange(
    Array.from(
      { length: count },
      (_, i) => `a/${String.fromCharCode(97 + (i % 26))}${letterOf(i)}`,
    ),
  ).codes.map((card) => cardInBox(card, () => 0));

const fileWith = (count: number, name = 'a.ts'): { name: string; cards: CardInBox[] } => ({
  name,
  cards: cardsFor(count),
});

const sizesOf = (shapes: readonly FileShape[]): string[] =>
  shapes.map(
    ({ columns, width, height }) => `${String(columns)}: ${String(width)} × ${String(height)}`,
  );

describe('the shapes of an opened file', () => {
  it.each([
    [1, [1]],
    [2, [1, 2]],
    [5, [1, 2, 3, 5]],
    [8, [1, 2, 3, 4, 8]],
    [9, [1, 2, 3, 5]],
    [22, [1, 2, 3, 4, 5]],
    [68, [1, 2, 3, 4, 5]],
  ])('have %i cards only in columns that make it lower', (count, columns) => {
    expect(fileShapes(fileWith(count), CardMode.compact).map((shape) => shape.columns)).toEqual(
      columns,
    );
  });

  it('have no empty column', () => {
    const emptyOnes = Array.from({ length: 70 }, (_, i) => fileWith(i + 1)).flatMap((file) =>
      fileShapes(file, CardMode.compact).filter(
        ({ columns }) =>
          new Set(cardPlaces(file, { width: 960, columns }, CardMode.compact).map(({ x }) => x))
            .size !== columns,
      ),
    );

    expect(emptyOnes).toEqual([]);
  });

  it('are as wide as the cards or the title need, and as high as the cards', () => {
    expect(sizesOf(fileShapes(fileWith(5), CardMode.compact))).toEqual([
      '1: 139 × 200',
      '2: 139 × 136',
      '3: 203 × 104',
      '5: 333 × 72',
    ]);
    expect(sizesOf(fileShapes(fileWith(2), CardMode.detailed))).toEqual([
      '1: 213 × 136',
      '2: 418 × 88',
    ]);
  });

  it('have room for a long name, its number of cards and a check box', () => {
    expect(sizesOf(fileShapes(fileWith(1, 'n'.repeat(30)), CardMode.compact))).toEqual([
      '1: 352 × 72',
    ]);
  });
});

describe('the cards of an opened file', () => {
  it('go down one column and then the next, 4 apart, and with 8 between columns', () => {
    const places = cardPlaces(fileWith(5), { width: 138, columns: 2 }, CardMode.compact);

    expect(places.map(({ x, y, width, height }) => [x, y, width, height])).toEqual([
      [8, 36, 57, 28],
      [8, 68, 57, 28],
      [8, 100, 57, 28],
      [73, 36, 57, 28],
      [73, 68, 57, 28],
    ]);
  });

  it('share the width of a wider file, detailed ones too', () => {
    const places = cardPlaces(fileWith(3), { width: 480, columns: 2 }, CardMode.detailed);

    expect(places.map(({ x, y, width, height }) => [x, y, width, height])).toEqual([
      [8, 36, 228, 44],
      [8, 84, 228, 44],
      [244, 36, 228, 44],
    ]);
  });

  it('are in reading order, with their words', () => {
    const file = fileWith(3);

    expect(
      cardPlaces(file, { width: 138, columns: 1 }, CardMode.compact).map(({ content }) => content),
    ).toEqual(file.cards);
  });
});
