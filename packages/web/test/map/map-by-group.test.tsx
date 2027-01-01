import { FactKind, type ReviewPackage } from '@diffthread/core/types';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { placeLinkedBoxes } from '../../src/map/boxes/linked-boxes.js';
import { MapKind } from '../../src/map/map-state.js';
import { changeInFolders } from '../helpers/change-in-folders.js';
import { everyKind } from '../helpers/every-kind.js';
import { found } from '../helpers/found.js';
import { walkthroughOfFixture } from '../helpers/fixtures.js';
import { hostOf } from '../helpers/host.js';
import { linkedFiles } from '../helpers/linked-files.js';
import {
  boxOrFile,
  goToFiles,
  goToFolders,
  goToStories,
  inPanel,
  isOpen,
  mapNow,
  movingMap,
  nextInPanel,
  onScreen,
  openView,
  panel,
  press,
  showMap,
  showStories,
  status,
  stopNamed,
  stopNames,
  tabTo,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { goToSection, openMap, openStory, waitForMap } from '../helpers/map-of-app.js';
import { partNamed, textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import {
  fullStep,
  hunkOf,
  modified,
  packageOf,
  story,
  symbolAt,
} from '../helpers/review-package.js';
import { smallChange } from '../helpers/small-change.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));
vi.mock(import('../../src/map/boxes/linked-boxes.js'), async (importOriginal) => {
  const original = await importOriginal();

  return { ...original, placeLinkedBoxes: vi.fn(original.placeLinkedBoxes) };
});

const HINT = 'Nothing selected';

function showGroups(reviewPackage: ReviewPackage): void {
  showMap(reviewPackage);
}

const boxes = (): HTMLElement[] => within(movingMap()).getAllByRole('group');
const labelOf = (element: Element | undefined): string => element?.getAttribute('aria-label') ?? '';
const boxNames = (): string[] => boxes().map(labelOf);

const filesIn = (box: HTMLElement): HTMLElement[] =>
  within(box)
    .getAllByRole('button')
    .filter((file) => file.matches(SHARED_PARTS.file));

function followCircle(): void {
  const [button = document.body] = within(panel()).getAllByRole('button', {
    name: 'Follow this circle',
  });

  press(button);
}

const openFiles = (): string[] =>
  boxes()
    .flatMap(filesIn)
    .filter((file) => file.getAttribute('aria-current') === 'true')
    .map((file) => labelOf(file).split(', ')[0] ?? '');

const linesOn = (): SVGGElement[] => [
  ...movingMap().querySelectorAll<SVGGElement>(SHARED_PARTS.lineOfBoxes),
];
const legend = (): string => textOf(screen.getByRole('region', { name: 'What the marks mean' }));
const marks = (): string[] =>
  within(screen.getByRole('region', { name: 'What the marks mean' }))
    .getAllByRole('listitem')
    .map(textOf);

const twoBoxes = (...between: string[]): ReviewPackage => linkedFiles(['a', 'b'], ...between);

/** Two files with the same name, of which one has a warning. */
function sameNames(): ReviewPackage {
  const [one, other] = ['src/pay/index.ts', 'src/cart/index.ts'];
  const [pay, cart] = [symbolAt(one, 'pay'), symbolAt(other, 'cart')];

  return packageOf({
    stories: [
      story(modified(pay, hunkOf(one, 7, 2)), fullStep(modified(cart, hunkOf(other, 3, 0)), 1)),
    ],
    facts: [{ kind: FactKind.callersNotUpdated, symbol: pay }],
  });
}

beforeEach(() => {
  vi.mocked(placeLinkedBoxes).mockClear();
});

afterEach(cleanup);

describe('the map that the page opens with', () => {
  it('is the one with boxes of files, and nothing on it leads to another one', () => {
    showMap(smallChange());

    expect(boxNames()[0]).toMatch(/^Group /u);

    openView();

    expect(screen.queryByRole('button', { name: /Folders|Stories|By folder/u })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back to Files' })).toBeNull();
  });
});

describe('the map with boxes of files', () => {
  it('has each card of a small change in one box', () => {
    showGroups(smallChange());

    const files = boxes().flatMap(filesIn).map(labelOf);

    expect(files.map((file) => file.split(', ').slice(0, 2)).sort()).toEqual([
      ['src/clock.ts', '2 cards'],
      ['src/fee.ts', '1 card'],
      ['src/log.ts', '1 card'],
      ['src/pay.ts', '2 cards'],
    ]);
    expect(movingMap().querySelectorAll(SHARED_PARTS.card)).toHaveLength(0);
    expect(movingMap().querySelectorAll(SHARED_PARTS.box)).toHaveLength(0);
  });

  it('is there as a whole when it opens', () => {
    showGroups(everyKind());

    const edges = boxes().map(onScreen);

    expect(edges.length).toBeGreaterThan(0);
    expect(edges.flat().every((edge) => edge >= 0 && edge <= 500)).toBe(true);
  });

  it('is there as a whole too when code at the bottom of it was open before', async () => {
    const change = linkedFiles(
      ['a', 'b', 'c', 'd'],
      ...['b', 'c', 'd'].map((file) => `${file}/${file}1 > a/a1`),
    );

    showGroups(change);

    const [whole, lowest] = [viewNow(), Math.max(...boxes().flatMap(onScreen))];
    const atTheBottom = boxes().findIndex((box) => Math.max(...onScreen(box)) === lowest);
    const code = /^Group (\w+)/u.exec(boxNames()[atTheBottom] ?? '')?.[1] ?? '';

    expect(lowest).toBeGreaterThan(470);

    cleanup();
    await openStory(hostOf(change), /^Story 1 /u);
    press(stopNamed(new RegExp(`^${code}, `, 'u')));
    goToFiles();

    expect(openFiles()).toHaveLength(1);
    expect(viewNow()).toEqual(whole);
  });

  it('has the file of the open code in sight again when it comes back', () => {
    showMap(linkedFiles(['a', 'b'], 'a/a1 > b/b1'));

    for (let times = 0; times < 20; times += 1) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
    }

    goToStories();
    press(stopNamed(/^b1, /));
    goToFiles();

    const [left = NaN, , right = NaN] = onScreen(boxes()[1] ?? document.body);

    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(500);
  });

  it('says of the files on their own that no link was found', () => {
    showGroups(sameNames());

    expect(boxNames()).toEqual([
      'Files on their own, 2 files, 2 cards, 1 with a warning, no link found to others on the map',
    ]);
    expect(textOf(boxes()[0] ?? document.body)).toContain('no link found to others on the map');
  });

  it('has names that tell files apart, their lines and their warnings when it is detailed', () => {
    showGroups(sameNames());
    press(tool('Cards', 'Detailed'));

    const [box = document.body] = boxes();

    expect(filesIn(box).map(textOf)).toEqual(['pay/index.ts+7 −2', 'cart/index.ts+3 −0']);
    expect(filesIn(box).map((file) => file.querySelectorAll(SHARED_PARTS.ring).length)).toEqual([
      0, 0,
    ]);
    expect(
      filesIn(box).map((file) =>
        [...file.querySelectorAll(SHARED_PARTS.square)].map((square) => square.childElementCount),
      ),
    ).toEqual([[1], [0]]);
    expect(textOf(box)).toMatch(/^Files on their own2 cards1/u);
    expect(box.querySelectorAll(SHARED_PARTS.ring)).toHaveLength(1);
  });

  it.each([
    { fixture: 'file-lifecycle', state: 'removed' },
    { fixture: 'chain-through-unchanged', state: 'unchanged' },
  ])('says which file has only $state code', ({ fixture, state }) => {
    showGroups(packageOf(walkthroughOfFixture(fixture)));

    const found = boxes()
      .flatMap(filesIn)
      .filter(({ dataset }) => dataset.kind === state);

    expect(found.length).toBeGreaterThan(0);
    expect(found.every((file) => labelOf(file).endsWith(`, ${state}`))).toBe(true);
  });

  it('has a line between two boxes, with an arrowhead at the one that is used', () => {
    showGroups(twoBoxes('a/a1 > b/b1'));

    const [line, ...others] = linesOn();
    const [, head, dot] = line?.querySelectorAll('path') ?? [];
    const startOf = (path: Element | undefined): number[] =>
      (path?.getAttribute('d') ?? '')
        .match(/-?[\d.]+/gu)
        ?.slice(0, 2)
        .map(Number) ?? [];

    const far = (box: HTMLElement | undefined, [x = NaN, y = NaN]: number[]): number => {
      const { left, top, width, height } = box?.style ?? new CSSStyleDeclaration();
      const [l, t, w, h] = [left, top, width, height].map(Number.parseFloat) as [
        number,
        number,
        number,
        number,
      ];

      return Math.hypot(Math.max(l - x, 0, x - l - w), Math.max(t - y, 0, y - t - h));
    };

    const [a, b] = ['src/a.ts', 'src/b.ts'].map((path) =>
      boxes().find((box) => filesIn(box).some((file) => labelOf(file).startsWith(path))),
    );

    expect(others).toEqual([]);
    expect(far(b, startOf(head))).toBe(0);
    expect(far(a, startOf(head))).toBeGreaterThan(20);
    expect(far(a, startOf(dot))).toBeLessThanOrEqual(5);
  });

  it.each([
    { what: 'one link', between: ['a/a1 > b/b1'], looks: ['link', 'false', 'false'] },
    {
      what: 'a link in each direction',
      between: ['a/a1 > b/b1', 'b/b2 > a/a1'],
      looks: ['lit', 'false', 'false'],
    },
    { what: 'an old link', between: ['a/a1 - b/b1'], looks: ['link', 'true', 'false'] },
    {
      what: 'a link through unchanged code',
      between: ['a/a1 > x/x', 'x/x > b/b1'],
      looks: ['link', 'false', 'true'],
    },
  ])('has a line for $what that looks like it', ({ between, looks }) => {
    showGroups(twoBoxes(...between));

    expect(
      linesOn().map(({ dataset }) => [dataset.width, dataset.oldUse, dataset.isThrough]),
    ).toEqual([looks]);
  });

  it.each([
    { what: 'the first box uses the second', between: ['a/a1 > b/b1'], ends: [false, true] },
    { what: 'the second box uses the first', between: ['b/b1 > a/a1'], ends: [true, false] },
    {
      what: 'each uses the other',
      between: ['a/a1 > b/b1', 'b/b2 > a/a1'],
      ends: [true, true],
    },
  ])('has an arrowhead only where a box is used: $what', ({ between, ends }) => {
    showGroups(twoBoxes(...between));

    const [first, second] = boxes().map(({ style: { top, height } }) => ({
      top: Number.parseFloat(top),
      bottom: Number.parseFloat(top) + Number.parseFloat(height),
    }));
    const [, heads] = linesOn()[0]?.querySelectorAll('path') ?? [];
    const tips = [...(heads?.getAttribute('d') ?? '').matchAll(/M\S+ ([\d.]+)/gu)];

    expect(tips.map(([, y]) => Number(y))).toEqual(
      [first?.bottom, second?.top].filter((_, end) => ends[end]),
    );
  });

  it('hides the lines from a screen reader, until they have a name', () => {
    showGroups(twoBoxes('a/a1 > b/b1'));

    expect(linesOn().every((line) => line.closest('svg[aria-hidden="true"]') !== null)).toBe(true);
  });

  it('is worked out once for each kind of cards, also after another section', async () => {
    await openMap(hostOf(smallChange()));
    press(tool('Cards', 'Detailed'));

    expect(placeLinkedBoxes).toHaveBeenCalledTimes(2);

    await goToSection('Overview', 'feat/order-refunds');
    await goToSection('Map', 'Map of the change');
    await waitForMap();
    press(tool('Cards', 'Compact'));
    goToStories();
    goToFiles();

    expect(boxNames().length).toBeGreaterThan(0);
    expect(placeLinkedBoxes).toHaveBeenCalledTimes(2);
  });

  it('is not worked out for a story that the overview leads to', async () => {
    await openStory(hostOf(smallChange()), /^Story 1 /u);

    expect(mapNow()).toBe(MapKind.story);
    expect(placeLinkedBoxes).not.toHaveBeenCalled();
  });
});

describe('a file on the map', () => {
  it('opens the code of its first card, and is marked', () => {
    showGroups(smallChange());
    press(stopNamed(/^src\/pay\.ts,/));

    expect(textOf(within(panel()).getByRole('heading', { level: 2 }))).toBe('pay');
    expect(openFiles()).toEqual(['src/pay.ts']);
  });

  it('stays marked for other code of the same file, and gives the mark to another one', () => {
    showGroups(twoBoxes('a/a1 > b/b1'));
    press(stopNamed(/^src\/a\.ts,/));
    press(nextInPanel());

    expect(textOf(within(panel()).getByRole('heading', { level: 2 }))).toBe('a2');
    expect(openFiles()).toEqual(['src/a.ts']);

    press(nextInPanel());

    expect(openFiles()).toEqual(['src/b.ts']);
  });

  it('is not marked while a circle is shown in place of code', () => {
    showGroups(everyKind());
    press(stopNamed(/^src\/settle\.ts,/));
    followCircle();

    expect(openFiles()).toEqual([]);
  });

  it('gets the focus back when the panel closes', () => {
    showGroups(smallChange());
    press(stopNamed(/^src\/log\.ts,/));
    press(inPanel('Close'));

    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(stopNamed(/^src\/log\.ts,/));
    expect(openFiles()).toEqual([]);
  });

  it('moves no box and leaves the zoom as it is when it is pressed', () => {
    showGroups(everyKind());

    const places = (): string[] => boxes().map(({ style }) => style.cssText);
    const [before, { zoom }] = [places(), viewNow()];

    press(stopNamed(/^src\/settle\.ts,/));

    expect(places()).toEqual(before);
    expect(viewNow().zoom).toBe(zoom);
  });
});

describe('the boxes of files with the keyboard', () => {
  const [BOX, PAY, LOG, FEE, NOW, CLOCK] = [
    'Group refund, 3 files, 4 cards, 1 with a warning',
    'src/pay.ts, 2 cards, 0 of 2 reviewed, 1 with a warning',
    'src/log.ts, 1 card, 0 of 1 reviewed',
    'src/fee.ts, 1 card, 0 of 1 reviewed, removed',
    'Group now, 1 file, 2 cards, 1 with a warning',
    'src/clock.ts, 2 cards, 0 of 1 reviewed, 1 with a warning',
  ];
  const focused = (): string => labelOf(boxOrFile(document.activeElement ?? document.body));

  /** Whether the page would go on to scroll for the key. */
  const pressKey = (key: string, more: KeyboardEventInit = {}): boolean =>
    fireEvent.keyDown(document.activeElement ?? document.body, { key, ...more });

  it('are stops for Tab in their order, each with its files after it', () => {
    showGroups(smallChange());

    expect(stopNames()).toEqual([BOX, PAY, LOG, FEE, NOW, CLOCK]);
  });

  it('goes with the arrow keys to the nearest box or file, and the map stays', () => {
    showGroups(smallChange());

    const before = viewNow();

    tabTo(stopNamed(BOX));

    const steps = [
      ['ArrowDown', PAY],
      ['ArrowRight', LOG],
      ['ArrowRight', FEE],
      ['ArrowLeft', LOG],
      ['ArrowDown', NOW],
      ['ArrowDown', CLOCK],
      ['ArrowUp', NOW],
    ] as const;

    expect(
      steps.map(([key]) => {
        const isLeftToThePage = pressKey(key);

        return [key, focused(), isLeftToThePage];
      }),
    ).toEqual(steps.map(([key, name]) => [key, name, false]));
    expect(viewNow()).toEqual(before);
  });

  it('moves the map with an arrow key where nothing is in that direction', () => {
    showGroups(smallChange());
    tabTo(stopNamed(FEE));

    const before = viewNow();

    pressKey('ArrowRight');

    expect(focused()).toBe(FEE);
    expect(viewNow().x).toBeLessThan(before.x);
    expect(viewNow().y).toBe(before.y);
  });

  it('moves the map, and no focus, while the map itself has it', () => {
    showGroups(smallChange());
    tabTo(movingMap());

    const before = viewNow();

    pressKey('ArrowDown');

    expect(document.activeElement).toBe(movingMap());
    expect(viewNow().y).toBeLessThan(before.y);
  });

  it.each(['ctrlKey', 'metaKey', 'altKey'])(
    'leaves an arrow key with %s to the browser',
    (held) => {
      showGroups(smallChange());
      tabTo(stopNamed(PAY));

      const before = viewNow();

      expect(pressKey('ArrowRight', { [held]: true })).toBe(true);
      expect(focused()).toBe(PAY);
      expect(viewNow()).toEqual(before);
    },
  );

  it('brings the title of a box into sight', () => {
    showGroups(smallChange());

    for (let times = 0; times < 20; times += 1) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });
    }

    const box = stopNamed(BOX);

    expect(onScreen(box)[1]).toBeLessThan(0);

    tabTo(box);

    expect(onScreen(box)[1]).toBeGreaterThanOrEqual(0);
  });
});

