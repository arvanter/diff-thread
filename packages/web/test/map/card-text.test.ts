import { FactKind, FrontierReason, type Walkthrough } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import {
  CardMode,
  RowKind,
  cardSize,
  cardText,
  type CardRow,
  type CardText,
} from '../../src/map/card-text.js';
import { reviewOf } from '../../src/model/review.js';
import {
  hunkOf,
  missing,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
  unchanged,
} from '../helpers/review-package.js';

const pay = symbolAt('src/pay.ts', 'PayService.pay');
const helper = symbolAt('src/helper.ts', 'helper');
const money = symbolAt('src/money.ts', 'Money');

const STORIES = [
  story(modified(pay, hunkOf('src/pay.ts', 12, 3)), { ...sharedStep(money, 1), via: [helper] }),
  story(removed(money, hunkOf('src/money.ts', 0, 8))),
];

function cardsIn(mode: CardMode, parts: Partial<Walkthrough> = {}): CardText[] {
  const { trees } = reviewOf(
    packageOf({
      stories: STORIES,
      context: { symbols: [unchanged(helper, 4)], edges: [], frontier: [] },
      ...parts,
    }),
  );

  return trees.flatMap(({ nodes }) => nodes.map((node) => cardText(node, mode)));
}

function rowText(row: CardRow): string {
  switch (row.kind) {
    case RowKind.place:
      return row.place.shown;
    case RowKind.change:
      return `${row.words} +${String(row.lines.added)} -${String(row.lines.removed)}`;
    case RowKind.warning:
      return ['!', row.words, ...(row.gap === undefined ? [] : [row.gap.shown])].join(' ');
    default:
      return row.words;
  }
}

function linesOf({ part, name, rows }: CardText): string[] {
  return [...(part === undefined ? [] : [part]), ...name.lines, ...rows.map(rowText)];
}

const factsOf = (parts: Partial<Walkthrough>): string[] =>
  cardsIn(CardMode.detailed, parts).slice(0, 1).flatMap(linesOf).slice(3);

