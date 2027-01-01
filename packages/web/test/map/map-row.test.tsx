import type { ReviewPackage } from '@diffthread/core/types';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MapKind, STATUS_ID } from '../../src/map/map-state.js';
import { toggleReviewed } from '../../src/model/reviewed.js';
import { standInForAnimations } from '../helpers/animations.js';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { found } from '../helpers/found.js';
import {
  goToFolders,
  inPanel,
  isOpen,
  mapNow,
  movingMap,
  openView,
  panel,
  press,
  pressLine,
  showMap,
  showStories,
  status,
  stopNamed,
  tabTo,
  tool,
  viewButton,
} from '../helpers/map-page.js';
import { cardNamed, showOpenBoxes } from '../helpers/open-boxes-page.js';
import { REVIEW } from '../helpers/opened-boxes.js';
import { nameOfButton, textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { ReaderWish, readerWishes } from '../helpers/reader-wishes.js';
import { changeMarks } from '../helpers/section-page.js';
import { smallChange } from '../helpers/small-change.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

beforeEach(() => {
  readerWishes();
  standInForAnimations();
});

afterEach(cleanup);

const showBoxes = (reviewPackage: ReviewPackage = aroundAPick()): void => {
  showMap(reviewPackage);
};

const row = (): HTMLElement =>
  found(document.querySelector<HTMLElement>(SHARED_PARTS.mapRow) ?? undefined);
const heading = (): HTMLElement => screen.getByRole('heading', { level: 1 });
const isHeadingSeen = (): boolean => heading().closest('.visually-hidden') === null;
const namesInRow = (): string[] => within(row()).getAllByRole('button').map(nameOfButton);

/** What is seen of the pick, without what only a screen reader gets. */
const seen = (): string => {
  const copy = row().cloneNode(true) as HTMLElement;

  copy
    .querySelectorAll('.visually-hidden, [hidden], button, [role="progressbar"] ~ *')
    .forEach((part) => {
      part.remove();
    });

  return textOf(copy);
};

const counts = (): string[] =>
  [...row().querySelectorAll<HTMLElement>(SHARED_PARTS.pickCount)].map(
    (count) =>
      `${count.querySelector('svg')?.getAttribute('data-icon') ?? 'none'} ${textOf(count)}`,
  );
const isViewOpen = (): boolean => viewButton().getAttribute('aria-expanded') === 'true';
const bar = (): HTMLElement => within(row()).getByRole('progressbar', { name: 'Reviewed' });
const shimmer = (): HTMLElement => within(openView()).getByRole('switch', { name: 'Shimmer' });
const isPressed = (button: HTMLElement): boolean => button.getAttribute('aria-pressed') === 'true';
const escape = (): boolean =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

describe('the row above the map', () => {
  it('has all its tools in the order of the page, and nothing else stands above the map', () => {
    showBoxes();

    expect(namesInRow()).toEqual([
      'Previous',
      'Start',
      'Next, without a mark',
      'View',
      'Code panel',
    ]);

    press(stopNamed(/^Group p1, /u));

    expect(namesInRow()).toEqual([
      'Previous',
      'Start',
      'Next, without a mark',
      'Clear',
      'View',
      'Code panel',
    ]);
    expect(row().nextElementSibling?.contains(movingMap())).toBe(true);
    expect(row().previousElementSibling?.contains(heading())).toBe(true);
  });

  it('says beside each button with only an icon what it does, for the keyboard', () => {
    showBoxes();
    press(stopNamed(/^Group p1, /u));

    const withIcon = within(row())
      .getAllByRole('button')
      .filter((button) => textOf(button) === '');

    expect(withIcon.map(nameOfButton)).toEqual([
      'Previous',
      'Next, without a mark',
      'Clear',
      'Code panel',
    ]);

    for (const button of withIcon) {
      tabTo(button);

      expect(textOf(found(document.querySelector(SHARED_PARTS.tooltip) ?? undefined))).toContain(
        nameOfButton(button),
      );
    }
  });

  it('has the heading of the section for a screen reader, which points at what is picked', () => {
    showBoxes();

    expect(textOf(heading())).toBe('Map of the change');
    expect(isHeadingSeen()).toBe(false);
    expect(heading().getAttribute('aria-describedby')).toBe(STATUS_ID);

    press(stopNamed(/^Group p1, /u));

    expect(document.getElementById(STATUS_ID)).toBe(screen.getByRole('status'));
    expect(status()).toMatch(/^p1: referenced by 3, references at least 5\. /u);

    goToFolders();

    expect(isHeadingSeen()).toBe(true);
  });

  it('says that nothing is selected, and lets go of the pick with its cross', () => {
    showBoxes();

    expect(seen()).toBe('Nothing selected');
    expect(status()).toBe('');

    press(stopNamed(/^Group p1, /u));

    expect(seen()).toBe('p1 3 5+');

    const cross = screen.getByRole('button', { name: 'Clear' });

    cross.focus();
    press(cross);

    expect(seen()).toBe('Nothing selected');
    expect(document.activeElement).toBe(movingMap());
  });

  it('has the name and both numbers of a box, a file and a card', () => {
    showBoxes();
    press(stopNamed(/^Group p1, /u));

    expect(counts()).toEqual(['in 3', 'out 5+']);

    press(stopNamed(/^src\/n\.ts, /u));

    expect(seen()).toBe('n.ts 0 0');
    expect(counts()).toEqual(['in 0', 'out 0']);

    press(stopNamed(/^src\/u\.ts, /u));
    press(inPanel('Next, without a mark'));

    expect(seen()).toMatch(/^u2 /u);
    expect(counts()).toHaveLength(2);
  });

  it('hides the two numbers from a screen reader, which has them in words', () => {
    showBoxes();
    press(stopNamed(/^Group p1, /u));

    const both = [...row().querySelectorAll(SHARED_PARTS.pickCount)];

    expect(both.every((count) => count.closest('[aria-hidden="true"]') !== null)).toBe(true);
  });

  it('has the name and numbers of unchanged code', () => {
    showBoxes(smallChange());
    press(stopNamed(/^src\/clock\.ts,/u));
    press(inPanel(/^now/u));

    expect(seen()).toMatch(/^now \d+\+? \d+\+?$/u);
  });

  it('has the two names of a line and its number of links, and the words of a link, without a count', () => {
    showBoxes();

    const line = [...movingMap().querySelectorAll('.pressable-line')].findIndex((_, index) => {
      pressLine(index);

      return status().endsWith(', 5 links');
    });

    expect(line).toBeGreaterThanOrEqual(0);
    expect(seen()).toBe('b3 and p1, 5 links');
    expect(counts()).toEqual([]);

    press(inPanel(/p1 references b3/u));

    expect(seen()).toBe('p1 references b3');
    expect(counts()).toEqual([]);
  });

  it('has all of a name that can be cut off, for the mouse', () => {
    showBoxes();
    press(stopNamed(/^src\/p\.ts, /u));

    expect(within(row()).getByTitle('src/p.ts')).toBeDefined();
  });
});

describe('the progress in the row above the map', () => {
  it('counts the marks from the start, with a bar, and isn’t read out at each one', () => {
    showOpenBoxes([]);

    const all = REVIEW.pieceCount;

    expect(bar().getAttribute('aria-valuetext')).toBe(`0 of ${String(all)}`);
    expect(bar().getAttribute('aria-valuemax')).toBe(String(all));

    changeMarks((reviewed) => toggleReviewed(reviewed, found(cardNamed('a/pick').node.code.piece)));

    expect(bar().getAttribute('aria-valuenow')).toBe('1');
    expect(textOf(row())).toContain(`1 of ${String(all)}`);
    expect(bar().querySelector<HTMLElement>('div')?.style.width).toBe(
      `${String((100 * 1) / all)}%`,
    );
    expect(bar().closest('[role="status"], [aria-live]')).toBeNull();
  });
});

describe('“View”', () => {
  it('has the cards, the theme and the shimmer, with what is shown on', () => {
    showBoxes();

    expect(isViewOpen()).toBe(false);
    expect(screen.queryByRole('switch')).toBeNull();

    const choices = within(openView()).getAllByRole('button');

    expect(isViewOpen()).toBe(true);
    expect(choices.map(textOf)).toEqual(['Compact', 'Detailed', 'System', 'Light', 'Dark']);
    expect(choices.filter(isPressed).map(textOf)).toEqual(['Compact', 'System']);
    expect(shimmer().getAttribute('aria-checked')).toBe('true');
  });

  it('changes the cards and the shimmer, and stays open', () => {
    showBoxes();
    press(tool('Cards', 'Detailed'));

    expect(isViewOpen()).toBe(true);

    press(shimmer());

    expect(isViewOpen()).toBe(true);
    expect([isPressed(tool('Cards', 'Compact')), isPressed(tool('Cards', 'Detailed'))]).toEqual([
      false,
      true,
    ]);
    expect(shimmer().getAttribute('aria-checked')).toBe('false');
  });

  it('gives the page the theme that is chosen, and with “System” that of the system again', () => {
    showBoxes();

    const themeOfPage = (): string | undefined => document.documentElement.dataset.theme;

    expect(themeOfPage()).toBeUndefined();

    for (const [name, theme] of [
      ['Dark', 'dark'],
      ['Dark', 'dark'],
      ['Light', 'light'],
      ['System', undefined],
    ] as const) {
      press(tool('Theme', name));

      expect(isViewOpen()).toBe(true);
      expect(themeOfPage()).toBe(theme);
      expect(within(openView()).getAllByRole('button').filter(isPressed).map(textOf)).toEqual([
        'Compact',
        name,
      ]);
    }
  });

  it('leaves everything as it is for a choice that is on', () => {
    showBoxes();

    press(tool('Cards', 'Compact'));

    expect(isViewOpen()).toBe(true);
    expect(isPressed(tool('Cards', 'Compact'))).toBe(true);
  });

  it.each([ReaderWish.lessMotion, ReaderWish.highContrast])(
    'has no shimmer for a reader with %s',
    (wish) => {
      readerWishes(wish);
      showBoxes();

      expect(within(openView()).queryByRole('switch')).toBeNull();
    },
  );

  it('has no theme for a reader with high contrast colors, who has those of the system', () => {
    readerWishes(ReaderWish.highContrast);
    showBoxes();

    expect(within(openView()).queryByRole('group', { name: 'Theme' })).toBeNull();
  });

  it('has the focus after “Back to Files” on the map by story, and is closed', () => {
    showStories(aroundAPick());

    const back = screen.getByRole('button', { name: 'Back to Files' });

    expect(screen.queryByRole('button', { name: 'View' })).toBeNull();
    expect(screen.queryByRole('button', { name: /folder|stories/iu })).toBeNull();

    tabTo(back);
    press(back);

    expect(mapNow()).toBe(MapKind.group);
    expect(document.activeElement).toBe(viewButton());
    expect(isViewOpen()).toBe(false);
  });

  it('closes with Escape, and only then the code and the pick', () => {
    showBoxes();
    press(stopNamed(/^src\/p\.ts, /u));
    tabTo(within(openView()).getByRole('button', { name: 'Detailed' }));
    escape();

    expect(isViewOpen()).toBe(false);
    expect(document.activeElement).toBe(viewButton());
    expect([isOpen(), status()]).toEqual([true, expect.stringMatching(/^p\.ts: /u)]);
  });

  it('closes with “View” itself, which keeps the focus', () => {
    showBoxes();
    openView();
    tabTo(viewButton());
    press(viewButton());

    expect(isViewOpen()).toBe(false);
    expect(document.activeElement).toBe(viewButton());
  });

  it('closes when the focus goes elsewhere, and not within it', () => {
    showBoxes();

    const view = openView();

    tabTo(within(view).getByRole('button', { name: 'Compact' }));
    tabTo(within(view).getByRole('switch'));

    expect(isViewOpen()).toBe(true);

    tabTo(screen.getByRole('button', { name: 'Code panel' }));

    expect(isViewOpen()).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Code panel' }));
  });

  it('closes with a press outside it, which does what it does, and not with one inside', () => {
    showBoxes();

    const view = openView();

    fireEvent.pointerDown(view);

    expect(isViewOpen()).toBe(true);

    const file = stopNamed(/^src\/p\.ts, /u);

    tabTo(within(view).getByRole('button', { name: 'Compact' }));
    fireEvent.pointerDown(file);

    expect(isViewOpen()).toBe(false);
    expect(document.activeElement).toBe(viewButton());

    press(file);

    expect(status()).toMatch(/^p\.ts: /u);
    expect(textOf(panel())).toContain('p1');
  });

  it('is closed after a visit to full screen', () => {
    showBoxes();
    press(stopNamed(/^src\/p\.ts, /u));
    openView();
    press(inPanel('Full screen'));

    expect(screen.queryByRole('button', { name: 'View' })).toBeNull();

    press(inPanel('Back to the map'));

    expect(isViewOpen()).toBe(false);
  });
});

describe('the older maps', () => {
  it('have their own buttons and not the row', () => {
    showBoxes();
    press(stopNamed(/^Group p1, /u));
    goToFolders();

    expect(document.querySelector(SHARED_PARTS.mapRow)).toBeNull();
    expect(mapNow()).toBe(MapKind.folder);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
