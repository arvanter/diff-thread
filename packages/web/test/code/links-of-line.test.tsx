import type { ReviewPackage } from '@diffthread/core/types';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as linkedBoxes from '../../src/map/boxes/linked-boxes.js';
import { MapKind } from '../../src/map/map-state.js';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { linkedFiles } from '../helpers/linked-files.js';
import {
  goToFolders,
  goToStories,
  inPanel,
  isOpen,
  mapNow,
  movingMap,
  nextInPanel,
  panel,
  press,
  pressLine,
  showMap,
  status,
  stopNamed,
} from '../helpers/map-page.js';
import { textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { renamed } from '../helpers/renamed.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));
vi.mock('../../src/map/boxes/linked-boxes.js', { spy: true });

const { placeLinkedBoxes: original } = await vi.importActual<typeof linkedBoxes>(
  '../../src/map/boxes/linked-boxes.js',
);

/** `b` and `d` are one box, and `a1` uses code in both by way of the same unchanged code. */
const sameStart = (): ReviewPackage =>
  linkedFiles(
    ['a', 'b', 'd'],
    'b/b1 > d/d1',
    'b/b1 > d/d2',
    'b/b2 > d/d1',
    'b/b2 > d/d2',
    'd/d1 > b/b1',
    'd/d2 > b/b2',
    'a/a1 > x/x',
    'x/x > b/b1',
    'x/x > d/d1',
  );

/** The lines of `src/p.ts` in the change around a pick. */
const [TO_B, TO_U, TO_T] = [0, 1, 3];

const LINKS = [
  'b1 references p1',
  'b2 references p2',
  'p1 references b3',
  'p2 references b4',
  'p3 references b5',
];

function showBoxes(reviewPackage = aroundAPick()): void {
  showMap(reviewPackage);
}

const LIST = { name: 'Links behind the line' };

const heading = (): HTMLElement => within(panel()).getByRole('heading', { level: 2 });
const title = (): string => textOf(heading());
const hasList = (): boolean => screen.queryByRole('group', LIST) !== null;
const list = (): HTMLElement => within(panel()).getByRole('group', LIST);
const links = (): string[] => within(list()).getAllByRole('button').map(textOf);
const parts = (): string[] => within(list()).getAllByRole('heading', { level: 3 }).map(textOf);

const pressLink = (words: string): void => {
  press(within(list()).getByRole('button', { name: words }));
};

const linkBar = (): string => textOf(within(panel()).getByRole('group', { name: 'The link' }));
const backToLinks = (): HTMLElement => inPanel('Back to the links');
const hasWayBack = (): boolean =>
  within(panel()).queryByRole('button', { name: /^Back to (?!the map)/u }) !== null;

const orderButton = (): HTMLElement => screen.getByRole('button', { name: 'Code panel' });
const fileNamed = (name: string): HTMLElement => stopNamed(new RegExp(`^src/${name}\\.ts, `, 'u'));

const all = (selector: string): Element[] => [...movingMap().querySelectorAll(selector)];
const pickedLines = (): number => all(`${SHARED_PARTS.lineOfBoxes}[data-is-picked="true"]`).length;
const ends = (): (string | undefined)[] =>
  all(`${SHARED_PARTS.file}[data-is-end="true"]`)
    .map((file) => file.getAttribute('aria-label')?.split(', ')[0])
    .sort();

afterEach(() => {
  cleanup();
  vi.mocked(linkedBoxes.placeLinkedBoxes).mockImplementation(original);
});

describe('the links behind a line', () => {
  it('are listed for each direction, in reading order, with no code open', () => {
    showBoxes();
    pressLine(TO_B);

    expect(title()).toBe('b3 and p1, 5 links');
    expect(document.activeElement).toBe(heading());
    expect(parts()).toEqual(['From b3 to p1', 'From p1 to b3']);
    expect(links()).toEqual(LINKS);
    expect(within(panel()).queryByRole('table')).toBeNull();
    expect(hasWayBack()).toBe(false);
  });

  it('have a title for one direction only where there is only one', () => {
    showBoxes(linkedFiles(['a', 'b'], 'b/b1 - a/a1', 'b/b2 - a/a1'));
    pressLine(0);

    expect(parts()).toEqual(['From b1 to a1']);
    expect(links()).toEqual(['b1 referenced a1', 'b2 referenced a1']);
  });

  it('each open the lines where the one uses the other, and lead back to the list', () => {
    showBoxes();
    pressLine(TO_B);
    pressLink('b1 references p1');

    expect(title()).toBe('b1');
    expect(linkBar()).toMatch(/^b1 references p1: line 3,/u);
    expect(hasList()).toBe(false);
    expect(status()).toBe('b1 references p1');
    expect(pickedLines()).toBe(1);
    expect(ends()).toEqual(['src/b.ts', 'src/p.ts']);

    press(backToLinks());

    expect(links()).toEqual(LINKS);
    expect(document.activeElement).toBe(heading());
    expect(status()).toBe('b3 and p1, 5 links');
  });

  it('are one step before the code, so that “Back” leads through all code to them', () => {
    showBoxes();
    pressLine(TO_B);
    pressLink('p1 references b3');
    press(inPanel(/^Open b3/u));

    expect(title()).toBe('b3');
    expect(status()).toMatch(/^b3: /u);

    press(inPanel(/^Back to p1/u));

    expect(title()).toBe('p1');
    expect(status()).toBe('p1 references b3');

    press(backToLinks());

    expect(links()).toEqual(LINKS);
  });

  it('say which ones run through unchanged code, and each has its own two files on the map', () => {
    showBoxes(sameStart());
    pressLine(0);

    expect(ends()).toEqual(['src/a.ts', 'src/b.ts', 'src/d.ts']);
    expect(links()).toEqual([
      'a1 references b1 through unchanged code',
      'a1 references d1 through unchanged code',
    ]);

    pressLink('a1 references b1 through unchanged code');

    expect(linkBar()).toMatch(/^a1 references x: /u);
    expect(status()).toBe('a1 references b1');
    expect(ends()).toEqual(['src/a.ts', 'src/b.ts']);

    press(backToLinks());
    pressLink('a1 references d1 through unchanged code');

    expect(linkBar()).toMatch(/^a1 references x: /u);
    expect(status()).toBe('a1 references d1');
    expect(ends()).toEqual(['src/a.ts', 'src/d.ts']);
  });

  it('say so where a link is old, and one through other code is still there', () => {
    showBoxes(linkedFiles(['a', 'b'], 'a/a1 - b/b1', 'a/a1 > x/x', 'x/x > b/b1', 'a/a2 > b/b2'));
    pressLine(0);

    expect(links()).toEqual(['a1 referenced b1, now through unchanged code', 'a2 references b2']);
  });

  it('say in which file a name is that several of them have', () => {
    showBoxes(renamed(sameStart(), 'd1', 'b1'));
    pressLine(0);

    expect(links()).toEqual([
      'a1 references b1 in src/b.ts through unchanged code',
      'a1 references b1 in src/d.ts through unchanged code',
    ]);
  });

  it('say in which file each box is where both have one name', () => {
    showBoxes(renamed(linkedFiles(['a', 'b'], 'b/b1 - a/a1', 'b/b2 - a/a1'), 'b1', 'a1'));
    pressLine(0);

    expect(title()).toBe('a1 in src/a.ts and a1 in src/b.ts, 2 links');
    expect(status()).toBe(title());
    expect(parts()).toEqual(['From a1 in src/b.ts to a1 in src/a.ts']);
  });

  it('open only with the first press of a double one', () => {
    showBoxes();
    pressLine(TO_B);
    fireEvent.click(within(list()).getAllByRole('button')[0] ?? document.body, { detail: 2 });

    expect(links()).toEqual(LINKS);
  });
});

describe('hostile names behind a line', () => {
  it('are shown as the characters they are', () => {
    const payload = '<img src=x onerror=alert(1)> \u202e\u200b';
    const shown = '<img src=x onerror=alert(1)> \\u{202e}\\u{200b}';

    showBoxes(renamed(aroundAPick(), 'p1', payload));
    pressLine(TO_B);

    expect(heading().textContent).toBe(`b3 and ${shown}, 5 links`);
    expect(list().textContent).toContain(`From b3 to ${shown}`);
    expect(list().textContent).toContain(`b1 references ${shown}`);
    expect(panel().querySelector('img')).toBeNull();
  });
});

describe('a line with one link', () => {
  it.each([
    {
      what: 'a direct one',
      line: TO_U,
      bar: 'u1 references p1: ',
      picked: 'u1 references p1',
      other: 'u',
    },
    {
      what: 'one on a way',
      line: TO_T,
      bar: 'p2 references x: ',
      picked: 'p2 references t1',
      other: 't',
    },
  ])('opens it straight away: $what', ({ line, bar, picked, other }) => {
    showBoxes();
    pressLine(line);

    expect(linkBar()).toContain(bar);
    expect(hasList()).toBe(false);
    expect(hasWayBack()).toBe(false);
    expect(status()).toBe(picked);
    expect(pickedLines()).toBe(1);
    expect(ends()).toEqual(['src/p.ts', `src/${other}.ts`]);
  });

  it('takes the place of the list of another line', () => {
    showBoxes();
    pressLine(TO_B);
    pressLine(TO_U);

    expect(hasList()).toBe(false);
    expect(hasWayBack()).toBe(false);
  });
});

describe('a line that is pressed again', () => {
  it('leaves its list there, and gives the title the focus', () => {
    showBoxes();
    pressLine(TO_B);

    const before = list();

    within(before).getAllByRole('button')[2]?.focus();
    pressLine(TO_B);

    expect(list()).toBe(before);
    expect(document.activeElement).toBe(heading());
  });

  it('leads back to the list while one of its links is open', () => {
    showBoxes();
    pressLine(TO_B);
    pressLink('p1 references b3');
    pressLine(TO_B);

    expect(links()).toEqual(LINKS);
    expect(status()).toBe('b3 and p1, 5 links');
  });

  it('is picked again after it was let go', () => {
    showBoxes();
    pressLine(TO_B);
    press(screen.getByRole('button', { name: 'Clear' }));

    expect(pickedLines()).toBe(0);
    expect(links()).toEqual(LINKS);

    pressLine(TO_B);

    expect(pickedLines()).toBe(1);
  });
});

describe('the list of the links', () => {
  const OTHERS: { what: string; go: () => void; shows: string }[] = [
    {
      what: 'a file on the map',
      go: () => {
        press(fileNamed('u'));
      },
      shows: 'u1',
    },
    {
      what: 'the reading order',
      go: () => {
        press(inPanel('Reading order'));
      },
      shows: 'Reading order',
    },
    {
      what: 'the next piece',
      go: () => {
        pressLink('p1 references b3');
        press(nextInPanel());
      },
      shows: 'p2',
    },
  ];

  it.each(OTHERS)('makes place for $what', ({ go, shows }) => {
    showBoxes();
    pressLine(TO_B);
    go();

    expect(title()).toBe(shows);
    expect(hasList()).toBe(false);
    expect(hasWayBack()).toBe(false);
  });

  it('is gone after closing the panel', () => {
    showBoxes();
    pressLine(TO_B);
    press(inPanel('Close'));

    expect(isOpen()).toBe(false);

    press(orderButton());

    expect(title()).toBe('Reading order');
  });

  it('takes turns with the list of lines behind boxes', () => {
    vi.mocked(linkedBoxes.placeLinkedBoxes).mockImplementation((...given) => {
      const placed = original(...given);

      return { ...placed, lines: placed.lines.map((line) => ({ ...line, hasFreeWay: false })) };
    });

    showBoxes();

    const behind = screen.getByRole('button', { name: '7 lines behind boxes' });

    press(behind);
    expect(title()).toBe('Lines behind boxes');

    press(inPanel('b3 and p1, 5 links'));
    expect(title()).toBe('b3 and p1, 5 links');
    expect(behind.getAttribute('aria-pressed')).toBe('false');
    expect(orderButton().getAttribute('aria-pressed')).toBe('true');

    press(behind);
    expect(title()).toBe('Lines behind boxes');
    expect(hasList()).toBe(false);

    press(inPanel('b3 and p1, 5 links'));
    press(inPanel('Reading order'));
    expect(title()).toBe('Reading order');
    expect(hasList()).toBe(false);
  });

  it.each([
    { map: 'by story', goThere: goToStories, kind: MapKind.story },
    { map: 'by folder', goThere: goToFolders, kind: MapKind.folder },
  ])('stays on the map $map, as does a link from it', ({ goThere, kind }) => {
    showBoxes();
    pressLine(TO_B);
    goThere();

    expect(links()).toEqual(LINKS);

    pressLink('p2 references b4');

    expect(title()).toBe('p2');
    expect(mapNow()).toBe(kind);

    press(backToLinks());

    expect(links()).toEqual(LINKS);
    expect(mapNow()).toBe(kind);
  });

  it('is there in full screen too', () => {
    showBoxes();
    pressLine(TO_B);
    press(inPanel('Full screen'));

    expect(links()).toEqual(LINKS);

    pressLink('p1 references b3');
    press(backToLinks());
    press(inPanel('Back to the map'));

    expect(links()).toEqual(LINKS);
    expect(pickedLines()).toBe(1);
  });
});

describe('the focus after closing', () => {
  it('is on “Code panel” from the list', () => {
    showBoxes();
    pressLine(TO_B);
    fireEvent.keyDown(heading(), { key: 'Escape' });

    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(orderButton());
  });

  it('is on the file with the code from a link', () => {
    showBoxes();
    pressLine(TO_B);
    pressLink('b1 references p1');
    press(inPanel('Close'));

    expect(document.activeElement).toBe(fileNamed('b'));
  });
});
