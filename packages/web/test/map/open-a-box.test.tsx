import { act, cleanup, createEvent, fireEvent, screen, within } from '@testing-library/react';
import { FactKind } from '@diffthread/core/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boxNameWidth, titleStripHeight } from '../../src/map/boxes/box-sizes.js';
import { MapKind, pick } from '../../src/map/map-state.js';
import type { FileGroup } from '../../src/model/file-groups.js';
import { PickedKind, type Picked } from '../../src/model/paths.js';
import { reviewOf, type Review } from '../../src/model/review.js';
import { standInForAnimations } from '../helpers/animations.js';
import { found } from '../helpers/found.js';
import { codeAt, linked } from '../helpers/made-up-change.js';
import { inPanel, isOpen, movingMap, press, tool, viewNow } from '../helpers/map-page.js';
import {
  boxOnMap,
  buttonOf,
  cardOnMap,
  fileOnMap,
  openOnly,
  showOpenBoxes,
} from '../helpers/open-boxes-page.js';
import { SOURCES, boxOf, codeOf, fileOf, type BoxName } from '../helpers/opened-boxes.js';
import { textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { ReaderWish, readerWishes } from '../helpers/reader-wishes.js';
import { fullStep, modified, packageOf, removed, story } from '../helpers/review-package.js';
import { changeMap } from '../helpers/section-page.js';
import { walkthroughOfFixture } from '../helpers/fixtures.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

const { boxTitle, openedFile } = SHARED_PARTS;

const NAMES: readonly BoxName[] = ['abch', 'dei', 'fg'];
const NONE: readonly FileGroup[] = [];
const FRAME = 1;
const BUTTON = 28;
const READABLE_ZOOM = 0.6;
/** Far less than can be seen. */
const DIGITS = 6;

const titleOf = (name: BoxName): HTMLElement =>
  found(boxOnMap(name).querySelector<HTMLElement>(boxTitle) ?? undefined);

const openNow = (): BoxName[] =>
  NAMES.filter((name) => buttonOf(name).getAttribute('aria-label')?.startsWith('Close ') === true);

const signs = (): (string | undefined)[] =>
  NAMES.map((name) => buttonOf(name).querySelector<SVGElement>('[data-sign]')?.dataset.sign);

const placesNow = (): Record<BoxName, string> =>
  Object.fromEntries(NAMES.map((name) => [name, boxOnMap(name).style.cssText])) as Record<
    BoxName,
    string
  >;

interface OnScreen {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Of something that stands directly in a box, or of the box. */
function onScreen(name: BoxName, inside?: HTMLElement, size = BUTTON): OnScreen {
  const { x, y, zoom } = viewNow();
  const [boxLeft, boxTop] = [boxOnMap(name), inside].map((part) => ({
    left: Number.parseFloat(part?.style.left ?? '0') + (part === inside ? FRAME : 0),
    top: Number.parseFloat(part?.style.top ?? '0') + (part === inside ? FRAME : 0),
  })) as [{ left: number; top: number }, { left: number; top: number }];
  const left = x + (boxLeft.left + boxTop.left) * zoom;
  const top = y + (boxLeft.top + boxTop.top) * zoom;

  return { left, top, right: left + size * zoom, bottom: top + size * zoom };
}

const buttonPlace = (name: BoxName): OnScreen => onScreen(name, buttonOf(name));

/** The size of the map's window in these tests. */
const WINDOW = 500;

const isButtonInSight = (name: BoxName): boolean => {
  const { left, top, right, bottom } = buttonPlace(name);

  return right > 0 && bottom > 0 && left < WINDOW && top < WINDOW;
};

const isNameInSight = (name: BoxName): boolean => {
  const { left, top } = onScreen(name);
  const { zoom } = viewNow();
  const right = left + boxNameWidth(boxOf(name)) * zoom;
  const bottom = top + titleStripHeight(boxOf(name)) * zoom;

  return right > 0 && bottom > 0 && left < WINDOW && top < WINDOW;
};

function expectSamePlace(after: OnScreen, before: OnScreen): void {
  expect(after.left).toBeCloseTo(before.left, DIGITS);
  expect(after.top).toBeCloseTo(before.top, DIGITS);
}

function expectSameView(after: ReturnType<typeof viewNow>, before: typeof after): void {
  expect(after.x).toBeCloseTo(before.x, DIGITS);
  expect(after.y).toBeCloseTo(before.y, DIGITS);
  expect(after.zoom).toBe(before.zoom);
}

const pickNow = (picked: Picked): void => {
  changeMap((state) => pick(state, picked));
};

const moveMap = (key: string, times = 1): void => {
  for (let step = 0; step < times; step += 1) {
    fireEvent.keyDown(movingMap(), { key });
  }
};

const focusOn = (stop: HTMLElement): void => {
  act(() => {
    stop.focus();
  });
};

/** Says whether the page took the key, so that the browser doesn't press the button for it. */
const enter = (stop: HTMLElement, repeat = false): boolean => {
  const event = createEvent.keyDown(stop, { key: 'Enter', repeat });

  fireEvent(stop, event);

  return event.defaultPrevented;
};

const BOX_PICKED: Picked = { kind: PickedKind.group, group: boxOf('abch') };
const FILE_PICKED: Picked = { kind: PickedKind.file, file: fileOf('a') };
const CARD_PICKED: Picked = { kind: PickedKind.code, code: codeOf('a/pick') };

beforeEach(() => {
  readerWishes(ReaderWish.lessMotion);
  standInForAnimations();
});

afterEach(cleanup);

describe('the round button of a box', () => {
  it('opens its box and closes it, whatever the others are', () => {
    showOpenBoxes(NONE);

    expect(NAMES.map((name) => buttonOf(name).getAttribute('aria-label'))).toEqual([
      'Open pick',
      'Open used',
      'Open user',
    ]);
    expect(signs()).toEqual(['plus', 'plus', 'plus']);

    press(buttonOf('abch'));

    expect(openNow()).toEqual(['abch']);
    expect(signs()).toEqual(['minus', 'plus', 'plus']);
    expect(buttonOf('abch').getAttribute('aria-label')).toBe('Close pick');
    expect(movingMap().querySelectorAll(openedFile)).toHaveLength(4);

    press(buttonOf('dei'));
    press(buttonOf('abch'));

    expect(openNow()).toEqual(['dei']);
  });

  it('leaves the pick and the code panel as they are', () => {
    showOpenBoxes(NONE);
    pickNow(BOX_PICKED);
    press(buttonOf('dei'));

    expect(isOpen()).toBe(false);
    expect(boxOnMap('abch').dataset.isPicked).toBe('true');
    expect(boxOnMap('dei').dataset.isPicked).toBe('false');
  });

  it.each([
    ['nothing', undefined],
    ['a box', BOX_PICKED],
    ['a file', FILE_PICKED],
    ['a card', CARD_PICKED],
  ])(
    'leaves the title of its box exactly in its place with %s picked, at each zoom',
    (_, picked) => {
      showOpenBoxes(NONE);

      if (picked !== undefined) {
        pickNow(picked);
      }

      for (const key of [undefined, '0', '-']) {
        if (key !== undefined) {
          moveMap(key);
        }

        const { zoom } = viewNow();

        const shown = NAMES.filter(isNameInSight);

        expect(shown).not.toEqual([]);

        for (const name of shown.flatMap((each) => [each, each])) {
          const before = onScreen(name);

          press(buttonOf(name));
          expectSamePlace(onScreen(name), before);
          expect(viewNow().zoom).toBe(zoom);
        }
      }
    },
  );

  it('leaves the title there as long as any of its name is in sight, and else stays there itself', () => {
    showOpenBoxes(NONE);

    let [byTitle, byPartOfName, byButton] = [0, 0, 0];

    const slides = ['ArrowRight', 'ArrowLeft'].flatMap((key) =>
      Array.from({ length: 12 }, () => key),
    );

    for (const key of ['0', '+', '+', '-', '-', '-', '-'].flatMap((zoom) => [zoom, ...slides])) {
      moveMap(key);

      for (const name of NAMES.filter(isButtonInSight)) {
        const placeNow = isNameInSight(name) ? onScreen : buttonPlace;
        const [before, view] = [placeNow(name), viewNow()];

        byTitle += placeNow === onScreen ? 1 : 0;
        byPartOfName += placeNow === onScreen && before.left < 0 ? 1 : 0;
        byButton += placeNow === buttonPlace ? 1 : 0;
        press(buttonOf(name));
        expect(openNow()).toEqual([name]);
        expectSamePlace(placeNow(name), before);
        expect(viewNow().zoom).toBe(view.zoom);
        press(buttonOf(name));
        expectSameView(viewNow(), view);
      }
    }

    expect(byTitle).toBeGreaterThan(20);
    expect(byPartOfName).toBeGreaterThan(1);
    expect(byButton).toBeGreaterThan(1);
  });

  it('keeps the closed box in sight when the map was moved away from its title', () => {
    showOpenBoxes([boxOf('abch')]);
    moveMap('0');

    while (isNameInSight('abch')) {
      moveMap('ArrowRight');
    }

    const before = buttonPlace('abch');

    expect(isButtonInSight('abch')).toBe(true);
    press(buttonOf('abch'));

    expect(openNow()).toEqual([]);
    expectSamePlace(buttonPlace('abch'), before);
  });

  it('keeps the focus when it leaves the window, and the map does not go after it', () => {
    showOpenBoxes(NONE);
    moveMap('0');

    while (onScreen('abch').left < WINDOW / 2) {
      moveMap('ArrowLeft');
    }

    const [before, view] = [onScreen('abch'), viewNow()];

    focusOn(buttonOf('abch'));
    press(buttonOf('abch'));

    expect(isButtonInSight('abch')).toBe(false);
    expect(document.activeElement).toBe(buttonOf('abch'));
    expectSamePlace(onScreen('abch'), before);

    press(buttonOf('abch'));

    expectSameView(viewNow(), view);
  });

  it('brings back the map from before when it closes the box', () => {
    showOpenBoxes(NONE);

    const [view, places] = [viewNow(), placesNow()];

    for (const name of NAMES) {
      press(buttonOf(name));
      expect(placesNow()).not.toEqual(places);
      press(buttonOf(name));
      expect(placesNow()).toEqual(places);
      expect(viewNow().x).toBeCloseTo(view.x, DIGITS);
      expect(viewNow().y).toBeCloseTo(view.y, DIGITS);
    }
  });

  it('keeps its boxes open with other cards and beside the code, and the pick in its place', () => {
    showOpenBoxes(NONE);
    press(buttonOf('abch'));
    press(cardOnMap('a/near'));
    expect(isOpen()).toBe(true);

    press(tool('Cards', 'Detailed'));
    press(inPanel('Close'));
    press(tool('Cards', 'Compact'));

    expect(openNow()).toEqual(['abch']);
    expect(cardOnMap('a/near').dataset.isPicked).toBe('true');
  });

  it('keeps them for the map after another one was shown', () => {
    showOpenBoxes(NONE);
    press(buttonOf('dei'));

    const [view, places] = [viewNow(), placesNow()];

    press(tool('Group', 'Boxes of files'));
    expect(screen.queryByRole('button', { name: 'Close used' })).toBeNull();
    changeMap((state) => ({ ...state, shown: MapKind.group }));

    expect(openNow()).toEqual(['dei']);
    expect(placesNow()).toEqual(places);
    expect(viewNow()).toEqual(view);
  });

  it('comes after the title of its box and before the files', () => {
    showOpenBoxes([boxOf('abch')]);

    for (const name of ['abch', 'dei'] as const) {
      const order = [...boxOnMap(name).querySelectorAll('button')];

      expect(order.slice(0, 2)).toEqual([titleOf(name), buttonOf(name)]);
    }
  });

  it.each([
    ['closed', []],
    ['open', [boxOf('abch')]],
  ])('is left by the arrow keys as the title of its box is, which is %s', (_, open) => {
    showOpenBoxes(open);

    for (const key of ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp']) {
      const [fromTitle, fromButton] = [titleOf('abch'), buttonOf('abch')].map((stop) => {
        focusOn(stop);
        fireEvent.keyDown(stop, { key });

        return document.activeElement === stop ? undefined : document.activeElement?.id;
      });

      expect(fromButton).toBe(fromTitle);
    }
  });
});

describe('Enter on what is picked', () => {
  /** As a browser has it for a focus that the page gives after a key. */
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
      return selector === ':focus-visible'
        ? this === document.activeElement
        : this.closest(selector) === this;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens and closes a box by its title, which stays in its place', () => {
    showOpenBoxes(NONE);
    focusOn(titleOf('abch'));

    expect(enter(titleOf('abch'))).toBe(false);
    expect(openNow()).toEqual([]);

    pickNow(BOX_PICKED);

    const [before, { zoom }] = [onScreen('abch'), viewNow()];

    for (const open of [['abch'], []]) {
      expect(enter(titleOf('abch'))).toBe(true);
      expect(openNow()).toEqual(open);
      expect(document.activeElement).toBe(titleOf('abch'));
      expectSamePlace(onScreen('abch'), before);
      expect(viewNow().zoom).toBe(zoom);
    }
  });

  it('keeps the title in its place when the button is out of sight', () => {
    showOpenBoxes([boxOf('abch')]);
    pickNow(BOX_PICKED);
    focusOn(titleOf('abch'));
    moveMap('0');

    while (buttonPlace('abch').left < 500) {
      moveMap('ArrowLeft');
    }

    const before = onScreen('abch');

    expect(before.left).toBeLessThan(500);
    enter(titleOf('abch'));

    expect(openNow()).toEqual([]);
    expectSamePlace(onScreen('abch'), before);
  });

  it('brings the title into sight at the same zoom when neither was', () => {
    showOpenBoxes(NONE);
    pickNow(BOX_PICKED);
    focusOn(titleOf('abch'));
    moveMap('-');
    moveMap('ArrowUp', 20);

    const { zoom } = viewNow();

    expect(zoom).toBeLessThan(READABLE_ZOOM);
    expect(onScreen('abch').top).toBeGreaterThan(500);
    enter(titleOf('abch'));

    expect(openNow()).toEqual(['abch']);
    expect(viewNow().zoom).toBe(zoom);
    expect(onScreen('abch').top).toBeLessThan(500);
    expect(document.activeElement).toBe(titleOf('abch'));
  });

  it('brings the name of the box into sight when only the middle of its title was', () => {
    showOpenBoxes([boxOf('abch')]);
    press(tool('Cards', 'Detailed'));
    pickNow(BOX_PICKED);
    focusOn(titleOf('abch'));
    moveMap('0');

    while (isNameInSight('abch')) {
      moveMap('ArrowRight');
    }

    const { zoom } = viewNow();

    expect(isButtonInSight('abch')).toBe(false);
    enter(titleOf('abch'));

    expect(openNow()).toEqual([]);
    expect(viewNow().zoom).toBe(zoom);
    expect(isNameInSight('abch')).toBe(true);
  });

  it.each([
    ['a press', FILE_PICKED],
    ['code of it that was opened otherwise', CARD_PICKED],
  ])('opens the box of a file that is picked by %s, whose title gets the focus', (_, picked) => {
    showOpenBoxes(NONE);
    pickNow(picked);
    focusOn(fileOnMap('a'));
    moveMap('-');

    const [before, { zoom }] = [onScreen('abch', fileOnMap('a')), viewNow()];

    expect(zoom).toBeLessThan(READABLE_ZOOM);
    expect(enter(fileOnMap('a'))).toBe(true);
    expect(openNow()).toEqual(['abch']);
    expect(document.activeElement).toBe(fileOnMap('a'));

    const frame = found(fileOnMap('a').closest<HTMLElement>(openedFile) ?? undefined);

    expectSamePlace(onScreen('abch', frame), before);
    expect(viewNow().zoom).toBe(zoom);
  });

  it('brings the title of such a file into sight at the same zoom when nothing of it was', () => {
    showOpenBoxes(NONE);
    pickNow(FILE_PICKED);
    focusOn(fileOnMap('a'));
    moveMap('-');
    moveMap('ArrowUp', 20);

    const { zoom } = viewNow();

    expect(zoom).toBeLessThan(READABLE_ZOOM);
    expect(isButtonInSight('abch')).toBe(false);
    enter(fileOnMap('a'));

    const { left, top } = onScreen(
      'abch',
      found(fileOnMap('a').closest<HTMLElement>(openedFile) ?? undefined),
    );

    expect(openNow()).toEqual(['abch']);
    expect(document.activeElement).toBe(fileOnMap('a'));
    expect(viewNow().zoom).toBe(zoom);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(WINDOW);
    expect(left).toBeGreaterThanOrEqual(0);
    expect(left).toBeLessThan(WINDOW);
  });

  it('keeps such a file in its place when the button is out of sight', () => {
    showOpenBoxes(NONE);
    pickNow({ kind: PickedKind.file, file: fileOf('d') });
    focusOn(fileOnMap('d'));
    moveMap('0');

    while (buttonPlace('dei').left < 500) {
      moveMap('ArrowLeft');
    }

    while (buttonPlace('dei').left >= 580) {
      moveMap('ArrowRight');
    }

    const before = onScreen('dei', fileOnMap('d'));

    expect(before.left).toBeLessThan(500);
    enter(fileOnMap('d'));

    const frame = found(fileOnMap('d').closest<HTMLElement>(openedFile) ?? undefined);

    expectSamePlace(onScreen('dei', frame), before);
  });

  it('keeps such a file in its place also when an edge of the map cuts it off', () => {
    showOpenBoxes(NONE);
    pickNow(FILE_PICKED);
    focusOn(fileOnMap('a'));

    const leftNow = (): number => onScreen('abch', fileOnMap('a')).left;

    while (leftNow() >= 0) {
      moveMap('ArrowRight');
    }

    const [before, { zoom }] = [onScreen('abch', fileOnMap('a')), viewNow()];

    expect(before.left + Number.parseFloat(fileOnMap('a').style.width) * zoom).toBeGreaterThan(0);
    enter(fileOnMap('a'));

    expect(openNow()).toEqual(['abch']);
    expect(document.activeElement).toBe(fileOnMap('a'));

    const frame = found(fileOnMap('a').closest<HTMLElement>(openedFile) ?? undefined);

    expectSamePlace(onScreen('abch', frame), before);
    expect(viewNow().zoom).toBe(zoom);
  });

  it('leaves the zoom as it is for a file whose lower edge alone is in sight', () => {
    showOpenBoxes(NONE);
    press(tool('Cards', 'Detailed'));
    pickNow({ kind: PickedKind.file, file: fileOf('h') });
    focusOn(fileOnMap('h'));

    moveMap('-', 4);
    moveMap('ArrowDown');

    const { zoom } = viewNow();
    const lowerEdge =
      onScreen('abch', fileOnMap('h')).top + Number.parseFloat(fileOnMap('h').style.height) * zoom;

    expect(zoom).toBeLessThan(READABLE_ZOOM);
    expect(lowerEdge).toBeGreaterThan(0);
    expect(lowerEdge).toBeLessThan(3);
    enter(fileOnMap('h'));

    const frame = found(fileOnMap('h').closest<HTMLElement>(openedFile) ?? undefined);

    expect(openNow()).toEqual(['abch']);
    expect(document.activeElement).toBe(fileOnMap('h'));
    expect(viewNow().zoom).toBe(zoom);
    expect(onScreen('abch', frame).top).toBeGreaterThanOrEqual(0);
    expect(onScreen('abch', frame).top).toBeLessThan(WINDOW);
  });

  it('brings the title of a file that is out of sight into it, also when the button is in sight', () => {
    showOpenBoxes(NONE);
    pickNow({ kind: PickedKind.file, file: fileOf('h') });
    focusOn(fileOnMap('h'));
    moveMap('ArrowUp', 5);

    const { zoom } = viewNow();

    expect(onScreen('abch', fileOnMap('h')).top).toBeGreaterThan(WINDOW);
    expect(isButtonInSight('abch')).toBe(true);
    enter(fileOnMap('h'));

    const frame = found(fileOnMap('h').closest<HTMLElement>(openedFile) ?? undefined);
    const { left, top } = onScreen('abch', frame);

    expect(openNow()).toEqual(['abch']);
    expect(document.activeElement).toBe(fileOnMap('h'));
    expect(viewNow().zoom).toBe(zoom);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(WINDOW);
    expect(left).toBeGreaterThanOrEqual(0);
    expect(left).toBeLessThan(WINDOW);
  });

  it('is a press like any other on a file that is open, is not picked, or ends a picked line', () => {
    showOpenBoxes([boxOf('abch')]);
    pickNow(FILE_PICKED);
    focusOn(fileOnMap('a'));

    expect(enter(fileOnMap('a'))).toBe(false);
    expect(enter(fileOnMap('d'))).toBe(false);

    const [line] = SOURCES.groupedFiles.links;

    pickNow({ kind: PickedKind.groups, line: found(line) });

    expect(NAMES.map((name) => enter(titleOf(name)))).toEqual([false, false, false]);
    expect(enter(fileOnMap('d'))).toBe(false);
    expect(openNow()).toEqual(['abch']);
  });

  it('is taken once while it is held', () => {
    showOpenBoxes(NONE);
    pickNow(FILE_PICKED);
    focusOn(fileOnMap('a'));
    enter(fileOnMap('a'));

    expect(enter(fileOnMap('a'), true)).toBe(true);

    pickNow(BOX_PICKED);

    expect(enter(titleOf('abch'), true)).toBe(true);
    expect(openNow()).toEqual(['abch']);
  });
});

