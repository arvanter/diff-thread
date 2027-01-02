import { cleanup, screen, within } from '@testing-library/react';
import {
  EdgeKind,
  FactKind,
  FrontierReason,
  MechanicalReason,
  Side,
  UnresolvedReason,
  type StoryStep,
  type Walkthrough,
} from '@diffthread/core/types';
import { afterEach, describe, expect, it } from 'vitest';
import {
  boxesOnMap,
  circleButtons,
  linesOnMap,
  movingMap,
  press,
  showStories,
  stopNamed,
  stopNames,
  stops,
  tool,
} from '../helpers/map-page.js';
import { itemsOf, textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import {
  REPO,
  added,
  call,
  fullStep,
  gap,
  hunkOf,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
  unchanged,
  useAt,
} from '../helpers/review-package.js';

const refund = symbolAt('src/orders.controller.ts', 'OrdersController.refund');
const orderClosed = symbolAt('src/order.ts', 'orderClosed');
const settle = symbolAt('src/refund.service.ts', 'RefundService.settle');
const book = symbolAt('src/ledger.ts', 'Ledger.book');
const money = symbolAt('src/money.ts', 'Money');

const EDGES = [
  call(refund, orderClosed),
  call(orderClosed, settle),
  call(settle, book),
  call(refund, money),
  call(refund, book),
  gap(book, 'this.sink.write(...)', UnresolvedReason.callbackProperty),
];

const PARTS: Partial<Walkthrough> = {
  stories: [
    story(
      modified(refund, hunkOf(refund.filePath, 12, 3)),
      { ...fullStep(added(settle, hunkOf(settle.filePath, 8, 0)), 1), via: [orderClosed] },
      fullStep(modified(book), 2),
      sharedStep(money, 1),
    ),
    story(removed(money, hunkOf(money.filePath, 0, 5))),
  ],
  edgeUses: EDGES.map((edge) => ({ edge, uses: [useAt(3)] })),
  facts: [
    { kind: FactKind.callersNotUpdated, symbol: settle },
    { kind: FactKind.circularDependency, from: book, to: refund, path: [refund, book, refund] },
    { kind: FactKind.circularDependency, from: money, to: money, path: [money, money] },
    { kind: FactKind.gap, symbol: book },
    { kind: FactKind.widelyUsed, symbol: money, users: 4 },
  ],
  context: {
    symbols: [unchanged(orderClosed, 31)],
    edges: [],
    frontier: [{ symbol: book, reasons: [FrontierReason.callerCap], line: 5, hiddenCallers: 7 }],
  },
};

const PACKAGE = packageOf(PARTS);

/** Each of its cards is as low as a compact one can be. */
const WITHOUT_CIRCLES = packageOf({
  ...PARTS,
  facts: PARTS.facts?.filter(({ kind }) => kind !== FactKind.circularDependency) ?? [],
});

/** One story of 21 pieces and one of a single piece. */
function largePackage(): ReturnType<typeof packageOf> {
  const more = Array.from({ length: 20 }, (_, index) => {
    const symbol = symbolAt('src/more.ts', `more${String(index)}`);

    return fullStep(modified(symbol, hunkOf(symbol.filePath, 2, 1)), 1);
  });

  return packageOf({
    ...PARTS,
    stories: [
      story(modified(refund, hunkOf(refund.filePath, 12, 3)), ...more),
      story(removed(money, hunkOf(money.filePath, 0, 5))),
    ],
  });
}

const dimmed = (): string[] =>
  [...movingMap().querySelectorAll('[data-has-fact="false"]')].map(
    (card) => card.getAttribute('aria-label') ?? textOf(card),
  );

afterEach(() => {
  cleanup();
});

describe('map: a change without stories', () => {
  it('says that there is no map, and why', () => {
    const page = showStories(
      packageOf({
        mechanicalChanges: [
          { repoId: REPO, filePath: 'pnpm-lock.yaml', reason: MechanicalReason.lockfile },
        ],
      }),
    );

    expect(textOf(screen.getByRole('heading', { level: 1 }))).toBe('Map of the change');
    expect(textOf(page)).toContain(
      'There are no stories in this change, so there is no map. No piece of code changed. What did change is set aside.',
    );
  });
});

describe('map: stories and cards', () => {
  it('has each story with its number and name, then its cards in reading order', () => {
    showStories(PACKAGE);

    expect(stopNames()).toEqual([
      'Story 1: OrdersController.refund',
      'OrdersController.refund, Circular dependency',
      'orderClosed, unchanged, read from OrdersController.refund',
      'RefundService.settle, Callers not updated, read from orderClosed',
      'Ledger.book, Gap, read from RefundService.settle',
      'Money, in story 2, read from OrdersController.refund',
      'Story 2: Money',
      'Money, Circular dependency',
    ]);
    expect(screen.getAllByRole('heading', { level: 2 }).map((title) => textOf(title))).toEqual([
      '1 OrdersController.refund',
      '2 Money',
    ]);
  });

  it('puts every box and card where the layout says', () => {
    showStories(WITHOUT_CIRCLES);

    expect(boxesOnMap(SHARED_PARTS.box)).toEqual([
      [0, 0, 1104, 194],
      [0, 218, 340, 130],
    ]);
    expect(boxesOnMap(SHARED_PARTS.card)).toEqual([
      [24, 58, 216, 48],
      [304, 58, 216, 48],
      [584, 58, 216, 48],
      [864, 58, 216, 48],
      [304, 122, 216, 48],
      [24, 58, 216, 48],
    ]);
  });

  it('draws the links of the reading order, and the others when they are asked for', () => {
    showStories(WITHOUT_CIRCLES);

    const readingOrder = [
      'M240 82H296',
      'M520 82H576',
      'M800 82H856',
      'M240 82H264Q272 82 272 90V138Q272 146 280 146H296',
    ];
    const heads = ['M304 82', 'M584 82', 'M864 82', 'M304 146'].map((tip) => `${tip}l-9 -5v10z`);
    const others = tool('Links', 'Other links (1)');

    expect(linesOnMap().sort()).toEqual([...readingOrder, ...heads].sort());
    expect(others.getAttribute('aria-pressed')).toBe('false');

    press(others);

    expect(linesOnMap().sort()).toEqual(
      [...readingOrder, ...heads, 'M240 92C312 140 784 140 856 92', 'M864 92l-9 -5v10z'].sort(),
    );
    expect(others.getAttribute('aria-pressed')).toBe('true');
    cleanup();
    showStories(PACKAGE);
    press(tool('Links', 'Other links (1)'));

    expect(stopNames()[1]).toBe(
      'OrdersController.refund, Circular dependency, also uses Ledger.book',
    );
  });

  it('has no button for other links when there are none', () => {
    showStories(packageOf({ stories: [story(modified(refund))] }));

    expect(tool('Cards', 'Compact')).toBeDefined();
    expect(screen.queryByRole('group', { name: 'Links' })).toBeNull();
  });

  it('shows the names on the cards, and a word on what isn’t a changed piece of the story', () => {
    showStories(WITHOUT_CIRCLES);

    expect([...movingMap().querySelectorAll(SHARED_PARTS.card)].map(textOf)).toEqual([
      'OrdersController.refund',
      'orderClosedunchanged',
      'RefundService.settle',
      'Ledger.book',
      'Moneyin story 2',
      'Money',
    ]);
  });

  it.each([
    { reason: MechanicalReason.generated, words: 'in a changed generated file' },
    { reason: MechanicalReason.config, words: 'in a changed settings file' },
  ])('does not call code on the way unchanged when its file changed: $reason', (row) => {
    const { repoId, filePath } = orderClosed;

    showStories(
      packageOf({ ...PARTS, mechanicalChanges: [{ repoId, filePath, reason: row.reason }] }),
    );

    expect(stopNames()[2]).toBe(`orderClosed, ${row.words}, read from OrdersController.refund`);
    expect(textOf(stopNamed(/^orderClosed/))).toBe(`orderClosed${row.words}`);

    press(tool('Cards', 'Detailed'));

    expect(textOf(stopNamed(/^orderClosed/))).toBe(`orderClosedsrc/order.ts:31${row.words}`);
  });

  it('marks only the cards with a warning, by a ring', () => {
    showStories(PACKAGE);

    const ringed = [...movingMap().querySelectorAll(SHARED_PARTS.card)].map(
      (card) => card.querySelector(SHARED_PARTS.ring) !== null,
    );

    expect(ringed).toEqual([true, false, true, true, false, true]);
    expect(movingMap().querySelectorAll(`${SHARED_PARTS.card} ${SHARED_PARTS.dot}`)).toHaveLength(
      4,
    );
  });

  it('marks unchanged code on the way too, when a circle closes there', () => {
    const facts = [
      {
        kind: FactKind.circularDependency,
        from: settle,
        to: orderClosed,
        path: [orderClosed, settle, orderClosed],
      },
    ];

    showStories(packageOf({ ...PARTS, facts }));

    const card = stopNamed(/^orderClosed/);

    expect(card.getAttribute('aria-label')).toBe(
      'orderClosed, unchanged, Circular dependency, read from OrdersController.refund',
    );
    expect(card.querySelector(SHARED_PARTS.ring)).not.toBeNull();
  });
});

describe('map: a use that only the old code had', () => {
  const changed: Partial<Walkthrough> = {
    stories: [
      story(
        modified(refund),
        fullStep(removed(money), 1),
        fullStep(modified(settle), 1),
        fullStep(modified(book), 2),
      ),
    ],
    edgeUses: [
      { edge: call(refund, money), uses: [useAt(3, { side: Side.base })] },
      { edge: call(refund, settle), uses: [useAt(3)] },
      { edge: call(settle, book), uses: [useAt(3)] },
      { edge: call(settle, refund), uses: [useAt(3)] },
      { edge: call(book, money), uses: [useAt(3, { side: Side.base })] },
      { edge: call(book, refund), uses: [useAt(3, { side: Side.base })] },
    ],
  };

  const oldLines = (): (string | null)[] =>
    [...movingMap().querySelectorAll('[data-old-use="true"] .line')].map((line) =>
      line.getAttribute('d'),
    );

  it('has a line of its own look, in the reading order and among the other links', () => {
    showStories(packageOf(changed));

    expect(oldLines()).toEqual(['M240 82H296']);

    press(tool('Links', 'Other links (3)'));

    expect(oldLines()).toHaveLength(2);
    expect(oldLines()[0]?.match(/M/gu)).toHaveLength(2);
    expect(linesOnMap()).toHaveLength(12);
  });

  it('is told to a screen reader as something of the old code', () => {
    showStories(packageOf(changed));
    press(tool('Links', 'Other links (3)'));

    expect(stopNames().slice(1)).toEqual([
      'OrdersController.refund',
      'Money, read from OrdersController.refund, which used it in the old code',
      'RefundService.settle, read from OrdersController.refund, also uses OrdersController.refund',
      'Ledger.book, read from RefundService.settle, also used Money and OrdersController.refund in the old code',
    ]);
  });

  it('is explained in the legend, which also says that such links are on the map', () => {
    showStories(packageOf(changed));

    const legend = screen.getByRole('region', { name: 'What the marks mean' });

    expect(itemsOf(legend)).toContain('A use that only the old code had');
    expect(legend.querySelectorAll('[data-old-use="true"]')).toHaveLength(1);
    expect(textOf(legend)).toContain('Links to and from removed code are there all the same.');
  });

  it('is in the legend too when only another link is one', () => {
    showStories(
      packageOf({
        stories: [story(modified(refund), fullStep(modified(settle), 1))],
        edgeUses: [
          { edge: call(refund, settle), uses: [useAt(3)] },
          { edge: call(settle, refund), uses: [useAt(3, { side: Side.base })] },
        ],
      }),
    );

    expect(oldLines()).toEqual([]);
    expect(itemsOf(screen.getByRole('region', { name: 'What the marks mean' }))).toContain(
      'A use that only the old code had',
    );
  });
});

describe('map: compact and detailed cards', () => {
  it('switches all cards, and back', () => {
    showStories(PACKAGE);

    const compact = movingMap().innerHTML;

    expect(tool('Cards', 'Compact').getAttribute('aria-pressed')).toBe('true');
    expect(tool('Cards', 'Detailed').getAttribute('aria-pressed')).toBe('false');

    press(tool('Cards', 'Detailed'));

    expect(tool('Cards', 'Compact').getAttribute('aria-pressed')).toBe('false');
    expect(tool('Cards', 'Detailed').getAttribute('aria-pressed')).toBe('true');
    expect(boxesOnMap(SHARED_PARTS.card).map(([, , width]) => width)).toEqual([
      280, 280, 280, 280, 280, 280,
    ]);

    press(tool('Cards', 'Compact'));

    expect(movingMap().innerHTML).toBe(compact);
  });

  it('says on a detailed card where the code is, what changed, its facts and where loading stopped', () => {
    showStories(PACKAGE);
    press(tool('Cards', 'Detailed'));

    expect(stopNames().slice(1, 6)).toEqual([
      'OrdersController.refund, src/orders.controller.ts:10, function, changed, 12 lines added, 3 removed, Circular dependency',
      'orderClosed, src/order.ts:31, unchanged, read from OrdersController.refund',
      'RefundService.settle, src/refund.service.ts:10, function, added, 8 lines added, Callers not updated, read from orderClosed',
      'Ledger.book, src/ledger.ts, function, changed, no changed line, Gap: this.sink.write(...), 7 more callers were not loaded, read from RefundService.settle',
      'Money, in story 2, read from OrdersController.refund',
    ]);
    expect([...movingMap().querySelectorAll(SHARED_PARTS.card)].map(textOf)).toEqual([
      'OrdersController.refundsrc/orders.controller.ts:10function, changed+12 −3Circular dependency',
      'orderClosedsrc/order.ts:31unchanged',
      'RefundService.settlesrc/refund.service.ts:10function, added+8 −0Callers not updated',
      'Ledger.booksrc/ledger.tsfunction, changed+0 −0Gap:this.sink.write(...)7 more callers were not loaded',
      'Moneyin story 2',
      'Moneysrc/money.ts:10in the old codefunction, removed+0 −5Circular dependencyWidely used: 4 pieces used it',
    ]);
  });

  it('gives a screen reader the whole of a text that is cut, and a tooltip', () => {
    const long = symbolAt('src/long.ts', 'doEverything'.repeat(12));

    showStories(packageOf({ stories: [story(modified(long))] }));

    const card = stopNamed(long.qualifiedName);

    expect(textOf(card)).toMatch(/^doEverything.*…$/);
    expect(textOf(card).length).toBeLessThan(long.qualifiedName.length);
    expect(within(card).getByTitle(long.qualifiedName)).toBeDefined();
  });
});

describe('map: a circular dependency', () => {
  const buttonNames = (): string[] =>
    circleButtons().map((button) => button.getAttribute('aria-label') ?? '');

  it.each([{ mode: 'Compact' }, { mode: 'Detailed' }])(
    'has a chip on the card where it closes, and is written out below it: $mode',
    ({ mode }) => {
      showStories(PACKAGE);
      press(tool('Cards', mode));

      const chips = [...movingMap().querySelectorAll(SHARED_PARTS.chip)].map(textOf);

      expect(chips.filter((text) => text === 'Circular dependency')).toHaveLength(2);
      expect(buttonNames()).toEqual([
        'Circular dependency: OrdersController.refund references Ledger.book, which references OrdersController.refund again',
        'Circular dependency: Money references Money again',
      ]);
      expect(circleButtons().map(textOf)).toEqual([
        'OrdersController.refund→ Ledger.book→ OrdersController.refund',
        'Money→ Money',
      ]);
      expect(
        circleButtons().map((button) => button.previousElementSibling?.getAttribute('aria-label')),
      ).toEqual(stopNames().filter((name) => name.includes('Circular dependency')));
    },
  );

  it('has one chip for all that close at a card, with their number', () => {
    const facts = [settle, book].map((other) => ({
      kind: FactKind.circularDependency,
      from: other,
      to: refund,
      path: [refund, other, refund],
    }));

    showStories(packageOf({ ...PARTS, facts }));

    expect(textOf(stopNamed(/^OrdersController/))).toBe(
      'OrdersController.refund2 circular dependencies',
    );
    expect(buttonNames()).toEqual([
      '2 circular dependencies: OrdersController.refund references RefundService.settle, which references OrdersController.refund again; ' +
        'OrdersController.refund references Ledger.book, which references OrdersController.refund again',
    ]);
  });

  it('has its button over the chip and the names, inside the card', () => {
    showStories(PACKAGE);

    expect(boxesOnMap(SHARED_PARTS.card).slice(0, 1)).toEqual([[24, 58, 216, 120]]);
    expect(boxesOnMap(SHARED_PARTS.circleButton).slice(0, 1)).toEqual([[36, 102, 192, 72]]);
  });

  it('has the whole of a long one and of a long name in the name of its button', () => {
    const many = Array.from({ length: 9 }, (_, index) =>
      symbolAt('src/many.ts', `${'long'.repeat(9)}${String(index)}`),
    );
    const facts = [
      {
        kind: FactKind.circularDependency,
        from: many[8] ?? refund,
        to: refund,
        path: [refund, ...many, refund],
      },
    ];

    showStories(packageOf({ ...PARTS, facts }));

    expect(textOf(circleButtons()[0] ?? document.body)).toContain('→ 6 more→ OrdersController');
    expect(buttonNames()[0]).toBe(
      `Circular dependency: OrdersController.refund references ${many
        .map(({ qualifiedName }) => `${qualifiedName}, which references `)
        .join('')}OrdersController.refund again`,
    );
  });
});

describe('map: names and texts', () => {
  const longName = symbolAt('src/long.ts', 'doEverything'.repeat(12));

  it('calls a template after its component, on its card and on its story', () => {
    showStories(
      packageOf({ stories: [story(modified(symbolAt('src/card.html', 'Card.<template>')))] }),
    );

    expect(stopNames()).toEqual(['Story 1: template of Card', 'template of Card']);
    expect(stops().map(textOf)).toEqual(['1 template of Card', 'template ofCard']);

    press(tool('Stories', 'Close all'));

    expect(stops().map(textOf)).toEqual(['1 template ofCard']);
  });

  it('has a tooltip for a path and a gap that are cut, which a screen reader gets whole', () => {
    const filePath = `src/${'folder/'.repeat(8)}refund.service.ts`;
    const settleAll = symbolAt(filePath, 'settleAll');
    const hint = `this.${'sink.'.repeat(12)}write(...)`;
    const edge = gap(settleAll, hint, UnresolvedReason.callbackProperty);

    showStories(
      packageOf({
        stories: [
          story(modified(settleAll, hunkOf(filePath, 2, 1)), fullStep(modified(refund), 1)),
        ],
        edgeUses: [{ edge, uses: [useAt(3)] }],
        facts: [{ kind: FactKind.gap, symbol: settleAll }],
      }),
    );
    press(tool('Cards', 'Detailed'));

    const card = stopNamed(/^settleAll/);

    expect(card.getAttribute('aria-label')).toContain(`${filePath}:10`);
    expect(card.getAttribute('aria-label')).toContain(`Gap: ${hint}`);
    expect(textOf(within(card).getByTitle(`${filePath}:10`))).toMatch(
      /^….*refund\.service\.ts:10$/,
    );
    expect(textOf(within(card).getByTitle(hint))).toMatch(/^this\.sink.*…$/);
    expect(stopNamed(/^OrdersController/).querySelectorAll('[title]')).toHaveLength(0);
  });

  it('has a tooltip for the name of an open story that is cut', () => {
    showStories(packageOf({ stories: [story(modified(longName))] }));

    const title = stopNamed(/^Story 1/);

    expect(textOf(title)).toMatch(/^1 doEverything.*…$/);
    expect(within(title).getByTitle(longName.qualifiedName)).toBeDefined();
  });

  it('gives every line on a card the height that the layout counted for it', () => {
    showStories(
      packageOf({
        ...PARTS,
        stories: [...(PARTS.stories ?? []), story(modified(longName))],
      }),
    );
    press(tool('Cards', 'Detailed'));

    const heightOf = (element: Element): number =>
      Number.parseFloat((element as HTMLElement).style.height);
    const cards = [...movingMap().querySelectorAll(SHARED_PARTS.card)];
    const contents = cards.map((card) =>
      [...card.querySelectorAll('.name-line, .card-row')].map(heightOf),
    );

    expect(cards).toHaveLength(7);
    expect(contents.map((heights) => heights.reduce((sum, height) => sum + height, 16))).toEqual(
      cards.map(heightOf),
    );
  });

  it('has dots that grow with the changed lines, up to what a card has room for', () => {
    const withLines = (name: string, count: number): StoryStep =>
      fullStep(modified(symbolAt('src/a.ts', name), hunkOf('src/a.ts', count, 0)), 1);

    showStories(
      packageOf({ stories: [story(modified(refund), withLines('a', 4), withLines('b', 9000))] }),
    );

    expect(
      [
        ...movingMap().querySelectorAll<HTMLElement>(`${SHARED_PARTS.card} ${SHARED_PARTS.dot}`),
      ].map(({ style }) => style.width),
    ).toEqual(['12px', '16px', '28px']);
  });

  it('is read out once: each card by its name, and only the filter speaks by itself', () => {
    const page = showStories(PACKAGE);

    expect(
      within(movingMap())
        .getAllByRole('button')
        .filter((button) => button.matches(SHARED_PARTS.card))
        .map((card) => card.getAttribute('aria-label')),
    ).toEqual(stopNames().filter((name) => !name.startsWith('Story')));
    expect(
      [
        ...movingMap().querySelectorAll(`${SHARED_PARTS.card} > *, ${SHARED_PARTS.box} > svg`),
      ].filter((part) => part.getAttribute('aria-hidden') !== 'true'),
    ).toEqual([]);
    expect(stopNamed('Story 2: Money').getAttribute('aria-describedby')).toBeNull();
    expect(page.querySelectorAll('[aria-live], [role="status"]')).toHaveLength(1);
  });

  it('names the other links only on the cards that have them', () => {
    showStories(PACKAGE);
    press(tool('Links', 'Other links (1)'));

    expect(stopNames().filter((name) => name.includes('also uses'))).toHaveLength(1);
  });
});

describe('map: showing one kind of fact', () => {
  it('has a button for each kind that something has, with the number of cards', () => {
    showStories(PACKAGE);

    expect(
      within(screen.getByRole('group', { name: 'Show only' }))
        .getAllByRole('button')
        .map((button) => [textOf(button), button.getAttribute('aria-pressed')]),
    ).toEqual([
      ['Callers not updated (1)', 'false'],
      ['Circular dependency (2)', 'false'],
      ['Gap (1)', 'false'],
      ['Widely used (1)', 'false'],
    ]);
  });

  it('picks out the code that no changed test imports, without marking it as a warning', () => {
    const facts = [{ kind: FactKind.noChangedTest, symbol: settle }];

    showStories({ ...PACKAGE, walkthrough: { ...PACKAGE.walkthrough, facts } });

    const card = stopNamed(/^RefundService\.settle/);

    expect(card.querySelector(SHARED_PARTS.dot)).not.toBeNull();
    expect(card.querySelector(SHARED_PARTS.ring)).toBeNull();

    press(tool('Show only', 'No changed test (1)'));

    expect(textOf(screen.getByRole('status'))).toBe('No changed test: on 1 card.');
    expect(dimmed()).not.toContain(card.getAttribute('aria-label'));
    expect(dimmed()).toHaveLength(5);
    expect(card.getAttribute('aria-label')).toBe(
      'RefundService.settle, No changed test imports it, read from orderClosed',
    );
  });

  it('dims the chip of a circle with the card that it lies on', () => {
    showStories(PACKAGE);

    const looks = (): (string | undefined)[] =>
      circleButtons().map(({ dataset }) => dataset.isDimmed);

    press(tool('Show only', 'Gap (1)'));

    expect(looks()).toEqual(['true', 'true']);

    press(tool('Show only', 'Circular dependency (2)'));

    expect(looks()).toEqual(['false', 'false']);
  });

  it('says that the mark for untested code is not given, so that it doesn’t look as if all is tested', () => {
    const lost = { repoId: settle.repoId, filePath: 'src/a.test.ts', specifier: '@app/a' };

    showStories({
      ...PACKAGE,
      walkthrough: { ...PACKAGE.walkthrough, unresolvedTestImports: [lost] },
    });

    const button = tool('Show only', 'No changed test (not given)');

    press(button);

    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.title).toBe('The overview says why');
    expect(textOf(screen.getByRole('status'))).toBe('');
    expect(dimmed()).toEqual([]);
  });

  it('has none of these buttons when there are no facts', () => {
    showStories(packageOf({ stories: [story(modified(refund))] }));

    expect(tool('Cards', 'Compact')).toBeDefined();
    expect(screen.queryByRole('group', { name: 'Show only' })).toBeNull();
  });

  it('dims the other cards, says how many have it, and shows everything when it is picked again', () => {
    showStories(PACKAGE);

    const widelyUsed = tool('Show only', /^Widely used/);

    expect(dimmed()).toEqual([]);

    press(widelyUsed);

    expect(widelyUsed.getAttribute('aria-pressed')).toBe('true');
    expect(dimmed()).toEqual([
      'OrdersController.refund, Circular dependency',
      'orderClosed, unchanged, read from OrdersController.refund',
      'RefundService.settle, Callers not updated, read from orderClosed',
      'Ledger.book, Gap, read from RefundService.settle',
      'Money, in story 2, read from OrdersController.refund',
    ]);
    expect(stopNamed(/^Money, C/).getAttribute('aria-label')).toBe(
      'Money, Circular dependency, Widely used: 4 pieces used it',
    );
    expect(textOf(screen.getByRole('status'))).toBe('Widely used: on 1 card.');

    press(widelyUsed);

    expect(dimmed()).toEqual([]);
    expect(textOf(screen.getByRole('status'))).toBe('');
  });

  it('is also said with the heading, which has the focus after a click in the overview', () => {
    showStories(PACKAGE);

    const describedBy = screen.getByRole('heading', { level: 1 }).getAttribute('aria-describedby');

    expect(document.getElementById(describedBy ?? '')).toBe(screen.getByRole('status'));
    cleanup();
    showStories(packageOf({}));
    expect(screen.getByRole('heading', { level: 1 }).hasAttribute('aria-describedby')).toBe(false);
  });

  it('says on a closed story how many of its cards have the fact', () => {
    showStories(PACKAGE);
    press(tool('Stories', 'Close all'));
    press(tool('Show only', /^Callers not updated/));

    expect([...movingMap().querySelectorAll('.story-size')].map(textOf)).toEqual([
      'Callers not updated: on 1 card',
      'Callers not updated: on no card',
    ]);
    expect(dimmed()).toHaveLength(1);
    expect(dimmed()[0]).toContain('Money');
  });

  it('says how many of the facts are in code that is not on the map', () => {
    const elsewhere = symbolAt('src/elsewhere.ts', 'elsewhere');

    showStories(
      packageOf({
        ...PARTS,
        facts: [
          { kind: FactKind.gap, symbol: book },
          { kind: FactKind.gap, symbol: elsewhere },
        ],
      }),
    );
    press(tool('Show only', 'Gap (1)'));

    expect(textOf(screen.getByRole('status'))).toBe(
      'Gap: on 1 card. 1 more is in code that isn’t on the map. The overview has them all.',
    );
  });
});

