import {
  FactKind,
  FrontierReason,
  type Fact,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import {
  CardMode,
  RowKind,
  cardSize,
  cardText,
  circlePlace,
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

  it('says that no changed test imports the code, which is no warning', () => {
    expect(factsOf({ facts: [{ kind: FactKind.noChangedTest, symbol: pay }] })).toEqual([
      'No changed test imports it',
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

describe('a circular dependency on a card', () => {
  const circleOf = (...path: SymbolId[]): Fact => ({
    kind: FactKind.circularDependency,
    from: path.at(-2) ?? pay,
    to: path[0] ?? pay,
    path,
  });

  function circleLines({ rows }: CardText): string[] {
    return rows.flatMap((row) =>
      row.kind === RowKind.warning
        ? (row.circle ?? []).map((line) =>
            'words' in line ? line.words : `${line.isStart ? '' : '→ '}${line.name.shown}`,
          )
        : [],
    );
  }

  it.each([{ mode: CardMode.compact }, { mode: CardMode.detailed }])(
    'is written out below its chip, only where it closes: $mode',
    ({ mode }) => {
      const cards = cardsIn(mode, { facts: [circleOf(pay, helper, money, pay)] });

      expect(cards.map(circleLines)).toEqual([
        ['PayService.pay', '→ helper', '→ Money', '→ PayService.pay'],
        [],
        [],
        [],
      ]);
      expect(cards.map((card) => linesOf(card).includes('! Circular dependency'))).toEqual([
        true,
        false,
        false,
        false,
      ]);
    },
  );

  it('is on the card of unchanged code as well, below the word that says so', () => {
    const cards = cardsIn(CardMode.compact, { facts: [circleOf(helper, pay, helper)] });

    expect(cards.map(circleLines)[1]).toEqual(['helper', '→ PayService.pay', '→ helper']);
    expect(cards.map(linesOf)[1]).toEqual(['helper', 'unchanged', '! Circular dependency']);
  });

  it('names the first four and the last of a long one, and how many are left out', () => {
    const many = Array.from({ length: 8 }, (_, index) => symbolAt('src/a.ts', `a${String(index)}`));
    const linesWith = (count: number): string[] =>
      cardsIn(CardMode.compact, {
        facts: [circleOf(pay, ...many.slice(0, count), pay)],
      }).flatMap(circleLines);

    expect(linesWith(4)).toEqual([
      ...['PayService.pay', '→ a0', '→ a1', '→ a2', '→ a3', '→ PayService.pay'],
    ]);
    expect(linesWith(5)).toEqual([
      ...['PayService.pay', '→ a0', '→ a1', '→ a2', '→ 2 more', '→ PayService.pay'],
    ]);
    expect(linesWith(8).at(-2)).toBe('→ 5 more');
  });

  it('writes out two that close at one card, and says how many more there are', () => {
    const circles = [circleOf(pay, helper, pay), circleOf(pay, money, pay), circleOf(pay, pay)];
    const linesWith = (count: number): string[] =>
      cardsIn(CardMode.compact, { facts: circles.slice(0, count) }).flatMap(circleLines);
    const both = ['PayService.pay', '→ helper', '→ PayService.pay', 'PayService.pay', '→ Money'];

    expect(linesWith(2)).toEqual([...both, '→ PayService.pay']);
    expect(linesWith(3)).toEqual([...both, '→ PayService.pay', 'and 1 more']);
  });

  it('cuts a long name, and keeps the whole of it, with the words for a part', () => {
    const long = symbolAt('src/a.ts', `${'Everything'.repeat(5)}.<template>`);
    const [card] = cardsIn(CardMode.compact, { facts: [circleOf(pay, long, pay)] });
    const row = card?.rows.find(({ kind }) => kind === RowKind.warning);

    expect(row).toMatchObject({
      circle: [
        { isStart: true, name: { shown: 'PayService.pay', whole: 'PayService.pay' } },
        {
          isStart: false,
          name: {
            shown: 'template of Everything…',
            whole: `template of ${'Everything'.repeat(5)}`,
          },
        },
        { isStart: false },
      ],
    });
  });

  it('keeps the end of a long name with a dot, so that two methods of one class read apart', () => {
    const owner = 'SubscriptionRenewalReminderService';
    const [charge, refund] = ['chargeAgain', 'refundAll'].map((name) =>
      symbolAt('src/a.ts', `${owner}.${name}`),
    );

    if (charge === undefined || refund === undefined) {
      throw new Error('There is no name.');
    }

    const shown = cardsIn(CardMode.compact, { facts: [circleOf(pay, charge, refund, pay)] })
      .flatMap(circleLines)
      .slice(1, 3);

    expect(shown).toEqual(['→ …derService.chargeAgain', '→ …inderService.refundAll']);
  });

  it('makes the card as much higher as it needs, and has a place below the name', () => {
    const facts = [circleOf(pay, helper, pay)];
    const [compact] = cardsIn(CardMode.compact, { facts });
    const [detailed] = cardsIn(CardMode.detailed, { facts });
    const [without] = cardsIn(CardMode.compact);

    if (compact === undefined || detailed === undefined || without === undefined) {
      throw new Error('There is no card.');
    }

    expect(cardSize(without, CardMode.compact)).toEqual({ width: 216, height: 48 });
    expect(circlePlace(without, CardMode.compact)).toBeUndefined();
    expect(cardSize(compact, CardMode.compact)).toEqual({ width: 216, height: 102 });
    expect(circlePlace(compact, CardMode.compact)).toEqual({ top: 24, height: 72 });
    expect(cardSize(detailed, CardMode.detailed)).toEqual({ width: 280, height: 148 });
    expect(circlePlace(detailed, CardMode.detailed)).toEqual({ top: 66, height: 72 });
  });
});
