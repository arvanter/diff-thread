import type { ReviewPackage } from '@diffthread/core/types';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as linkedBoxes from '../../src/map/boxes/linked-boxes.js';
import { linkedFiles } from '../helpers/linked-files.js';
import {
  goToFiles,
  goToFolders,
  inPanel,
  isOpen,
  movingMap,
  panel,
  press,
  showMap,
  showStories,
  status,
  stopNamed,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { textOf } from '../helpers/page-text.js';
import { narrowWindow } from '../helpers/reader-wishes.js';
import { renamed } from '../helpers/renamed.js';
import { usedByMany } from '../helpers/used-by-many.js';

/** The numbers of the lines that find no free way, with compact and with detailed cards. */
const withoutWay: { compact: readonly number[]; detailed: readonly number[] } = {
  compact: [],
  detailed: [],
};

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));
vi.mock('../../src/map/boxes/linked-boxes.js', { spy: true });

const { placeLinkedBoxes: original } = await vi.importActual<typeof linkedBoxes>(
  '../../src/map/boxes/linked-boxes.js',
);

const SENTENCE =
  'These lines found no free way between the boxes, so they run straight, behind any box in their way.';

const threeBoxes = (): ReviewPackage =>
  linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1', 'a/a1 > c/c1', 'c/c2 > a/a1');

function showBoxes(reviewPackage = threeBoxes()): void {
  showMap(reviewPackage);
}

const BEHIND = /^[\d,]+ lines? behind boxes$/u;

const listButton = (): HTMLElement => screen.getByRole('button', { name: BEHIND });
const hasListButton = (): boolean => screen.queryByRole('button', { name: BEHIND }) !== null;
const orderButton = (): HTMLElement => screen.getByRole('button', { name: 'Code panel' });
const isOn = (button: HTMLElement): boolean => button.getAttribute('aria-pressed') === 'true';
const title = (): HTMLElement => within(panel()).getByRole('heading', { level: 2 });
const entries = (): string[] => within(panel()).getAllByRole('listitem').map(textOf);

const escape = (): void => {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
};

function openList(): void {
  listButton().focus();
  press(listButton());
}

beforeEach(() => {
  withoutWay.compact = [0, 1];
  withoutWay.detailed = [1];
  vi.mocked(linkedBoxes.placeLinkedBoxes).mockImplementation((sizes, links, options = {}) => {
    const placed = original(sizes, links, options);
    const { compact, detailed } = withoutWay;
    const marked = options.columns === undefined ? compact : detailed;

    return {
      ...placed,
      lines: placed.lines.map((line, i) => ({ ...line, hasFreeWay: !marked.includes(i) })),
    };
  });
});

afterEach(cleanup);

describe('the button for lines behind boxes', () => {
  it('is not there on a map where each line has a free way', () => {
    withoutWay.compact = [];
    showBoxes();

    expect(hasListButton()).toBe(false);
  });

  it('says how many there are, with the cards that are shown', () => {
    showBoxes();

    expect(textOf(listButton())).toBe('2 lines behind boxes');

    press(tool('Cards', 'Detailed'));

    expect(textOf(listButton())).toBe('1 line behind boxes');
  });

  it('is only on the map with boxes of files', () => {
    showStories(threeBoxes());

    expect(hasListButton()).toBe(false);

    goToFiles();

    expect(hasListButton()).toBe(true);

    goToFolders();

    expect(hasListButton()).toBe(false);
  });

  it('is on while the list is there, and “Code panel” only for code and the reading order', () => {
    showBoxes();

    expect([isOn(listButton()), isOn(orderButton())]).toEqual([false, false]);

    openList();

    expect([isOn(listButton()), isOn(orderButton())]).toEqual([true, false]);

    press(orderButton());

    expect(textOf(title())).toBe('Reading order');
    expect([isOn(listButton()), isOn(orderButton())]).toEqual([false, true]);

    press(listButton());
    press(listButton());

    expect(isOpen()).toBe(false);
    expect([isOn(listButton()), isOn(orderButton())]).toEqual([false, false]);
  });
});