describe('map: closed stories', () => {
  it('start closed above 20 changed pieces, each with its pieces, lines and warnings', () => {
    showStories(largePackage());

    expect(stopNames()).toEqual(['Story 1: OrdersController.refund', 'Story 2: Money']);
    expect(
      screen.getByRole('button', {
        name: 'Story 1: OrdersController.refund',
        expanded: false,
        description: '21 pieces, 52 lines added, 23 removed Circular dependency: 1 piece',
      }),
    ).toBeDefined();
    expect(
      screen.getByRole('button', {
        name: 'Story 2: Money',
        expanded: false,
        description: '1 piece, 5 lines removed Circular dependency: 1 piece',
      }),
    ).toBeDefined();
    expect(boxesOnMap(SHARED_PARTS.box)).toEqual([
      [0, 0, 340, 90],
      [364, 0, 340, 90],
    ]);
  });

  it('open and close one by one, by the same button', () => {
    showStories(largePackage());

    const title = stopNamed('Story 2: Money');

    title.focus();
    press(title);

    expect(stopNames()).toEqual([
      'Story 1: OrdersController.refund',
      'Story 2: Money',
      'Money, Circular dependency',
    ]);
    expect(stopNamed('Story 2: Money')).toBe(title);
    expect(document.activeElement).toBe(title);
    expect(title.getAttribute('aria-expanded')).toBe('true');

    press(title);

    expect(stopNames()).toEqual(['Story 1: OrdersController.refund', 'Story 2: Money']);
  });

  it('open and close all together', () => {
    showStories(largePackage());
    press(tool('Stories', 'Open all'));

    expect(movingMap().querySelectorAll(SHARED_PARTS.card)).toHaveLength(22);

    press(tool('Stories', 'Close all'));

    expect(movingMap().querySelectorAll(SHARED_PARTS.card)).toHaveLength(0);
  });

  it('open when the reviewer picks a tag for one of its cards', () => {
    showStories(PACKAGE);
    press(stopNamed('Story 2: Money'));

    expect(stopNames()).not.toContain('Money, Circular dependency');

    press(stopNamed(/^Money, in story 2/));

    expect(stopNames()).toContain('Money, Circular dependency');
  });
});