describe('what explains the map once a box is open', () => {
  const legend = (): HTMLElement => screen.getByRole('region', { name: 'What the marks mean' });
  const marks = (): string[] => within(legend()).getAllByRole('listitem').map(textOf);
  const mainText = (): string => textOf(screen.getByRole('main'));
  const OPEN_HINT =
    'Pick a box, a file or a card to see what references it, and what it references. Pick a file or a card to read its code.';
  const LINES = 'A line shows which box or file references which.';
  const OF_CARDS = ['On a card: this code has a warning', 'old Code that was removed'];

  /** A card with a warning, and a removed one in the same file. */
  const withMarks = (): Review =>
    reviewOf(
      packageOf({
        stories: [
          story(
            modified(codeAt('a/one')),
            fullStep(removed(codeAt('a/gone')), 1),
            fullStep(modified(codeAt('b/two')), 1),
          ),
        ],
        facts: [{ kind: FactKind.callersNotUpdated, symbol: codeAt('a/one') }],
        edgeUses: linked('a/one > b/two'),
      }),
    );

  it('names the marks of cards, and only while there are any', () => {
    const review = withMarks();

    showOpenBoxes(review.groupedFiles.groups, review);

    expect(marks()).toEqual(expect.arrayContaining(OF_CARDS));

    press(tool('Cards', 'Detailed'));

    expect(marks()).toContain(
      '+3 −1 The lines added and removed in the file, or in the code of the card',
    );
    expect(textOf(legend())).toContain('“Referenced by” on a card counts the cards on the map');

    openOnly();

    expect(marks().filter((mark) => OF_CARDS.includes(mark))).toEqual([]);
    expect(marks()).toContain('+3 −1 The lines added and removed in the file');
    expect(textOf(legend())).not.toContain('“Referenced by”');
  });

  it('names the unchanged code on the way, which has a card of its own', () => {
    const review = reviewOf(packageOf(walkthroughOfFixture('chain-through-unchanged')));
    const words = 'Unchanged code on the way';

    showOpenBoxes(review.groupedFiles.groups, review);

    expect(marks()).toContain(words);

    openOnly();

    expect(marks()).not.toContain(words);
  });

  it('says how to open a box, also while all are closed', () => {
    showOpenBoxes(NONE);

    const help = document.getElementById(movingMap().getAttribute('aria-describedby') ?? '');

    expect(textOf(found(help ?? undefined))).toMatch(
      /Press the round button \+ on a box to see its cards, and − to close it\. On the keyboard, Enter does the same on a box that is picked\.$/u,
    );
  });

  it('names files and cards above the map', () => {
    showOpenBoxes(NONE);

    expect(mainText()).not.toContain(OPEN_HINT);
    expect(mainText()).toContain('A line shows which box references which.');

    press(buttonOf('fg'));

    expect(mainText()).toContain(`${OPEN_HINT} ${LINES}`);

    press(buttonOf('fg'));

    expect(mainText()).not.toContain(OPEN_HINT);
  });

  it('tells of lines there also when they are only between files', () => {
    const review = reviewOf(
      packageOf({
        stories: [story(modified(codeAt('a/one')), fullStep(modified(codeAt('b/two')), 1))],
        edgeUses: linked('a/one > b/two'),
      }),
    );

    showOpenBoxes(review.groupedFiles.groups, review);

    expect(mainText()).toContain(`${OPEN_HINT} ${LINES}`);

    openOnly();

    expect(mainText()).not.toContain('A line shows');
  });
});
