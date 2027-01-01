import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import {
  FactKind,
  MechanicalReason,
  Side,
  type StoryStep,
  type SymbolId,
} from '@diffthread/core/types';
import { afterEach, describe, expect, it } from 'vitest';
import {
  circleButtons,
  inPanel,
  isOpen,
  linesOnMap,
  movingMap,
  nextInPanel,
  panel,
  pathButton,
  pathLines,
  press,
  pressableLines,
  pressLine,
  showStories,
  status,
  stopNamed,
  stops,
  tool,
} from '../helpers/map-page.js';
import { markedFile } from '../helpers/marked-file.js';
import { itemsOf, textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import {
  call,
  fullStep,
  modified,
  packageOf,
  story,
  symbolAt,
  unchanged,
  useAt,
} from '../helpers/review-package.js';
import { log, now, pay, refund, smallChange } from '../helpers/small-change.js';

const HINT = 'Pick a card, or “Path” in a story, to see what it leads to and what leads to it.';
const EVERYTHING = ['pay', 'log', 'now', 'tick', 'refund', 'pay in story 1', 'fee'];

const title = (): string => textOf(within(panel()).getByRole('heading', { level: 2 }));

const cards = (): HTMLElement[] => stops().filter((stop) => stop.matches(SHARED_PARTS.card));

/** The name of a card, and the story it stands for where it is a tag. */
const shortName = (card: HTMLElement): string =>
  (card.getAttribute('aria-label') ?? '')
    .split(', ')
    .filter((part, index) => index === 0 || part.startsWith('in story'))
    .join(' ');

const marked = (isOnPath: boolean): string[] =>
  cards()
    .filter((card) => card.dataset.isOnPath === String(isOnPath))
    .map(shortName);

const lit = (): string[] => marked(true);
const dimmed = (): string[] => marked(false);
const clearButton = (): HTMLElement | null =>
  screen.queryByRole('button', { name: 'Clear the path' });

const pickCard = (name: string | RegExp): void => {
  press(stopNamed(name));
};

const escapeOn = (element: Element): void => {
  fireEvent.keyDown(element, { key: 'Escape' });
};

afterEach(() => {
  cleanup();
});

describe('path: nothing picked', () => {
  it('lights and dims nothing, and says what can be picked', () => {
    const page = showStories(smallChange());

    expect(cards().map(shortName)).toEqual(EVERYTHING);
    expect([lit(), dimmed()]).toEqual([[], []]);
    expect(status()).toBe('');
    expect(textOf(page)).toContain(HINT);
    expect(clearButton()).toBeNull();
    expect(pathLines()).toBe(0);
  });
});

describe('path: a card', () => {
  it('lights all that leads to it and all it leads to, and dims the rest', () => {
    const page = showStories(smallChange());

    pickCard(/^log,/);

    expect(lit()).toEqual(['pay', 'log', 'now', 'tick', 'refund', 'pay in story 1']);
    expect(dimmed()).toEqual(['fee']);
    expect(title()).toBe('log');
    expect(textOf(page)).not.toContain(HINT);
    expect(pathLines()).toBeGreaterThan(0);
  });

  it('says whose path it is, what is on it and where it may go on', () => {
    showStories(smallChange());
    pickCard(/^log,/);

    expect(status()).toBe(
      'Path of log: 4 changed and 1 unchanged piece of code, in 2 stories. It may be longer: at 2 pieces not all links were loaded.',
    );
  });

  it('is told to a screen reader on each card that is on it, and on no other', () => {
    showStories(smallChange());
    pickCard(/^fee/);

    const described = cards().filter(
      (card) =>
        document.getElementById(card.getAttribute('aria-describedby') ?? '')?.textContent ===
        'On the path',
    );

    expect(described.map(shortName)).toEqual(['refund', 'fee']);
    expect(lit()).toEqual(['refund', 'fee']);
  });

  it('draws its own lines over the others, also those between two stories', () => {
    showStories(smallChange());

    const before = linesOnMap().length;

    pickCard(/^log,/);

    const kinds = [...movingMap().querySelectorAll<SVGElement>('.path-lines')].map(
      ({ dataset }) => dataset.kind,
    );

    expect(kinds).toEqual(['link', 'same-code']);
    expect(linesOnMap().length).toBeGreaterThan(before);
    expect(movingMap().querySelector('.path-on-top')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('path: a story', () => {
  it('lights its cards and what they lead to, and opens no code', () => {
    showStories(smallChange());
    press(pathButton(2));

    expect(lit()).toEqual(EVERYTHING);
    expect(pathButton(2).getAttribute('aria-pressed')).toBe('true');
    expect(pathButton(1).getAttribute('aria-pressed')).toBe('false');
    expect(status()).toMatch(/^Path of story 2: 5 changed and 1 unchanged piece of code/);
    expect(isOpen()).toBe(false);

    press(pathButton(1));

    expect(lit()).toEqual(['pay', 'log', 'now', 'tick']);
    expect(dimmed()).toEqual(['refund', 'pay in story 1', 'fee']);
  });

  it('has the uses that only the old code had apart', () => {
    showStories(smallChange());
    press(pathButton(2));

    const drawn = (isOldUse: boolean): (number | undefined)[] =>
      [
        ...movingMap().querySelectorAll(
          `.path-on-top [data-kind="link"][data-old-use="${String(isOldUse)}"] .line`,
        ),
      ].map((line) => line.getAttribute('d')?.split('M').length);

    expect(drawn(true)).toEqual([2]);
    expect(drawn(false).length).toBe(1);
    expect(pathLines()).toBe(3);
  });

  it('is let go when its button is pressed again', () => {
    showStories(smallChange());
    press(pathButton(1));
    press(pathButton(1));

    expect([lit(), dimmed(), status()]).toEqual([[], [], '']);
    expect(pathButton(1).getAttribute('aria-pressed')).toBe('false');
  });

  it('is still picked after a double click on its button', () => {
    showStories(smallChange());
    press(pathButton(1));
    fireEvent.click(pathButton(1), { detail: 2 });

    expect(pathButton(1).getAttribute('aria-pressed')).toBe('true');
    expect(lit()).toEqual(['pay', 'log', 'now', 'tick']);
  });

  it('is opened when it was closed', () => {
    showStories(smallChange());
    press(tool('Stories', 'Close all'));
    press(pathButton(1));

    expect(lit()).toEqual(['pay', 'log', 'now', 'tick']);
    expect(stopNamed('Story 2: refund').getAttribute('aria-expanded')).toBe('false');
  });

  it('leaves the code that is open as it is', () => {
    showStories(smallChange());
    pickCard(/^fee/);
    press(pathButton(1));

    expect(title()).toBe('fee');
    expect(lit()).toEqual(['pay', 'log', 'now', 'tick']);
  });
});

describe('path: the button of an open story', () => {
  it('has room beside a title that is too long for its box', () => {
    const name = 'RefundNotificationController.loadEverythingThatStepOneNeeds';

    showStories(packageOf({ stories: [story(modified(symbolAt('src/refund.ts', name)))] }));
    press(tool('Stories', 'Open all'));

    const title = stopNamed(`Story 1: ${name}`);

    expect(textOf(title)).toBe('1 RefundNotificationCo…');
    expect(pathButton(1).style.left).toBe('284px');
  });
});

describe('path: closed stories', () => {
  const boxes = (): (string | undefined)[] =>
    [...movingMap().querySelectorAll<HTMLElement>(SHARED_PARTS.box)].map(
      ({ dataset }) => dataset.isOnPath,
    );
  const sizes = (): string[] => [...movingMap().querySelectorAll('.story-size')].map(textOf);

  it('are marked when they are on it, with how many of their pieces are', () => {
    showStories(smallChange());
    press(stopNamed('Story 2: refund'));
    pickCard(/^log,/);

    expect(sizes()).toEqual(['1 of 2 pieces on the path']);
    expect(boxes()).toEqual([undefined, 'true']);
    expect(
      screen.getByRole('button', {
        name: 'Story 2: refund',
        description: '1 of 2 pieces on the path',
      }),
    ).toBeDefined();
  });

  it.each([
    { what: 'unchanged', setAside: [], words: 'Unchanged code on the path' },
    { what: 'set aside', setAside: [MechanicalReason.generated], words: 'Other code on the path' },
  ])('say so when only their code in between is on it: $what', ({ setAside, words }) => {
    const { repoId, filePath } = log;

    showStories(
      packageOf({
        stories: [
          story(modified(now)),
          story(modified(pay), { ...fullStep(modified(refund), 1), via: [log] }),
        ],
        mechanicalChanges: setAside.map((reason) => ({ repoId, filePath, reason })),
        context: { symbols: [unchanged(log, 3)], edges: [], frontier: [] },
        edgeUses: [{ edge: call(now, log), uses: [useAt(3)] }],
      }),
    );
    press(stopNamed('Story 2: pay'));
    pickCard(/^now(,|$)/);
    press(inPanel(/now references log$/));

    expect(sizes()).toEqual([words]);
  });

  it('are dimmed when nothing in them is on it', () => {
    showStories(smallChange());
    press(stopNamed('Story 2: refund'));
    press(pathButton(1));

    expect(boxes()).toEqual([undefined, 'false']);
    expect(sizes()).toEqual(['2 pieces, +1 −21 line added, 2 removed']);
  });

  it('say their size when they are not on it, also with a kind of fact picked', () => {
    showStories(smallChange());
    press(stopNamed('Story 2: refund'));
    press(tool('Show only', /^Gap/));

    expect(sizes()).toEqual(['Gap: on no card']);

    press(pathButton(1));

    expect(sizes()).toEqual(['2 pieces, +1 −21 line added, 2 removed']);
  });

  it('stay closed or open while another path is picked', () => {
    showStories(smallChange());
    pickCard(/^log,/);
    press(tool('Stories', 'Close all'));

    expect(sizes()).toEqual(['3 of 3 pieces on the path', '1 of 2 pieces on the path']);
    expect(status()).toMatch(/^Path of log: /);
  });
});

describe('path: nothing is followed any more', () => {
  const emptyPart = (): Element => {
    const pane = movingMap().querySelector('.react-flow__pane');

    if (pane === null) {
      throw new Error('The map has no part to click on.');
    }

    return pane;
  };

  const ways = [
    {
      way: 'Escape on the map',
      clear: () => {
        escapeOn(movingMap());
      },
    },
    {
      way: 'Escape on a card',
      clear: () => {
        escapeOn(stopNamed(/^log,/));
      },
    },
    {
      way: 'a click on an empty part of the map',
      clear: () => {
        fireEvent.click(emptyPart());
      },
    },
    {
      way: 'the button for it',
      clear: () => {
        press(screen.getByRole('button', { name: 'Clear the path' }));
      },
    },
  ];

  it.each(ways)('after $way, and the open code and the filter stay', ({ clear }) => {
    showStories(smallChange());
    press(tool('Show only', /^Widely used/));
    pickCard(/^log,/);

    expect(lit()).toHaveLength(6);

    clear();

    expect([lit(), dimmed(), pathLines()]).toEqual([[], [], 0]);
    expect(clearButton()).toBeNull();
    expect(title()).toBe('log');
    expect(tool('Show only', /^Widely used/).getAttribute('aria-pressed')).toBe('true');
    expect(status()).toBe('Widely used: on 1 card.');
  });

  it('is not what a key means that is still held down', () => {
    showStories(smallChange());
    pickCard(/^log,/);
    fireEvent.keyDown(movingMap(), { key: 'Escape', repeat: true });

    expect(status()).toMatch(/^Path of log: /);
  });

  it('gives the focus to the map, since the button is gone', () => {
    showStories(smallChange());
    pickCard(/^log,/);
    press(screen.getByRole('button', { name: 'Clear the path' }));

    expect(document.activeElement).toBe(movingMap());
  });

  it('is not what Escape means in the code panel, which it closes', () => {
    showStories(smallChange());
    pickCard(/^log,/);
    escapeOn(within(panel()).getByRole('heading', { level: 2 }));

    expect(isOpen()).toBe(false);
    expect(status()).toMatch(/^Path of log: /);
  });
});

describe('path: with a kind of fact picked too', () => {
  it('is what dims the cards, while those with the fact keep their mark', () => {
    showStories(smallChange());
    press(tool('Show only', /^Gap/));

    const marks = (): (string | undefined)[] => cards().map(({ dataset }) => dataset.hasFact);

    expect(marks()).toEqual(['true', 'false', 'false', 'false', 'false', 'false', 'false']);

    pickCard(/^fee/);

    expect(marks()).toEqual(['true', ...Array.from({ length: 6 }, () => undefined)]);
    expect(lit()).toEqual(['refund', 'fee']);
    expect(status()).toMatch(/^Gap: on 1 card\. Path of fee: 2 changed pieces of code/);
  });

  it('gives way when another kind is asked for', () => {
    showStories(smallChange());
    pickCard(/^fee/);
    press(tool('Show only', /^Gap/));

    expect([lit(), dimmed()]).toEqual([[], []]);
    expect(status()).toBe('Gap: on 1 card.');
  });
});

describe('path: the code panel', () => {
  it('goes along with the code that opens there, by its buttons and its lists', () => {
    showStories(smallChange());
    pickCard(/^log,/);
    press(nextInPanel());
    press(nextInPanel());

    expect(status()).toMatch(/^Path of tick: /);

    press(nextInPanel());

    expect(status()).toMatch(/^Path of refund: /);

    press(within(panel()).getByRole('button', { name: 'fee' }));

    expect(status()).toMatch(/^Path of fee: /);
    expect(lit()).toEqual(['refund', 'fee']);

    press(inPanel('Back to refund'));

    expect(status()).toMatch(/^Path of refund: /);
  });

  it('follows the code that Back returns to, also when nothing was followed any more', () => {
    showStories(smallChange());
    pickCard(/^refund$/);
    press(inPanel('fee'));
    press(screen.getByRole('button', { name: 'Clear the path' }));
    press(inPanel('Back to refund'));

    expect(status()).toMatch(/^Path of refund: /);
  });

  it('stays on the path when it closes, and when it shows the reading order', () => {
    showStories(smallChange());
    pickCard(/^log,/);
    press(inPanel('Reading order'));

    expect(status()).toMatch(/^Path of log: /);

    press(inPanel('Close'));

    expect(isOpen()).toBe(false);
    expect(status()).toMatch(/^Path of log: /);

    press(screen.getByRole('button', { name: 'Code panel' }));

    expect(status()).toMatch(/^Path of log: /);
  });

  it('is not changed by a tag, which only leads to its card', () => {
    showStories(smallChange());
    pickCard(/^fee/);
    pickCard(/^pay, in story 1/);

    expect(status()).toMatch(/^Path of fee: /);
  });
});

describe('path: a link', () => {
  const whose = (): string => status().split(': ')[0] ?? '';

  const pressedInTurn = (): string[] =>
    pressableLines().map((_, index) => {
      pressLine(index);

      return whose();
    });

  it('is picked by a press on its line, and lights only the two cards at its ends', () => {
    showStories(smallChange());
    pressLine(0);

    expect(lit()).toEqual(['pay', 'log']);
    expect(dimmed()).toEqual(['now', 'tick', 'refund', 'pay in story 1', 'fee']);
    expect(status()).toBe('pay references log: 2 changed pieces of code, in story 1.');
    expect(pathLines()).toBe(1);
    expect(title()).toBe('pay');
    expect(textOf(panel())).toContain('pay references log: line 3.');
  });

  it('can be picked on every line of the map, also on those of the other links', () => {
    showStories(smallChange());

    const ofTheStories = [
      'pay references log',
      'log references now',
      'now references tick',
      'refund references pay',
      'refund referenced fee in the old code',
    ];

    expect(pressedInTurn()).toEqual(ofTheStories);

    press(tool('Links', 'Other links (1)'));

    expect(pressedInTurn()).toEqual([
      ...ofTheStories.slice(0, 3),
      'tick references now',
      ...ofTheStories.slice(3),
    ]);
  });

  it('is told as the use it is, where the line leads from a shared template to its component', () => {
    const [template, page] = [
      symbolAt('src/shared.html', '<template>'),
      symbolAt('src/page.ts', 'Page'),
    ];

    showStories(
      packageOf({
        stories: [story(modified(template), fullStep(modified(page), 1))],
        edgeUses: [{ edge: call(template, page), uses: [] }],
      }),
    );
    pressLine(0);

    expect(whose()).toBe('Page references template of shared.html');
    expect(title()).toBe('Page');
    expect(textOf(panel())).toContain(
      'Page references template of shared.html: at a place that isn’t known.',
    );
  });

  it('is picked by its lines in the panel, also when nothing was followed any more', () => {
    showStories(smallChange());
    pickCard('refund');
    escapeOn(movingMap());
    press(inPanel('line 8: refund references pay'));

    expect(whose()).toBe('refund references pay');
    expect(lit()).toEqual(['pay', 'refund', 'pay in story 1']);
  });

  it('is followed again when the panel goes to another of its places', () => {
    const { walkthrough, ...rest } = smallChange();
    const [first, ...others] = walkthrough.edgeUses;

    showStories({
      ...rest,
      walkthrough: {
        ...walkthrough,
        edgeUses: [...(first ? [{ ...first, uses: [useAt(2), useAt(3)] }] : []), ...others],
      },
    });
    pressLine(0);
    escapeOn(movingMap());

    expect(lit()).toEqual([]);

    press(inPanel('Next place'));

    expect(whose()).toBe('pay references log');
  });

  it('opens unchanged code at its card in the story where the reviewer is', () => {
    const log = symbolAt('src/log.ts', 'log');
    const [first, second, third, fourth] = ['first', 'second', 'third', 'fourth'].map((name) =>
      symbolAt('src/a.ts', name),
    ) as [SymbolId, SymbolId, SymbolId, SymbolId];
    const pastLog = (to: SymbolId): StoryStep => ({ ...fullStep(modified(to), 1), via: [log] });

    showStories(
      packageOf({
        stories: [story(modified(first), pastLog(second)), story(modified(third), pastLog(fourth))],
        edgeUses: [
          { edge: call(first, log), uses: [useAt(1)] },
          { edge: call(log, second), uses: [useAt(2)] },
          { edge: call(third, log), uses: [useAt(3)] },
          { edge: call(log, fourth), uses: [useAt(4)] },
        ],
        context: { symbols: [unchanged(log, 1)], edges: [], frontier: [] },
      }),
    );
    const boxOf = (card: Element | undefined): Element | null | undefined =>
      card?.closest(SHARED_PARTS.box);
    const openedCard = (): Element | undefined =>
      cards().find((card) => card.hasAttribute('aria-current'));
    const secondStory = boxOf(stopNamed(/^third/));

    pressLine(3);

    expect(whose()).toBe('log references fourth');
    expect(boxOf(openedCard())).toBe(secondStory);

    pickCard(/^fourth/);
    press(inPanel('line 4: log references fourth'));

    expect(whose()).toBe('log references fourth');
    expect(boxOf(openedCard())).toBe(secondStory);
  });

  it('gives way to the code at its other end, and is followed again on the way back', () => {
    showStories(smallChange());
    pressLine(0);
    press(inPanel('Open log'));

    expect(whose()).toBe('Path of log');

    press(inPanel('Back to pay'));

    expect(whose()).toBe('pay references log');
  });
});

describe('path: a link at a place far into a very long line', () => {
  it('shows as much of the line as holds the place', () => {
    const file = markedFile('src/pay.ts', [`+${' '.repeat(2500)}log();${'x'.repeat(3000)}`]);

    showStories(
      packageOf(
        {
          stories: [story(modified(pay, file.hunk(0, 0)), fullStep(modified(log), 1))],
          edgeUses: [
            {
              edge: call(pay, log),
              uses: [
                useAt(1, { start: { line: 1, column: 2500 }, end: { line: 1, column: 2503 } }),
              ],
            },
          ],
        },
        { sources: [file.source] },
      ),
    );
    pickCard(/^pay(,|$)/);

    expect(inPanel('Show the other 3,506 characters of line 1')).toBeDefined();

    press(inPanel(/pay references log$/));

    expect(textOf(panel().querySelector('mark[data-place="open"]') ?? panel())).toBe('log');
    expect(inPanel('Show the other 3,003 characters of line 1')).toBeDefined();
  });
});

describe('path: the way back between two links of one piece', () => {
  it('names the link, and then all of the code', () => {
    showStories(
      packageOf({
        stories: [story(modified(pay), fullStep(modified(log), 1), fullStep(modified(refund), 1))],
        edgeUses: [
          { edge: call(pay, log), uses: [useAt(3)] },
          { edge: call(pay, refund), uses: [useAt(4)] },
        ],
      }),
    );
    pickCard(/^pay(,|$)/);
    press(inPanel(/pay references log$/));
    press(inPanel(/pay references refund$/));
    press(inPanel('Back to the link before'));

    expect(status()).toMatch(/^pay references log: /);

    press(inPanel('Back to pay as a whole'));

    expect(status()).toMatch(/^Path of pay: /);
  });

  it('names the other code when the link leads there', () => {
    showStories(smallChange());
    pickCard(/^log(,|$)/);
    press(inPanel(/pay references log$/));

    expect(title()).toBe('pay');

    press(inPanel('Back to log'));

    expect(status()).toMatch(/^Path of log: /);
  });
});

describe('path: a circle', () => {
  const pickCircle = (): void => {
    press(circleButtons()[0] ?? panel());
  };

  const drawnAs = (): string | undefined =>
    movingMap().querySelector<HTMLElement>('.stories')?.dataset.picked;

  it('is picked by its chip, and lights only the code that is part of it', () => {
    showStories(smallChange());
    pickCircle();

    expect(lit()).toEqual(['now', 'tick']);
    expect(dimmed()).toEqual(['pay', 'log', 'refund', 'pay in story 1', 'fee']);
    expect(drawnAs()).toBe('circle');
    expect(status()).toBe(
      'Circular dependency tick → now → tick: 1 changed and 1 unchanged piece of code, in story 1.',
    );
  });

  it('is told apart from the path of a card by how it is drawn', () => {
    showStories(smallChange());
    pickCard(/^tick,/);

    expect(drawnAs()).toBe('code');

    pickCircle();

    expect(drawnAs()).toBe('circle');
  });

  it('marks its chip while it is lit, and no card as the one that is open', () => {
    showStories(smallChange());

    const current = (): (string | null)[] =>
      [...stops(), ...circleButtons()]
        .filter((stop) => stop.getAttribute('aria-current') === 'true')
        .map((stop) => stop.getAttribute('aria-label'));

    pickCircle();

    expect(current()).toEqual([
      'Circular dependency: tick references now, which references tick again',
    ]);

    escapeOn(movingMap());

    expect(current()).toEqual([]);
    expect(title()).toBe('Circular dependency');
  });

  it('marks no other chip than its own', () => {
    const { walkthrough, ...rest } = smallChange();
    const facts = [
      { from: log, to: pay },
      { from: pay, to: refund },
    ].map(({ from, to }) => ({
      kind: FactKind.circularDependency,
      from,
      to,
      path: [to, from, to],
    }));

    showStories({ ...rest, walkthrough: { ...walkthrough, facts } });
    pickCircle();

    expect(circleButtons().map((chip) => chip.getAttribute('aria-current'))).toEqual([
      'true',
      null,
    ]);
  });

  it('dims its chip with the card that it lies on', () => {
    showStories(smallChange());

    const looks = (): (string | undefined)[] =>
      circleButtons().map(({ dataset }) => dataset.isDimmed);

    expect(looks()).toEqual(['false']);

    pickCard(/^fee/);

    expect(looks()).toEqual(['true']);

    pickCircle();

    expect(looks()).toEqual(['false']);
  });

  it('shows no line for a step of which only the template is known', () => {
    const { walkthrough, ...rest } = smallChange();
    const edgeUses = walkthrough.edgeUses.map(({ edge, uses }) => ({
      edge,
      uses: uses.map((use) => ({ ...use, exact: false as const })),
    }));

    showStories(smallChange());
    pickCircle();

    expect(within(panel()).getAllByRole('table')).toHaveLength(2);

    cleanup();
    showStories({ ...rest, walkthrough: { ...walkthrough, edgeUses } });
    pickCircle();

    expect(within(panel()).queryAllByRole('table')).toHaveLength(0);
    expect(textOf(panel())).not.toContain('The text of this line isn’t here.');
  });

  it('gives way to the code of one of its steps, and is lit again on the way back', () => {
    showStories(smallChange());
    pickCircle();
    press(inPanel('src/clock.ts, line 2: now references tick'));

    expect(drawnAs()).toBe('link');

    escapeOn(movingMap());
    press(inPanel('Back to the circle'));

    expect(drawnAs()).toBe('circle');
    expect(lit()).toEqual(['now', 'tick']);
  });

  it('is lit again when the panel goes to another one at the same piece', () => {
    const { walkthrough, ...rest } = smallChange();
    const facts = [log, refund].map((from) => ({
      kind: FactKind.circularDependency,
      from,
      to: pay,
      path: [pay, from, pay],
    }));

    showStories({ ...rest, walkthrough: { ...walkthrough, facts } });
    pickCircle();

    expect(lit()).toEqual(['pay', 'log']);

    escapeOn(movingMap());
    press(inPanel('Next circle'));

    expect(lit()).toEqual(['pay', 'refund', 'pay in story 1']);
  });
});

describe('path: the legend', () => {
  const legend = (): HTMLElement => screen.getByRole('region', { name: 'What the marks mean' });

  it('says while there is one why it can be longer than what is lit', () => {
    showStories(smallChange());

    const why =
      'A path can be longer than what is lit: for unchanged code, the analysis doesn’t list the uses it couldn’t follow.';

    expect(textOf(legend())).not.toContain(why);

    pickCard(/^log,/);

    expect(textOf(legend())).toContain(why);
    expect(textOf(legend())).not.toContain('Not on the map: links through unchanged code');

    press(pathButton(2));

    expect(textOf(legend())).toContain(why);
  });

  it('doesn’t say so of a link, which has nothing beyond its two ends', () => {
    showStories(smallChange());
    pressLine(0);

    expect(textOf(legend())).toContain('On the path');
    expect(textOf(legend())).not.toContain('A path can be longer');
  });

  it('says so of a link with unchanged code at one end, where the path goes on', () => {
    showStories(
      packageOf({
        stories: [story(modified(pay), { ...fullStep(modified(refund), 1), via: [log] })],
        context: { symbols: [unchanged(log, 3)], edges: [], frontier: [] },
        edgeUses: [
          { edge: call(pay, log), uses: [useAt(3)] },
          { edge: call(log, refund), uses: [useAt(5)] },
        ],
      }),
    );
    pickCard(/^pay(,|$)/);
    press(inPanel(/pay references log$/));

    expect(status()).toMatch(/^pay references log: 2 changed and 1 unchanged piece/);
    expect(textOf(legend())).toContain('A path can be longer');
  });

  it('says that links off the path are still not drawn, when they go through unchanged code', () => {
    const offThePath = 'Off the path, links through unchanged code';

    showStories(smallChange());

    expect(textOf(legend())).not.toContain(offThePath);

    press(pathButton(1));

    expect(textOf(legend())).toContain(offThePath);
  });

  it('has words of their own for a circle', () => {
    showStories(smallChange());

    const before = entries();

    press(circleButtons()[0] ?? movingMap());

    expect(entries().filter((entry) => !before.includes(entry))).toEqual([
      'In the circular dependency',
      'Not in the circular dependency',
      'A link of the circular dependency',
    ]);
  });

  it('tells a use on the path that only the old code had from the others', () => {
    const words = 'On the path, a use that only the old code had';
    const old = { side: Side.base };

    showStories(
      packageOf({
        stories: [story(modified(pay), fullStep(modified(refund), 1))],
        edgeUses: [{ edge: call(pay, refund), uses: [useAt(3, old)] }],
      }),
    );

    expect(entries()).not.toContain(words);

    press(pathButton(1));

    expect(entries()).toContain(words);
    expect(entries()).not.toContain('A link on the path');
  });

  const entries = (): string[] =>
    itemsOf(screen.getByRole('region', { name: 'What the marks mean' }));

  it('explains the path and what is dimmed only while there is one', () => {
    showStories(smallChange());

    const before = entries();

    pickCard(/^log,/);

    expect(entries().filter((entry) => !before.includes(entry))).toEqual([
      'The code that is open',
      'On the path',
      'Not on the path',
      'A link on the path',
      'From a tag to the card it stands for',
    ]);

    press(inPanel('Close'));
    press(screen.getByRole('button', { name: 'Clear the path' }));

    expect(entries()).toEqual(before);
  });
});