describe('the place of the button for lines behind boxes', () => {
  const isInView = (button: HTMLElement): boolean =>
    screen.queryByRole('group', { name: 'View of the map' })?.contains(button) === true;

  const buttons = (): string[] =>
    screen
      .getAllByRole('button')
      .filter((button) => !movingMap().contains(button) && !isInView(button))
      .map((button) => textOf(button) || (button.getAttribute('aria-label') ?? ''));

  const around = (): string[] => {
    const at = buttons().findIndex((name) => BEHIND.test(name));

    return buttons().slice(at - 1, at + 2);
  };

  it('is on the map, after all tools above it and before the zoom buttons', () => {
    withoutWay.compact = [];
    showBoxes();
    press(stopNamed(/^Group b1, /u));

    const before = buttons();

    press(tool('Cards', 'Detailed'));

    expect(around()).toEqual(['Code panel', '1 line behind boxes', '−']);
    expect(buttons().filter((name) => !BEHIND.test(name))).toEqual(before);

    press(tool('Cards', 'Compact'));

    expect(buttons()).toEqual(before);
  });

  it('is nowhere while the code panel is in full screen', () => {
    showBoxes();
    openList();
    press(inPanel('Full screen'));

    expect(hasListButton()).toBe(false);

    press(inPanel('Back to the map'));

    expect(around().slice(1)).toEqual(['2 lines behind boxes', '−']);
  });

  describe('in a window under 880 pixels', () => {
    beforeEach(() => {
      narrowWindow(true);
    });

    afterEach(() => {
      narrowWindow(false);
    });

    const isOnMap = (): boolean => listButton().closest('[data-map]') !== null;

    it('is among the tools, last in the row, where it moves none of them', () => {
      withoutWay.compact = [];
      showBoxes();

      const before = buttons();

      press(tool('Cards', 'Detailed'));

      expect(around()).toEqual(['Code panel', '1 line behind boxes', '−']);
      expect(isOnMap()).toBe(false);
      expect(buttons().filter((name) => !BEHIND.test(name))).toEqual(before);
    });

    it('opens and closes the list, and has the focus again', () => {
      showBoxes();
      openList();

      expect(textOf(title())).toBe('Lines behind boxes');
      expect([isOn(listButton()), isOn(orderButton())]).toEqual([true, false]);

      escape();

      expect(isOpen()).toBe(false);
      expect(document.activeElement).toBe(listButton());
    });

    it('goes to the map when the window gets wider, and back, with its list open', () => {
      showBoxes();
      openList();
      narrowWindow(false);

      expect([isOnMap(), isOn(listButton()), isOpen()]).toEqual([true, true, true]);

      narrowWindow(true);

      expect([isOnMap(), isOn(listButton()), isOpen()]).toEqual([false, true, true]);
    });
  });
});

