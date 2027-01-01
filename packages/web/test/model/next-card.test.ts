import { describe, expect, it } from 'vitest';
import { findCardBeside, findFirstLeft, findNextLeft } from '../../src/model/next-card.js';
import type { PlacedCode } from '../../src/model/placed-code.js';
import { reviewOf } from '../../src/model/review.js';
import { NOTHING_REVIEWED, getChangedPieces, type Reviewed } from '../../src/model/reviewed.js';
import { found } from '../helpers/found.js';
import {
  fullStep,
  modified,
  packageOf,
  removed,
  story,
  symbolAt,
  unchanged,
} from '../helpers/review-package.js';

const symbols = {
  one: symbolAt('src/a.ts', 'one'),
  kept: symbolAt('src/a.ts', 'kept'),
  two: symbolAt('src/b.ts', 'two'),
  old: symbolAt('src/b.ts', 'old'),
  last: symbolAt('src/a.ts', 'last'),
};

const { cards, groupedFiles } = reviewOf(
  packageOf({
    stories: [
      story(
        modified(symbols.one),
        { ...fullStep(modified(symbols.two), 1), via: [symbols.kept] },
        fullStep(removed(symbols.old), 1),
        fullStep(modified(symbols.last), 1),
      ),
    ],
    context: {
      symbols: [unchanged(symbols.kept, 3)],
      edges: [],
      frontier: [],
    },
  }),
);

const nameOf = (card: PlacedCode | undefined): string | undefined =>
  card?.node.code.symbol.qualifiedName;
const cardOf = (name: string): PlacedCode => found(cards.find((card) => nameOf(card) === name));
const marked = (...names: string[]): Reviewed => new Set(getChangedPieces(names.map(cardOf)));
const order = cards.map((card) => found(nameOf(card)));
const [first = '', ...rest] = order;
const lastOfAll = found(rest.at(-1));
const allMarked = marked(...order);

describe('the card beside another', () => {
  it('is the next or the one before in reading order, unchanged ones too, and round at both ends', () => {
    expect(order).toEqual(['one', 'kept', 'two', 'old', 'last']);
    expect(order.map((name) => nameOf(findCardBeside(cards, cardOf(name), 1)))).toEqual([
      ...rest,
      first,
    ]);
    expect(order.map((name) => nameOf(findCardBeside(cards, cardOf(name), -1)))).toEqual([
      lastOfAll,
      ...order.slice(0, -1),
    ]);
  });

  it('is the first when there is none to go on from, and the same card when it is the only one', () => {
    const only = cardOf('one');

    expect(findCardBeside(cards, undefined, 1)).toBe(cards[0]);
    expect(findCardBeside([only], only, 1)).toBe(only);
    expect(findCardBeside([], undefined, 1)).toBeUndefined();
  });
});

describe('the next card that is left', () => {
  it('passes over marked and unchanged ones', () => {
    expect(nameOf(findNextLeft(cards, cardOf('one'), marked('one', 'two')))).toBe('old');
    expect(nameOf(findNextLeft(cards, cardOf('kept'), NOTHING_REVIEWED))).toBe('two');
  });

  it('goes on from the start after the last', () => {
    expect(nameOf(findNextLeft(cards, cardOf('last'), marked('last')))).toBe('one');
    expect(nameOf(findNextLeft(cards, cardOf('last'), marked('last', 'one')))).toBe('two');
  });

  it('is the card itself when only that is left, and none when all are marked', () => {
    expect(nameOf(findNextLeft(cards, cardOf('two'), marked('one', 'old', 'last')))).toBe('two');
    expect(findNextLeft(cards, cardOf('two'), allMarked)).toBeUndefined();
  });
});

describe('the first card that is left', () => {
  const fileB = found(
    groupedFiles.groups.flatMap(({ files }) => files).find(({ path }) => path === 'src/b.ts'),
  );

  it('is that of the whole change, or of the picked file or box', () => {
    expect(nameOf(findFirstLeft(cards, undefined, NOTHING_REVIEWED))).toBe('one');
    expect(nameOf(findFirstLeft(cards, fileB.cards, NOTHING_REVIEWED))).toBe('two');
    expect(nameOf(findFirstLeft(cards, fileB.cards, marked('two')))).toBe('old');
    expect(nameOf(findFirstLeft(cards, groupedFiles.groups[0]?.cards, marked('one')))).toBe('two');
  });

  it('is that of the whole change when none is left there', () => {
    expect(nameOf(findFirstLeft(cards, fileB.cards, marked('two', 'old')))).toBe('one');
    expect(findFirstLeft(cards, fileB.cards, allMarked)).toBeUndefined();
  });
});