describe('map: the legend', () => {
  const card = symbolAt('src/card.ts', 'Card');
  const OTHER_WAY =
    'From a template or styles file that components share, an arrow means the opposite: the second piece uses the first.';

  it.each(['<template>', '<styles>'])(
    'says that the arrow from a file that components share means the opposite: %s',
    (part) => {
      const shared = symbolAt('src/shared.css', part);

      showStories(
        packageOf({
          stories: [story(modified(shared), fullStep(modified(card), 1))],
          edgeUses: [{ edge: { ...call(shared, card), kind: EdgeKind.reference }, uses: [] }],
        }),
      );

      expect(textOf(screen.getByRole('region', { name: 'What the marks mean' }))).toContain(
        OTHER_WAY,
      );
    },
  );

  it('explains the frame of a card that has what was picked, and that a tag never gets it', () => {
    showStories(PACKAGE);

    expect(textOf(screen.getByRole('region', { name: 'What the marks mean' }))).toContain(
      'Under “Show only”, a card that has what you picked gets a thick frame. A tag never does: look at the card it leads to.',
    );
  });

  it('says where unchanged code has a card, and that code without one says nothing', () => {
    showStories(PACKAGE);

    const legend = textOf(screen.getByRole('region', { name: 'What the marks mean' }));

    expect(legend).toContain(
      'Unchanged code has a card only on the way from one changed piece to the next.',
    );
    expect(legend).toContain('Loading may also have stopped at code that has no card.');
  });

  it.each(['<module>', 'Card.<template>'])('doesn’t say so for the links of %s', (name) => {
    showStories(
      packageOf({
        stories: [story(modified(symbolAt('src/card.ts', name)), fullStep(modified(card), 1))],
      }),
    );

    expect(textOf(screen.getByRole('region', { name: 'What the marks mean' }))).not.toContain(
      'the opposite',
    );
  });

  it('explains every mark and line, and says what is not on the map', () => {
    showStories(PACKAGE);

    const legend = screen.getByRole('region', { name: 'What the marks mean' });

    expect(itemsOf(legend)).toEqual([
      'Changed code',
      'Changed code with a warning',
      'Bigger means more changed lines',
      'Unchanged code on the way',
      'Code that another story shows: pick it to go there',
      'Read next: the first piece uses the second',
      'Other uses, drawn with the button “Other links”',
      '+3 −1 Lines added and removed',
      'Doesn’t have what you picked under “Show only”',
    ]);
    expect(textOf(legend)).toContain(
      'Not on the map: links through unchanged code to a piece that was already read, links the change removed, and uses in unchanged code around the change.',
    );
    expect(textOf(legend)).toContain(
      'Code past the limits of the analysis may be missing: a detailed card says where loading stopped.',
    );
  });
});