describe('the list of lines behind boxes', () => {
  it('says why, and names both boxes of each line and its number of links, in the order of the groups', () => {
    showBoxes();
    openList();

    expect(textOf(title())).toBe('Lines behind boxes');
    expect(within(panel()).getByText(SENTENCE)).toBeDefined();
    expect(within(panel()).getAllByRole('list')).toHaveLength(1);
    expect(entries()).toEqual(['a1 and b1, 1 link', 'a1 and c1, 2 links']);
  });

  it('says it of one line where there is only one', () => {
    showBoxes();
    openList();
    press(tool('Cards', 'Detailed'));

    expect(
      within(panel()).getByText(
        'This line found no free way between the boxes, so it runs straight, behind any box in its way.',
      ),
    ).toBeDefined();
    expect(within(panel()).queryByText(SENTENCE)).toBeNull();
  });

  it('says in which file a name is that several boxes have', () => {
    showBoxes(renamed(threeBoxes(), 'c1', 'b1'));
    openList();

    expect(entries()).toEqual(['a1 and b1 in src/b.ts, 1 link', 'a1 and b1 in src/c.ts, 2 links']);
  });

  it('shows hostile names as the characters they are', () => {
    const payload = '<img src=x onerror=alert(1)> \u202e\u200b';
    const shown = '<img src=x onerror=alert(1)> \\u{202e}\\u{200b}';

    showBoxes(renamed(threeBoxes(), 'b1', payload));
    openList();

    const entry = within(panel()).getAllByRole('listitem')[0];

    expect(entry?.textContent).toBe(`a1 and ${shown}, 1 link`);
    expect(entry?.querySelectorAll('bdi[dir="ltr"]')[1]?.textContent).toBe(shown);
    expect(entry?.querySelector('img')).toBeNull();
  });

  it('has an entry for each such line of a small box that very many others use', () => {
    vi.mocked(linkedBoxes.placeLinkedBoxes).mockImplementation(original);
    showBoxes(usedByMany());

    const count = Number.parseInt(textOf(listButton()), 10);

    openList();

    expect(count).toBeGreaterThan(1);
    expect(entries()).toHaveLength(count);
    expect(new Set(entries()).size).toBe(count);

    for (const entry of entries()) {
      expect(entry).toMatch(/^settings and parts\d+A, 1 link$/u);
    }
  }, 30_000);

  it('is that of the cards that are shown', () => {
    showBoxes();
    openList();
    press(tool('Cards', 'Detailed'));

    expect(entries()).toEqual(['a1 and c1, 2 links']);
  });

  it('has entries that pick their line and list its links', () => {
    showBoxes();
    openList();
    press(inPanel('a1 and c1, 2 links'));

    expect(textOf(title())).toBe('a1 and c1, 2 links');
    expect(document.activeElement).toBe(title());
    expect(status()).toBe('a1 and c1, 2 links');
    expect(isOn(listButton())).toBe(false);

    press(listButton());
    press(inPanel('a1 and b1, 1 link'));

    expect(textOf(title())).toBe('a1');
    expect(status()).toBe('a1 references b1');
  });

  it('has entries that bring their line into sight', () => {
    showBoxes();

    const before = viewNow();

    for (let step = 0; step < 50; step += 1) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
    }

    expect(viewNow().x).toBeLessThan(before.x - 2000);

    openList();
    press(inPanel('a1 and c1, 2 links'));

    expect(viewNow().x).toBeGreaterThan(before.x - 1000);
    expect(document.activeElement).toBe(title());
  });

  it('gets the focus on its title', () => {
    showBoxes();
    openList();

    expect(document.activeElement).toBe(title());
  });

  it('makes place for the reading order, and for code', () => {
    showBoxes();
    openList();
    press(inPanel('Reading order'));

    expect(textOf(title())).toBe('Reading order');
    expect(document.activeElement).toBe(title());

    openList();
    press(stopNamed(/^src\/b\.ts, /u));

    expect(textOf(title())).toBe('b1');
    expect(document.activeElement).toBe(title());
    expect([isOn(listButton()), isOn(orderButton())]).toEqual([false, true]);

    openList();

    expect(textOf(title())).toBe('Lines behind boxes');
    expect(document.activeElement).toBe(title());
  });

  it.each([
    { to: 'another map', leave: goToFolders, goBack: goToFiles },
    {
      to: 'cards without such a line',
      leave: () => {
        press(tool('Cards', 'Detailed'));
      },
      goBack: () => {
        press(tool('Cards', 'Compact'));
      },
    },
  ])('makes place for the reading order on $to', ({ leave, goBack }) => {
    withoutWay.detailed = [];
    showBoxes();
    openList();
    leave();

    expect(hasListButton()).toBe(false);
    expect(textOf(title())).toBe('Reading order');
    expect(within(panel()).queryByText(SENTENCE)).toBeNull();
    expect(isOn(orderButton())).toBe(true);

    goBack();

    expect(textOf(title())).toBe('Lines behind boxes');
  });

  it('is there in full screen too', () => {
    showBoxes();
    openList();
    press(inPanel('Full screen'));

    expect(textOf(title())).toBe('Lines behind boxes');
    expect(entries()).toHaveLength(2);

    press(inPanel('Back to the map'));

    expect(entries()).toHaveLength(2);
    expect(isOn(listButton())).toBe(true);
  });
});

describe('the focus after the list closes', () => {
  it.each([
    {
      how: '“Close”',
      close: () => {
        press(inPanel('Close'));
      },
    },
    { how: 'Escape', close: escape },
    {
      how: 'a second press',
      close: () => {
        listButton().focus();
        press(listButton());
      },
    },
    {
      how: '“Close” in full screen',
      close: () => {
        press(inPanel('Full screen'));
        press(inPanel('Close'));
      },
    },
  ])('is on its button, after $how', ({ close }) => {
    showBoxes();
    openList();
    close();

    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(listButton());
  });

  it.each([
    { from: 'another map', leave: goToFolders },
    {
      from: 'cards without such a line',
      leave: () => {
        press(tool('Cards', 'Detailed'));
      },
    },
  ])('is on “Code panel” when its button is gone, on $from', ({ leave }) => {
    withoutWay.detailed = [];
    showBoxes();
    openList();
    leave();
    press(inPanel('Close'));

    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(orderButton());
  });

  it('is on “Code panel” again after the reading order, also when the list was open before', () => {
    showBoxes();
    openList();
    press(inPanel('Close'));
    press(orderButton());
    press(inPanel('Close'));

    expect(document.activeElement).toBe(orderButton());

    openList();
    press(inPanel('Reading order'));
    escape();

    expect(document.activeElement).toBe(orderButton());
  });

  it('is on the file after code that took the place of the list', () => {
    showBoxes();
    openList();
    press(stopNamed(/^src\/b\.ts, /u));
    press(inPanel('Close'));

    expect(document.activeElement).toBe(stopNamed(/^src\/b\.ts, /u));
  });
});