describe('the bar above the boxes of files', () => {
  it('has only what this map can do', () => {
    showGroups(everyKind());

    openView();

    const groups = ['Cards', 'Stories', 'Folders', 'Links', 'Show only'];

    expect(groups.filter((name) => screen.queryByRole('group', { name }) !== null)).toEqual([
      'Cards',
    ]);
    expect(tool('Cards', 'Compact').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Code panel' })).toBeDefined();
    expect(textOf(screen.getByRole('main'))).toContain(HINT);
    expect(status()).toBe('');
  });

  it('says nothing about a path or a warning that another map shows', () => {
    showStories(changeInFolders());
    press(tool('Show only', /^Gap/));
    press(stopNamed(/^amount/));

    expect(status()).not.toBe('');

    goToFiles();

    expect(status()).toMatch(/^amount: /);
    expect(screen.queryByRole('button', { name: 'Clear the path' })).toBeNull();
    expect(textOf(screen.getByRole('main'))).not.toContain(HINT);
  });

  it('says in the empty panel that a file can be picked', () => {
    showStories(smallChange());
    press(screen.getByRole('button', { name: 'Code panel' }));

    expect(textOf(panel())).toContain('or a card on the map, to read its code.');

    goToFiles();

    expect(textOf(panel())).toContain('Pick a piece here, or a file on the map, to read its code.');

    goToFolders();

    expect(textOf(panel())).toContain('or a card on the map, to read its code.');
  });

  it('leaves it to the panel to say which circle comes next, once', () => {
    const live = (): string[] =>
      [...document.querySelectorAll('[aria-live="polite"], [role="status"]')]
        .map(textOf)
        .filter((words) => words.includes('circle'));

    showGroups(everyKind());
    press(stopNamed(/^src\/settle\.ts,/));
    followCircle();
    press(inPanel('Next circle'));

    expect(live()).toHaveLength(1);
    expect(live()[0]).toContain('circle 2 of 2');

    goToStories();

    expect(within(panel()).queryAllByText(/circle 2 of 2/u)).toHaveLength(1);
    expect(panel().querySelectorAll('[aria-live="polite"]')).toHaveLength(0);
  });
});

describe('the other maps after a visit to the boxes of files', () => {
  it('are as the reviewer left them, by story and by folder, with what was picked', () => {
    showStories(changeInFolders());
    press(stopNamed('Story 2: refund'));
    press(tool('Show only', /^Gap/));
    press(stopNamed(/^send, /));
    press(inPanel('Close'));
    fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });

    const byStory = [stopNames(), status(), viewNow()];

    goToFiles();
    goToStories();

    expect([stopNames(), status(), viewNow()]).toEqual(byStory);

    goToFolders();
    press(stopNamed('Folder src/lib'));

    const inFolders = [stopNames(), status(), viewNow()];

    goToFiles();
    goToFolders();

    expect([stopNames(), status(), viewNow()]).toEqual(inFolders);
  });

  it('do not lend their place to this one, which has its own', async () => {
    await openStory(hostOf(changeInFolders()), /^Story 1 /u);
    fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
    goToFiles();

    const whole = viewNow();

    fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });

    const moved = viewNow();

    expect(moved).not.toEqual(whole);

    goToStories();

    expect(viewNow()).not.toEqual(moved);

    goToFiles();

    expect(viewNow()).toEqual(moved);

    cleanup();
    showGroups(changeInFolders());

    expect(viewNow()).toEqual(whole);
  });

  it.each([
    {
      role: 'link',
      name: 'Show only these on the map',
      part: 'Callers not updated 1',
      says: /Callers not updated: on 1 card/,
    },
    {
      role: 'button',
      name: 'Follow this circle on the map',
      part: 'Circular dependency 1',
      says: /Circular dependency tick → now → tick/,
    },
  ])('are where “$name” in the overview leads', async ({ role, name, part, says }) => {
    await openMap(hostOf(smallChange()));
    await goToSection('Overview', 'feat/order-refunds');

    const details = partNamed(part);

    details.setAttribute('open', '');
    await goToSection(within(details).getByRole(role, { name }), 'Map of the change');
    await waitForMap();

    expect(mapNow()).toBe(MapKind.story);
    expect(screen.getAllByRole('status').map(textOf).join(' ')).toMatch(says);
  });
});

