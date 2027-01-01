import { act, cleanup, createEvent, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pick } from '../../src/map/map-state.js';
import { PickedKind } from '../../src/model/paths.js';
import { isReviewed, toggleReviewed, type Reviewed } from '../../src/model/reviewed.js';
import type { Piece } from '../../src/model/stories.js';
import { found } from '../helpers/found.js';
import {
  boxesOnMap,
  circleButtons,
  inPanel,
  isOpen,
  panel,
  press,
  showStories,
  status,
  stopNamed,
  tabTo,
} from '../helpers/map-page.js';
import { cardNamed, showOpenBoxes } from '../helpers/open-boxes-page.js';
import { REVIEW, boxOf, fileOf, nameOf } from '../helpers/opened-boxes.js';
import { nameOfButton, textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { changeMap, changeMarks } from '../helpers/section-page.js';
import { smallChange } from '../helpers/small-change.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

afterEach(cleanup);

const Place = { row: 'above the map', panel: 'in the panel' } as const;

type Place = (typeof Place)[keyof typeof Place];

const PLACES = Object.values(Place);

const GOING_ON = 'Go through the change';

/** The buttons to go on with, at one of their two places. */
const goingOn = (place: Place): HTMLElement =>
  found(
    screen
      .getAllByRole('group', { name: GOING_ON })
      .find((each) => (each.closest(SHARED_PARTS.panelBar) !== null) === (place === Place.panel)),
  );

const buttons = (place: Place): HTMLElement[] => within(goingOn(place)).getAllByRole('button');
const back = (place: Place): HTMLElement => found(buttons(place)[0]);
const main = (place: Place): HTMLElement => found(buttons(place)[1]);
const arrow = (place: Place): HTMLElement => found(buttons(place)[2]);

const NEXT_AND_MARK = 'Next, and mark as reviewed';

const panelBar = (): HTMLElement =>
  found(panel().querySelector<HTMLElement>(SHARED_PARTS.panelBar) ?? undefined);

const title = (): string => textOf(within(panel()).getByRole('heading', { level: 2 }));

const allMarks = (): Reviewed => {
  let marks: Reviewed = new Set();

  changeMarks((reviewed) => {
    marks = reviewed;

    return reviewed;
  });

  return marks;
};

const pieceOf = (name: string): Piece => found(cardNamed(name).node.code.piece);

const marked = (): string[] => {
  const marks = allMarks();

  return REVIEW.cards.filter(({ node }) => isReviewed(node.code, marks)).map(nameOf);
};

const markAllBut = (...left: readonly string[]): void => {
  changeMarks(
    () =>
      new Set(
        REVIEW.cards
          .map(nameOf)
          .filter((name) => !left.includes(name))
          .map(pieceOf),
      ),
  );
};

const pickCard = (name: string): void => {
  changeMap((state) => pick(state, { kind: PickedKind.code, code: cardNamed(name).node.code }));
};

const pickedName = (): string => status().split(':')[0] ?? '';

const openPanel = (): void => {
  press(screen.getByRole('button', { name: 'Code panel' }));
};

const showClosed = (): void => {
  showOpenBoxes([]);
};

/** With the code of the picked card open when the buttons of the panel are the ones to press. */
const showAt = (place: Place, name: string): void => {
  showClosed();

  if (place === Place.panel) {
    openPanel();
  }

  pickCard(name);
};

describe.each(PLACES)('the button to go on with, %s', (place) => {
  it('marks the picked card and picks the next one that is left', () => {
    showAt(place, 'a/near');
    changeMarks(() => new Set([pieceOf('a/far')]));

    expect(nameOfButton(main(place))).toBe(NEXT_AND_MARK);

    press(main(place));

    expect(marked()).toEqual(['a/near', 'a/far']);
    expect(pickedName()).toBe('none');
  });

  it('goes on from the first after the last', () => {
    showAt(place, 'g/one');
    markAllBut('a/pick', 'g/one');
    press(main(place));

    expect(marked()).toHaveLength(REVIEW.cards.length - 1);
    expect(pickedName()).toBe('pick');
  });

  it('leaves the mark of a card that has one', () => {
    showAt(place, 'a/near');
    changeMarks(() => new Set([pieceOf('a/near')]));

    expect(nameOfButton(main(place))).toBe(NEXT_AND_MARK);

    press(main(place));

    expect(marked()).toEqual(['a/near']);
    expect(pickedName()).toBe('far');
  });

  it('goes to the card after or before with its arrows, round at both ends, and marks nothing', () => {
    showAt(place, 'g/one');
    markAllBut();

    const before = marked();

    press(arrow(place));

    expect(pickedName()).toBe('pick');

    press(back(place));

    expect(pickedName()).toBe('one');

    press(back(place));

    expect(marked()).toEqual(before);
    expect(buttons(place).map(nameOfButton)).toEqual([
      'Previous',
      'All reviewed',
      'Next, without a mark',
    ]);

    changeMarks(() => new Set());
    press(back(place));
    press(arrow(place));

    expect(marked()).toEqual([]);
  });

  it('says which card its arrows go to, in the tooltip and for a screen reader', () => {
    const saidOf = (button: HTMLElement): (string | undefined)[] => {
      tabTo(button);

      const tooltip = document.querySelector<HTMLElement>(SHARED_PARTS.tooltip);

      return [
        tooltip === null ? undefined : textOf(tooltip),
        document.getElementById(button.getAttribute('aria-describedby') ?? '')?.textContent ??
          undefined,
      ];
    };

    showAt(place, 'a/near');

    expect(saidOf(back(place))).toEqual(['Previous. pick', 'pick']);
    expect(saidOf(arrow(place))).toEqual(['Next, without a mark. far', 'far']);

    press(screen.getByRole('button', { name: 'Clear' }));

    if (place === Place.row) {
      expect(saidOf(back(place))).toEqual(['Previous', undefined]);
      expect(saidOf(arrow(place))).toEqual(['Next, without a mark. pick', 'pick']);
    }
  });

  it('keeps the focus through five presses, which go five cards on', () => {
    showAt(place, 'a/pick');

    act(() => {
      main(place).focus();
    });

    const button = main(place);

    for (const _ of [1, 2, 3, 4, 5]) {
      press(main(place));

      expect(document.activeElement).toBe(button);
    }

    expect(marked()).toEqual(['a/pick', 'a/near', 'a/far', 'a/none', 'b/user']);
    expect(pickedName()).toBe('far');
  });

  it('takes a double click, and a key that is held, for one press', () => {
    showAt(place, 'a/pick');
    fireEvent.click(main(place), { detail: 1 });
    fireEvent.click(main(place), { detail: 2 });

    expect(marked()).toEqual(['a/pick']);

    fireEvent.click(arrow(place), { detail: 1 });
    fireEvent.click(arrow(place), { detail: 2 });
    fireEvent.click(back(place), { detail: 2 });

    expect(pickedName()).toBe('far');

    for (const button of buttons(place)) {
      const first = createEvent.keyDown(button, { key: 'Enter' });
      const held = createEvent.keyDown(button, { key: 'Enter', repeat: true });

      fireEvent(button, first);
      fireEvent(button, held);

      expect([first.defaultPrevented, held.defaultPrevented]).toEqual([false, true]);
    }
  });

  it('goes on with each press of a quick series but the second', () => {
    const pressQuickly = (button: HTMLElement): void => {
      for (const detail of [1, 2, 3, 4]) {
        fireEvent.click(button, { detail });
      }
    };

    showAt(place, 'a/pick');
    pressQuickly(main(place));

    expect(marked()).toEqual(['a/pick', 'a/near', 'a/far']);
    expect(pickedName()).toBe('none');

    pressQuickly(back(place));

    expect(pickedName()).toBe('pick');

    pressQuickly(arrow(place));

    expect(pickedName()).toBe('none');
    expect(marked()).toEqual(['a/pick', 'a/near', 'a/far']);
  });

  it('starts at the first card that is left, when nothing is picked and no code is open', () => {
    showAt(place, 'a/near');
    press(screen.getByRole('button', { name: 'Clear' }));
    changeMarks(() => new Set([pieceOf('a/pick')]));

    expect(nameOfButton(main(place))).toBe('Start');
    expect(back(place).getAttribute('aria-disabled')).toBe('true');

    press(back(place));

    expect(pickedName()).toBe('');

    press(main(place));

    expect(pickedName()).toBe('near');
    expect(marked()).toEqual(['a/pick']);
    expect(back(place).getAttribute('aria-disabled')).toBeNull();
  });

  it('opens the code of the card that it starts at, and keeps the focus', () => {
    showAt(place, 'a/near');
    press(screen.getByRole('button', { name: 'Clear' }));

    const button = main(place);

    tabTo(button);
    press(button);

    expect(title()).toBe('pick');
    expect(document.activeElement).toBe(button);
  });

  it('starts in the box or the file that is picked, while that has a card left', () => {
    showAt(place, 'a/near');
    changeMap((state) => pick(state, { kind: PickedKind.group, group: boxOf('dei') }));

    expect(nameOfButton(main(place))).toBe('Start');

    press(main(place));

    expect(pickedName()).toBe('used');

    changeMap((state) => pick(state, { kind: PickedKind.group, group: boxOf('fg') }));
    press(arrow(place));

    expect(pickedName()).toBe('user');

    markAllBut('c/far');
    changeMap((state) => pick(state, { kind: PickedKind.group, group: boxOf('dei') }));
    press(main(place));

    expect(pickedName()).toBe('far');
  });

  it('leaves the pick when the last one is marked, and goes on again when a mark is taken away', () => {
    showAt(place, 'b/user');
    markAllBut('b/user');
    press(main(place));

    expect(pickedName()).toBe('user');
    expect(nameOfButton(main(place))).toBe('All reviewed');
    expect(main(place).getAttribute('aria-disabled')).toBe('true');

    press(main(place));

    expect(marked()).toHaveLength(REVIEW.cards.length);

    changeMarks((reviewed) => toggleReviewed(reviewed, pieceOf('e/below')));

    expect(nameOfButton(main(place))).toBe(NEXT_AND_MARK);

    press(main(place));

    expect(pickedName()).toBe('below');
  });

  it('opens and closes no box, and no file moves', () => {
    showAt(place, 'a/pick');

    const { group, file, square } = SHARED_PARTS;
    const places = (): unknown => [group, file, square].map(boxesOnMap);
    const before = places();

    press(main(place));
    press(arrow(place));

    expect(places()).toEqual(before);
  });
});

describe('going on beside the code', () => {
  it('leaves a panel closed that the reviewer closed after the start', () => {
    showClosed();
    press(main(Place.row));
    press(inPanel('Close'));
    press(main(Place.row));

    expect(marked()).toEqual(['a/pick']);
    expect(pickedName()).toBe('near');
    expect(isOpen()).toBe(false);
  });

  it('leaves a closed panel closed', () => {
    showAt(Place.row, 'a/pick');
    press(main(Place.row));
    press(arrow(Place.row));

    expect(isOpen()).toBe(false);
  });

  it.each(PLACES)('opens the code of the next card in an open panel, %s', (place) => {
    showAt(Place.panel, 'a/pick');
    press(main(place));

    expect(title()).toBe('near');

    press(arrow(place));

    expect(title()).toBe('far');
    expect(pickedName()).toBe('far');
  });

  it.each(PLACES)(
    'starts in the file that is picked while the reading order is open, %s',
    (place) => {
      showClosed();
      openPanel();
      changeMap((state) => pick(state, { kind: PickedKind.file, file: fileOf('e') }));

      expect(nameOfButton(main(place))).toBe('Start');

      press(main(place));

      expect(title()).toBe('below');
    },
  );

  it('says the same at both places, whatever is picked and open', () => {
    const both = (): string[] =>
      PLACES.map((place) => buttons(place).map(nameOfButton).join(' | '));

    showAt(Place.panel, 'a/near');

    expect(both()[0]).toBe(both()[1]);
    expect(both()[0]).toContain(NEXT_AND_MARK);

    press(main(Place.panel));
    changeMap((state) => pick(state, { kind: PickedKind.group, group: boxOf('dei') }));

    expect(title()).toBe('far');
    expect(both()[0]).toBe(both()[1]);
    expect(both()[0]).toContain('Start');
  });

  it.each([
    ['unchanged code', () => stopNamed(/^now, unchanged/), 'tick'],
    ['a circle', () => found(circleButtons()[0]), 'refund'],
    ['a link', () => inPanel('line 3: pay references log'), 'log'],
  ])('has no tick for %s, and marks nothing then', (_, opener, next) => {
    showStories(smallChange());
    press(stopNamed(/^pay, Callers/));
    press(opener());

    expect(nameOfButton(main(Place.panel))).toBe('Next');
    expect(main(Place.panel).querySelector('[data-icon="tick"]')).toBeNull();

    press(main(Place.panel));

    expect(title()).toBe(next);
    expect(allMarks().size).toBe(0);
    expect(nameOfButton(main(Place.panel))).toBe(NEXT_AND_MARK);
    expect(main(Place.panel).querySelector('[data-icon="tick"]')).not.toBeNull();
  });

  it('goes to the cards beside unchanged code with its arrows', () => {
    showStories(smallChange());
    press(stopNamed(/^now, unchanged/));
    press(back(Place.panel));

    expect(title()).toBe('log');

    press(arrow(Place.panel));

    expect(title()).toBe('now');
  });

  it('goes on from the last code with a card, and from what “Back” leads to', () => {
    showStories(smallChange());
    press(stopNamed(/^log,/));
    press(stopNamed(/^pay, Callers/));
    press(inPanel('main'));

    expect(title()).toBe('main');

    press(arrow(Place.panel));

    expect(title()).toBe('log');

    press(inPanel('now'));

    expect(title()).toBe('now');

    press(inPanel('Back to log'));

    expect(title()).toBe('log');

    press(arrow(Place.panel));

    expect(title()).toBe('now');
  });

  it('goes on in full screen, says there which code is open, and the map is there after it', () => {
    showAt(Place.panel, 'a/pick');
    press(main(Place.panel));
    press(inPanel('Full screen'));

    expect(status()).toBe('');

    act(() => {
      main(Place.panel).focus();
    });

    press(main(Place.panel));

    expect(title()).toBe('far');
    expect(status()).toBe('far');
    expect(document.activeElement).toBe(main(Place.panel));

    press(inPanel('Back to the map'));

    expect(pickedName()).toBe('far');
    expect(marked()).toEqual(['a/pick', 'a/near']);
  });

  it('says how many are left at the lower end of the panel', () => {
    showAt(Place.panel, 'a/pick');

    expect(textOf(panelBar())).toContain('14 left');

    press(main(Place.panel));

    expect(textOf(panelBar())).toContain('13 left');
    expect(panelBar().parentElement).toBe(panel());
  });

  it('goes on beside the map by story too', () => {
    showStories(smallChange());
    press(stopNamed(/^pay, Callers/));
    press(main(Place.panel));

    expect(title()).toBe('log');
    expect(stopNamed(/^log,/).getAttribute('aria-current')).toBe('true');
    expect(allMarks().size).toBe(1);
  });
});