describe('the text of a card', () => {
  it('is the name when it is compact, with a word when it isn’t a changed piece of this story', () => {
    expect(cardsIn(CardMode.compact).map(linesOf)).toEqual([
      ['PayService.pay'],
      ['helper', 'unchanged'],
      ['Money', 'in story 2'],
      ['Money'],
    ]);
  });

  it('has the place, the kind of code and of change, and the lines when it is detailed', () => {
    expect(cardsIn(CardMode.detailed).map(linesOf)).toEqual([
      ['PayService.pay', 'src/pay.ts:10', 'function, changed +12 -3'],
      ['helper', 'src/helper.ts:4', 'unchanged'],
      ['Money', 'in story 2'],
      ['Money', 'src/money.ts:10', 'in the old code', 'function, removed +0 -8'],
    ]);
  });

  it('names each fact when it is detailed, a warning told apart from the rest', () => {
    const circle = { kind: FactKind.circularDependency, to: pay };

    expect(
      factsOf({
        facts: [
          { kind: FactKind.callersNotUpdated, symbol: pay },
          { ...circle, from: helper, path: [pay, helper, pay] },
          { kind: FactKind.gap, symbol: pay },
          { kind: FactKind.widelyUsed, symbol: pay, users: 7 },
        ],
        edgeUses: [missing(pay, 'this.a(...)'), missing(pay, 'this.b(...)')],
      }),
    ).toEqual([
      '! Callers not updated',
      '! Circular dependency',
      '! Gap: this.a(...)',
      '! Gap: this.b(...)',
      'Widely used: 7 pieces use it',
    ]);
  });

  it('counts the circles that close at one card, and the gaps after the third', () => {
    const circle = { kind: FactKind.circularDependency, to: pay };

    expect(
      factsOf({
        facts: [
          { ...circle, from: helper, path: [pay, helper, pay] },
          { ...circle, from: money, path: [pay, money, pay] },
          { kind: FactKind.gap, symbol: pay },
        ],
        edgeUses: ['a', 'b', 'c', 'd', 'e'].map((name) => missing(pay, name)),
      }),
    ).toEqual([
      '! 2 circular dependencies',
      '! Gap: a',
      '! Gap: b',
      '! Gap: c',
      '! and 2 more gaps',
    ]);
  });

  it('says of removed code that it was used', () => {
    const cards = cardsIn(CardMode.detailed, {
      facts: [{ kind: FactKind.widelyUsed, symbol: money, users: 3 }],
    });

    expect(cards.flatMap(linesOf).at(-1)).toBe('Widely used: 3 pieces used it');
  });

  it.each([
    { hiddenCallers: 7, words: '7 more callers were not loaded' },
    { hiddenCallers: 1, words: '1 more caller was not loaded' },
    { hiddenCallers: undefined, words: 'Loading stopped here' },
  ])('says where loading stopped: $words', ({ hiddenCallers, words }) => {
    const reasons = [FrontierReason.callerCap];
    const count = hiddenCallers === undefined ? {} : { hiddenCallers };
    const frontier = [{ symbol: pay, reasons, line: 1, ...count }];

    expect(factsOf({ context: { symbols: [], edges: [], frontier } })).toEqual([words]);
  });

  it('puts what a part belongs to on a line of its own', () => {
    const template = symbolAt('src/card.ts', 'OrderCard.<template>');

    expect(
      cardsIn(CardMode.compact, { stories: [story(modified(template))] }).map(linesOf),
    ).toEqual([['template of', 'OrderCard']]);
  });

  it('keeps the whole text beside one that is cut, with hidden characters made visible', () => {
    const name = `load\u202e${'Everything'.repeat(20)}`;
    const long = symbolAt(`src/${'folder/'.repeat(9)}pay.ts`, name);
    const key = 'key'.repeat(20);
    const [text] = cardsIn(CardMode.detailed, {
      stories: [story(modified(long, hunkOf(long.filePath, 1, 0)))],
      facts: [{ kind: FactKind.gap, symbol: long }],
      edgeUses: [missing(long, `this.handlers[${key}](...)`)],
    });

    expect(text?.name.lines).toHaveLength(4);
    expect(text?.name.lines[0]).toBe('load\\u{202e}Everything');
    expect(text?.name.whole).toBe(`load\\u{202e}${'Everything'.repeat(20)}`);
    expect(text?.rows).toEqual([
      {
        kind: RowKind.place,
        place: {
          shown: '…r/folder/folder/folder/pay.ts:10',
          whole: `src/${'folder/'.repeat(9)}pay.ts:10`,
        },
      },
      { kind: RowKind.change, words: 'function, changed', lines: { added: 1, removed: 0 } },
      {
        kind: RowKind.warning,
        words: 'Gap:',
        gap: { shown: 'this.handlers[keykeykeykey…', whole: `this.handlers[${key}](...)` },
      },
    ]);
  });
});

describe('the size of a card', () => {
  const sizeOf = (lines: number, rows: CardRow[], mode: CardMode): number[] => {
    const name = { lines: Array.from({ length: lines }, () => 'name'), whole: 'name' };
    const { width, height } = cardSize({ name, rows }, mode);

    return [width, height];
  };

  it('grows with the lines of the name and never gets below that of a short one', () => {
    expect([1, 2, 3, 4].map((lines) => sizeOf(lines, [], CardMode.compact))).toEqual([
      [216, 48],
      [216, 48],
      [216, 66],
      [216, 84],
    ]);
  });

  it('counts a line above the name', () => {
    const name = { lines: ['One', 'Two'], whole: 'OneTwo' };

    expect(cardSize({ part: 'template of', name, rows: [] }, CardMode.compact).height).toBe(66);
  });

  it('grows with each row below the name', () => {
    const place: CardRow = { kind: RowKind.place, place: { shown: 'a.ts', whole: 'a.ts' } };
    const change: CardRow = { kind: RowKind.change, words: 'x', lines: { added: 1, removed: 0 } };
    const warning: CardRow = { kind: RowKind.warning, words: 'x' };

    expect(
      [[place], [place, change], [place, change, warning], [place, change, warning, warning]].map(
        (rows) => sizeOf(1, rows, CardMode.detailed),
      ),
    ).toEqual([
      [280, 56],
      [280, 76],
      [280, 100],
      [280, 124],
    ]);
  });
});