const EACH_REFERENCES_THE_OTHER = 'Each references the other';
const ONE_WAY = 'The arrowhead points at the box that is referenced. At a dot the line only starts';
const THICK = 'More links';
const SQUARES =
  'A card with changed code in a closed file: filled once it is reviewed, with a dot when it has a warning';
const CHECK_BOX =
  'The check box for reviewed code: not yet, some of the cards of a file, or all of it';
const OLD = 'Links that only the old code had';
const THROUGH = 'Links that run through unchanged code without a card';

describe('the legend of the boxes of files', () => {
  it('begins with how to use the map, which is what a screen reader hears of it', () => {
    showGroups(smallChange());

    expect(legend()).toMatch(
      /^Pick a file to read its code\. Drag or scroll to move the map\. Pinch, or hold Ctrl or ⌘ while you scroll, to zoom\. On the keyboard, the arrow keys move the map\. From a box or a file they go to the nearest one in that direction, if there is one\. Press \+ and − to zoom, and 0 to see it at full size\./u,
    );

    const id = movingMap().getAttribute('aria-describedby') ?? '';

    expect(textOf(document.getElementById(id) ?? document.body)).toMatch(/^Pick a file/u);
  });

  it('explains only the numbers of a map without anything else', () => {
    showGroups(twoBoxes());

    expect(marks()).toEqual(['3 How many cards a file or a box has', SQUARES]);

    press(tool('Cards', 'Detailed'));

    expect(marks()).toEqual([
      '3 How many cards a file or a box has',
      SQUARES,
      '+3 −1 The lines added and removed in the file',
    ]);
  });

  it('explains the squares while there is one, and the check box while there is one, whatever is marked', () => {
    showGroups(twoBoxes('a/a1 > b/b1'));

    const roundButtons = (): HTMLElement[] => [
      ...movingMap().querySelectorAll<HTMLElement>(SHARED_PARTS.roundButton),
    ];

    expect(marks()).toContain(SQUARES);
    expect(marks()).not.toContain(CHECK_BOX);

    press(found(roundButtons()[0]));

    expect(marks()).toEqual(expect.arrayContaining([SQUARES, CHECK_BOX]));

    press(found(roundButtons()[1]));

    const before = legend();

    expect(marks()).not.toContain(SQUARES);
    expect(marks()).toContain(CHECK_BOX);

    press(found([...movingMap().querySelectorAll<HTMLElement>(SHARED_PARTS.checkBox)][0]));

    expect(legend()).toBe(before);
  });

  it('says how to mark code and go on, and how to change the cards and the theme', () => {
    showGroups(twoBoxes());

    expect(legend()).toContain('“Next” marks the code that is picked as reviewed');
    expect(legend()).toContain('“View” changes how the cards look, and the theme of the page');
    expect(legend()).not.toContain('Space');

    press(found(movingMap().querySelector<HTMLElement>(SHARED_PARTS.roundButton) ?? undefined));

    expect(legend()).toContain('press its check box, or Space on it');
  });

  it('explains a ring when a card has a warning, and its number only when that is there', () => {
    showGroups(sameNames());

    expect(marks()).toContain('It has a card with a warning');

    press(tool('Cards', 'Detailed'));

    expect(marks()).toContain('2 It has a card with a warning. The number beside it says how many');
  });

  it('explains a file with only removed code, one with only unchanged code, and the open one', () => {
    const [removedFile, unchangedFile, openFile] = [
      'old.ts A file of which all code was removed',
      'A file with unchanged code only',
      'The file whose code is open',
    ];

    showGroups(packageOf(walkthroughOfFixture('file-lifecycle')));

    expect(marks()).toContain(removedFile);
    expect(marks()).not.toContain(unchangedFile);
    expect(marks()).not.toContain(openFile);

    cleanup();
    showGroups(packageOf(walkthroughOfFixture('chain-through-unchanged')));

    expect(marks()).toContain(unchangedFile);
    expect(marks()).not.toContain(removedFile);

    press(boxes().flatMap(filesIn)[0] ?? document.body);

    expect(marks()).toContain(openFile);
  });

  it.each([
    { what: 'no link', between: [], shown: [] },
    { what: 'one link', between: ['a/a1 > b/b1'], shown: [ONE_WAY] },
    { what: 'one link the other way', between: ['b/b1 > a/a1'], shown: [ONE_WAY] },
    {
      what: 'a link in each direction',
      between: ['a/a1 > b/b1', 'b/b2 > a/a1'],
      shown: [EACH_REFERENCES_THE_OTHER, THICK],
    },
    { what: 'two links', between: ['a/a1 > b/b1', 'a/a2 > b/b1'], shown: [ONE_WAY, THICK] },
    { what: 'an old link', between: ['a/a1 - b/b1'], shown: [ONE_WAY, OLD] },
    {
      what: 'a link through unchanged code',
      between: ['a/a1 > x/x', 'x/x > b/b1'],
      shown: [ONE_WAY, THROUGH],
    },
    {
      what: 'an old link through unchanged code',
      between: ['a/a1 > x/x', 'x/x - b/b1'],
      shown: [ONE_WAY, OLD],
    },
  ])('explains the line of $what', ({ between, shown }) => {
    showGroups(twoBoxes(...between));

    const all = [ONE_WAY, EACH_REFERENCES_THE_OTHER, THICK, OLD, THROUGH];

    expect(marks().filter((mark) => all.includes(mark))).toEqual(shown);
  });

  it('says what a box is, and which links the map can’t show', () => {
    showGroups(linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1'));

    const first = 'A line is red or dotted only when all its links are.';
    const sentences = [
      first,
      'Files that mostly reference each other share a box, named after one piece of code in it, as a rule the one that most others reference.',
      'For “Files on their own”, no link to another file on the map was found.',
      'Links inside a box, and inside one file, aren’t drawn.',
      'Not on the map: links the change removed, references that couldn’t be followed, and references in unchanged code around the change. Links to and from removed code are there all the same. Unchanged code is counted only on the way from one changed piece to the next.',
      'Code past the limits of the analysis may be missing. Loading may also have stopped at code that has no card.',
    ];
    const at = legend().indexOf(first);

    expect(boxNames().some((name) => name.startsWith('Files on their own, '))).toBe(true);
    expect(textOf(screen.getByRole('main'))).toContain(sentences[0]);
    expect(legend().slice(at)).toBe(sentences.join(''));

    cleanup();
    showGroups(twoBoxes('a/a1 > b/b1'));

    expect(boxNames().some((name) => name.startsWith('Files on their own, '))).toBe(false);
    expect(legend()).not.toContain('Files on their own');
  });

  it('says nothing about the colors of lines on a map without a line', () => {
    showGroups(twoBoxes());

    expect(linesOn()).toHaveLength(0);
    expect(legend()).toContain('Files that mostly reference each other share a box');
    expect(legend()).not.toContain('A line is');
  });

  it('is not that of the other maps, which have their own', () => {
    showStories(smallChange());

    const byStory = legend();

    goToFiles();

    expect(legend()).not.toBe(byStory);
    expect(legend()).not.toMatch(/Bigger means|Read next|Show only/u);

    goToStories();

    expect(legend()).toBe(byStory);
  });

  it('shows more links as thick as the thickest line on the map', () => {
    showGroups(twoBoxes('a/a1 > b/b1', 'a/a2 > b/b1'));

    const item = within(screen.getByRole('region', { name: 'What the marks mean' }))
      .getAllByRole('listitem')
      .find((each) => textOf(each) === THICK);

    expect(linesOn().map(({ dataset }) => dataset.width)).toEqual(['lit']);
    expect(item?.querySelector('svg g')?.getAttribute('data-width')).toBe('lit');
  });

  it('has no sample that a screen reader reads out', () => {
    showGroups(sameNames());
    press(tool('Cards', 'Detailed'));

    const heard = within(screen.getByRole('region', { name: 'What the marks mean' }))
      .getAllByRole('listitem')
      .map((item) => {
        const copy = item.cloneNode(true) as Element;

        copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => {
          hidden.remove();
        });

        return textOf(copy);
      });

    expect(heard).toEqual([
      'How many cards a file or a box has',
      SQUARES,
      'It has a card with a warning. The number beside it says how many',
      'The lines added and removed in the file',
    ]);
  });

  it('has a sample of each line for the eye, and none for a screen reader', () => {
    showGroups(twoBoxes('a/a1 - b/b1'));

    const items = within(screen.getByRole('region', { name: 'What the marks mean' }))
      .getAllByRole('listitem')
      .filter((item) => [ONE_WAY, OLD].includes(textOf(item)));

    expect(
      items.map((item) =>
        item.querySelector('svg[aria-hidden="true"] g')?.getAttribute('data-old-use'),
      ),
    ).toEqual(['false', 'true']);
  });
});

describe('a box of files, a story and a folder', () => {
  it('can be told apart by their words, also without seeing them', () => {
    showStories(changeInFolders());

    expect(stopNames()[0]).toMatch(/^Story 1/u);

    goToFolders();

    expect(stopNames()[0]).toMatch(/^Folder src\/lib/u);

    goToFiles();

    expect(boxNames()[0]).toMatch(/^Group /u);
  });
});
