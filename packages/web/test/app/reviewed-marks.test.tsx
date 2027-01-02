import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { hostOf } from '../helpers/host.js';
import {
  boxesOnMap,
  circleButtons,
  goToStories,
  inPanel,
  movingMap,
  nextInPanel,
  panel,
  press,
  previousInPanel,
  stopNamed,
  stopNames,
  tool,
} from '../helpers/map-page.js';
import { goToSection, openMap, waitForMap } from '../helpers/map-of-app.js';
import { itemsOf, textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { smallChange } from '../helpers/small-change.js';

const MARK = 'Reviewed';
const NOTE = 'Marks last until this page is closed or loaded again.';
const SIGN = '✓';

afterEach(() => {
  cleanup();
});

async function showChange(): Promise<void> {
  await openMap(hostOf(smallChange()));
  goToStories();
}

async function goTo(link: string, title: string): Promise<void> {
  await goToSection(link, title);

  if (link === 'Map') {
    await waitForMap();
  }
}

function isMarked(): string | null {
  return inPanel(MARK).getAttribute('aria-pressed');
}

/** Opens a card and marks its code, or takes the mark away. */
function mark(card: string | RegExp): void {
  press(stopNamed(card));
  press(inPanel(MARK));
}

function countsOnMap(): string[] {
  return [...movingMap().querySelectorAll(SHARED_PARTS.reviewedCount)].map(textOf);
}

function cardsWithSign(): (string | null)[] {
  return [...movingMap().querySelectorAll(SHARED_PARTS.card)]
    .filter((card) => textOf(card).includes(SIGN))
    .map((card) => card.getAttribute('aria-label'));
}

const titleOfPanel = (): string => textOf(within(panel()).getByRole('heading', { level: 2 }));

function headOfPage(): string {
  return textOf(screen.getByRole('heading', { level: 1 }).parentElement ?? document.body);
}

describe('reviewed marks: in the code panel', () => {
  it('has a button that stays on, and takes the mark away when it is pressed again', async () => {
    await showChange();
    press(stopNamed(/^pay, Callers/));

    const note = document.getElementById(inPanel(MARK).getAttribute('aria-describedby') ?? '');

    expect(isMarked()).toBe('false');
    expect(note?.textContent).toBe(NOTE);
    expect(textOf(panel())).toContain('5 left');

    press(inPanel(MARK));

    expect(isMarked()).toBe('true');
    expect(note?.textContent).toBe(NOTE);
    expect(textOf(panel())).toContain('4 left');

    press(inPanel(MARK));

    expect(isMarked()).toBe('false');
    expect(note?.textContent).toBe(NOTE);
    expect(textOf(panel())).toContain('5 left');
  });

  it('keeps the mark after a double click', async () => {
    await showChange();
    press(stopNamed(/^pay, Callers/));

    fireEvent.click(inPanel(MARK), { detail: 1 });
    fireEvent.click(inPanel(MARK), { detail: 2 });

    expect(isMarked()).toBe('true');
  });

  it('marks only the piece that is open', async () => {
    await showChange();
    mark(/^pay, Callers/);
    press(nextInPanel());

    expect(titleOfPanel()).toBe('log');
    expect(isMarked()).toBe('false');

    press(previousInPanel());

    expect(titleOfPanel()).toBe('pay');
    expect(isMarked()).toBe('true');
  });

  it('is there for changed code only, not for unchanged code, a circle or the reading order', async () => {
    await showChange();

    const [circle = document.body] = circleButtons();
    const openers = [
      { opener: (): HTMLElement => stopNamed(/^now, unchanged/), shows: 'unchanged' },
      { opener: (): HTMLElement => circle, shows: 'It closes at' },
      { opener: (): HTMLElement => inPanel('Reading order'), shows: 'Pick a piece here' },
    ];

    for (const { opener, shows } of openers) {
      press(opener());

      expect(textOf(panel())).toContain(shows);
      expect(within(panel()).queryByRole('button', { name: MARK })).toBeNull();
      expect(textOf(panel())).not.toContain(NOTE);
    }
  });

  it('shows in the reading order, by a sign and in words', async () => {
    await showChange();
    mark(/^refund$/);
    press(inPanel('Reading order'));

    const rows = itemsOf(panel());

    expect(rows.filter((row) => row.includes(SIGN))).toEqual([
      `${SIGN} refund function, changed, reviewed +1 −1 1 line added, 1 removed`,
    ]);
    expect(rows.filter((row) => row.includes('reviewed'))).toHaveLength(1);
    expect(within(panel()).getByText(SIGN).getAttribute('aria-hidden')).toBe('true');
  });

  it('lasts in all sections, until the page is loaded again', async () => {
    await showChange();
    mark(/^pay, Callers/);
    await goTo('Overview', 'feat/order-refunds');
    await goTo('Map', 'Map of the change');

    expect(isMarked()).toBe('true');

    cleanup();
    await showChange();
    press(stopNamed(/^pay, Callers/));

    expect(isMarked()).toBe('false');
  });
});

describe('reviewed marks: on the map', () => {
  it('has a sign on the card and on its tags, and says it in their names', async () => {
    await showChange();
    mark(/^pay, Callers/);

    for (const mode of ['Compact', 'Detailed']) {
      press(tool('Cards', mode));

      expect(cardsWithSign()).toEqual([
        expect.stringMatching(/^pay, reviewed, /),
        expect.stringMatching(/^pay, reviewed, in story 1/),
      ]);
      expect(stopNames().filter((name) => name.includes('reviewed'))).toHaveLength(2);
    }

    press(inPanel(MARK));

    expect(cardsWithSign()).toEqual([]);
    expect(stopNames().filter((name) => name.includes('reviewed'))).toEqual([]);
  });

  it('says of each story how many of its pieces are reviewed, once there is a mark', async () => {
    await showChange();

    expect(countsOnMap()).toEqual([]);

    mark(/^pay, Callers/);
    mark(/^log,/);

    expect(countsOnMap()).toEqual(['2 of 3 reviewed', '0 of 2 reviewed']);

    press(tool('Stories', 'Close all'));

    expect(countsOnMap()).toEqual(['2 of 3 reviewed', '0 of 2 reviewed']);

    const about = stopNamed('Story 1: pay').getAttribute('aria-describedby') ?? '';

    expect(
      about.split(' ').map((id) => textOf(document.getElementById(id) ?? document.body)),
    ).toContain('2 of 3 reviewed');
  });

  it('moves and resizes nothing on the map', async () => {
    await showChange();
    press(stopNamed(/^pay, Callers/));

    const before = [SHARED_PARTS.box, SHARED_PARTS.card, SHARED_PARTS.pathButton].map(boxesOnMap);

    press(inPanel(MARK));

    expect([SHARED_PARTS.box, SHARED_PARTS.card, SHARED_PARTS.pathButton].map(boxesOnMap)).toEqual(
      before,
    );
  });

  it('says beside the title how much of the change is reviewed, but not in full screen', async () => {
    await showChange();

    expect(headOfPage()).toBe('Map of the change');

    mark(/^pay, Callers/);

    expect(headOfPage()).toBe('Map of the change 1 of 5 pieces of code reviewed');

    press(inPanel('Full screen'));

    expect(headOfPage()).toBe('Map of the change');
    expect(textOf(panel())).toContain('4 left');
  });

  it('explains the sign while there is one', async () => {
    await showChange();

    const legend = (): string =>
      textOf(screen.getByRole('region', { name: 'What the marks mean' }));

    expect(legend()).not.toContain('reviewed');

    mark(/^pay, Callers/);

    expect(legend()).toContain(`${SIGN} You marked this code as reviewed`);
  });
});

describe('reviewed marks: in the overview', () => {
  it('says it of the change and of each story, once there is a mark', async () => {
    await showChange();
    await goTo('Overview', 'feat/order-refunds');

    expect(textOf(screen.getByRole('main'))).not.toContain('reviewed');

    await goTo('Map', 'Map of the change');
    mark(/^refund$/);
    await goTo('Overview', 'feat/order-refunds');

    expect(textOf(screen.getByRole('main'))).toContain('1 of 5 pieces of code reviewed.');

    const stories = [...document.querySelectorAll('.story')].map(textOf);

    expect(stories.map((story) => /\d+ of \d+ reviewed\./.exec(story)?.[0])).toEqual([
      '0 of 3 reviewed.',
      '1 of 2 reviewed.',
    ]);
  });
});
