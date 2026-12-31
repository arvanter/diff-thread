import { FactKind, MechanicalReason, type ReviewPackage } from '@diffthread/core/types';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { changeInFolders } from '../helpers/change-in-folders.js';
import { hostOf } from '../helpers/host.js';
import { linksBetween } from '../helpers/linked.js';
import {
  boxesOnMap,
  circleButtons,
  inPanel,
  isOpen,
  movingMap,
  onScreen,
  panel,
  pathLines,
  press,
  pressLine,
  pressableLines,
  showMap,
  status,
  stopNamed,
  stopNames,
  stops,
  tabTo,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { goToSection, openMap, waitForMap } from '../helpers/map-of-app.js';
import { textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import {
  REPO,
  call,
  fullStep,
  modified,
  packageOf,
  story,
  symbolAt,
  unchanged,
  useAt,
} from '../helpers/review-package.js';

const COVERS = 'The map covers the change and the code near it, not the whole repository.';

const byFolder = (): HTMLElement => tool('Group', 'By folder');

function showFolders(reviewPackage = changeInFolders()): void {
  showMap(reviewPackage);
  press(byFolder());
}

const boxes = (): HTMLElement[] => [...movingMap().querySelectorAll<HTMLElement>(SHARED_PARTS.box)];
const titles = (): (string | null)[] =>
  boxes().map((box) => box.querySelector('h2 button')?.getAttribute('aria-label') ?? null);

function boxOf(title: string): HTMLElement {
  return stopNamed(title).closest<HTMLElement>(SHARED_PARTS.box) ?? document.body;
}

const cardsIn = (title: string): string[] =>
  [...boxOf(title).querySelectorAll(SHARED_PARTS.card)].map(
    (card) => (card.getAttribute('aria-label') ?? '').split(', ')[0] ?? '',
  );

/** What a screen reader says of a box after its title. */
const aboutBox = (title: string): string[] =>
  (stopNamed(title).getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => textOf(document.getElementById(id) ?? document.body));

const legend = (): string => textOf(screen.getByRole('region', { name: 'What the marks mean' }));
const folderTools = (): string => textOf(screen.getByRole('group', { name: 'Folders' }));
const lit = (): string[] =>
  stops()
    .filter(({ dataset }) => dataset.isOnPath === 'true')
    .map((card) => (card.getAttribute('aria-label') ?? '').split(', ')[0] ?? '');

const dimmed = (): (string | null)[] =>
  stops()
    .filter((stop) => stop.dataset.isDimmed === 'true' && !stop.matches(SHARED_PARTS.card))
    .map((link) => link.getAttribute('aria-label'));

/** One story in four folders, `src/a` to `src/d`, each with five pieces such as `a0`; `d4` is deeper. */
function fourFolders(): ReviewPackage {
  const [first = 'a0', ...rest] = ['a', 'b', 'c', 'd'].flatMap((folder) =>
    Array.from({ length: 5 }, (_, index) => `${folder}${String(index)}`),
  );
  const inFolder = (name: string): ReturnType<typeof modified> =>
    modified(symbolAt(`src/${name.charAt(0)}/${name === 'd4' ? 'deep/' : ''}${name}.ts`, name));

  return packageOf({
    stories: [story(inFolder(first), ...rest.map((name) => fullStep(inFolder(name), 1)))],
  });
}

const isInSight = (stop: HTMLElement): boolean =>
  onScreen(stop).every((edge) => edge >= 0 && edge <= 500);

const HIGHEST = ['Folder src/lib', 'Folder src/money', 'Folder src/pay'];
const DEEPEST = [
  'Folder src/lib',
  'Folder src/money',
  'Files directly in src/pay',
  'Files directly in src/pay/form',
  'Folder src/pay/form/fields',
];

afterEach(() => {
  cleanup();
});

describe('the map by folder', () => {
  it('has a box for each folder, with each piece of code once and no tag', () => {
    showMap(changeInFolders());

    expect(byFolder().getAttribute('aria-pressed')).toBe('false');

    press(byFolder());

    expect(byFolder().getAttribute('aria-pressed')).toBe('true');
    expect(titles()).toEqual(HIGHEST);
    expect(HIGHEST.map(cardsIn)).toEqual([
      ['log'],
      ['book', 'tax'],
      ['amount', 'send', 'pay', 'refund'],
    ]);
    expect(movingMap().querySelectorAll('[data-kind="tag"]')).toHaveLength(0);
  });

  it('says in a box which folders it uses, and with how many links', () => {
    showFolders();

    expect(
      HIGHEST.map((title) => [...boxOf(title).querySelectorAll('li button')].map(textOf)),
    ).toEqual([
      ['Uses src/money: 2 links'],
      [],
      ['Uses src/lib: 2 links', 'Used src/money: 1 old link'],
    ]);
    expect(movingMap().querySelectorAll('.stories > .story-lines .line')).toHaveLength(2);
    expect(movingMap().querySelectorAll('[data-old-use="true"] .line')).toHaveLength(1);
  });

  it('is not the map by story any more, which comes back as it was', () => {
    showMap(changeInFolders());
    press(stopNamed('Story 2: refund'));

    const before = stopNames();

    press(byFolder());
    press(stopNamed('Folder src/lib'));

    const folders = stopNames();

    press(byFolder());

    expect(stopNames()).toEqual(before);
    expect(screen.queryByRole('group', { name: 'Folders' })).toBeNull();

    press(byFolder());

    expect(stopNames()).toEqual(folders);
    expect(folders).not.toEqual(before);
  });

  it('keeps the kind of cards, the filter and what is followed', () => {
    showMap(changeInFolders());
    press(tool('Cards', 'Detailed'));
    press(tool('Show only', /^Gap/));
    press(stopNamed(/^amount/));

    const followed = status();

    press(byFolder());

    expect(tool('Cards', 'Detailed').getAttribute('aria-pressed')).toBe('true');
    expect(tool('Show only', /^Gap/).getAttribute('aria-pressed')).toBe('true');
    expect(status()).toBe(followed);
    expect(lit()).toEqual(['amount', 'refund']);
    expect(stopNamed(/^amount/).getAttribute('aria-current')).toBe('true');
  });

  it('has a place of its own on the screen for each way to group, which it goes back to', () => {
    showFolders();
    fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });

    const moved = viewNow();

    press(tool('Folders', 'Level down'));
    press(byFolder());

    expect(viewNow()).not.toEqual(moved);

    press(byFolder());
    press(tool('Folders', 'Level up'));

    expect(viewNow()).toEqual(moved);
  });

  it('is as it was after another section', async () => {
    await openMap(hostOf(changeInFolders()));
    press(byFolder());
    press(stopNamed('Folder src/money'));
    fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });

    const [names, view] = [stopNames(), viewNow()];

    await goToSection(
      screen.getByRole('link', { name: /^Gaps/u }),
      'What DiffThread couldn’t work out',
    );
    await goToSection('Map', 'Map of the change');
    await waitForMap();

    expect(stopNames()).toEqual(names);
    expect(viewNow()).toEqual(view);
  });

  it('says, always, that it is not the whole repository', () => {
    showFolders();

    expect(textOf(screen.getByRole('main'))).toContain(
      `or a line under a folder’s name to see those links. ${COVERS}`,
    );
    expect(legend()).toContain(COVERS);

    press(stopNamed(/^pay/));

    expect(legend()).toContain(COVERS);
  });

  it('leaves out how to follow links between folders where there are none', () => {
    showFolders(fourFolders());

    expect(textOf(screen.getByRole('main'))).toContain(`Pick a card to see its path. ${COVERS}`);
    expect(legend()).not.toContain('Links from one folder to another');
  });

  it('says which links are not on it', () => {
    showFolders();

    expect(legend()).toContain(
      'Not on the map: links the change removed, and uses in unchanged code around the change. Links to and from removed code are there all the same.',
    );
  });

  it('explains only marks that it has', () => {
    showFolders();

    expect(legend()).not.toMatch(/another story shows|Read next|Other uses/u);
    expect(legend()).toContain('Unchanged code on the way');
    expect(legend()).toContain('Links from one folder to another');
    expect(legend()).toContain('Links from one folder to another that only the old code had');

    press(byFolder());

    expect(legend()).toMatch(/another story shows.*Read next/u);
    expect(legend()).not.toContain(COVERS);
  });

  it('has no line to explain when no folder uses another', () => {
    showFolders(fourFolders());

    expect(legend()).not.toContain('Links from one folder to another');
  });

  it('explains links of the old code only when there are some', () => {
    const [from, to] = ['src/a/x.ts', 'src/b/y.ts'].map((path) => symbolAt(path, 'x'));

    if (from === undefined || to === undefined) {
      throw new Error('There is nothing to link.');
    }

    showFolders(
      packageOf({
        stories: [story(modified(from)), story(modified(to))],
        edgeUses: [{ edge: call(from, to), uses: [useAt(1)] }],
      }),
    );

    expect(legend()).toContain('Links from one folder to another');
    expect(legend()).not.toContain('only the old code had');
  });

  it('has no button for the links that are not in the reading order', () => {
    showMap(changeInFolders());

    expect(screen.queryByRole('group', { name: 'Links' })).not.toBeNull();

    press(byFolder());

    expect(screen.queryByRole('group', { name: 'Links' })).toBeNull();
  });

  it('counts the cards that it has itself for “Show only”', () => {
    const at = (name: string): ReturnType<typeof symbolAt> => symbolAt(`src/${name}.ts`, name);
    const past = (name: string): ReturnType<typeof fullStep> => ({
      ...fullStep(modified(at(name)), 1),
      via: [at('log')],
    });

    showMap(
      packageOf({
        stories: [story(modified(at('a')), past('b')), story(modified(at('c')), past('d'))],
        context: { symbols: [unchanged(at('log'), 4)], edges: [], frontier: [] },
        facts: [{ kind: FactKind.widelyUsed, symbol: at('log'), users: 4 }],
      }),
    );
    press(tool('Show only', 'Widely used (2)'));

    expect(status()).toBe('Widely used: on 2 cards.');

    press(byFolder());

    expect(tool('Show only', 'Widely used (1)').getAttribute('aria-pressed')).toBe('true');
    expect(status()).toBe('Widely used: on 1 card.');
  });

  it('keeps the card of the open code in sight', () => {
    showMap(fourFolders());
    press(stopNamed(/^d4/));
    press(byFolder());

    expect(isInSight(stopNamed(/^d4/))).toBe(true);

    press(tool('Folders', 'Level down'));

    expect(isInSight(stopNamed(/^d4/))).toBe(true);
  });

  it('calls the folder without a name the top folder', () => {
    const inTop = (path: string) => modified(symbolAt(path, 'x'));

    showFolders(packageOf({ stories: [story(inTop('x.ts')), story(inTop('src/y.ts'))] }));

    expect(titles()).toEqual(['Files directly in the top folder', 'Folder src']);
  });
});

describe('the levels of the map by folder', () => {
  it('go from the highest to the deepest and back, and say which one it is', () => {
    showFolders();

    const [up, down] = ['Level up', 'Level down'].map((name) => tool('Folders', name));

    if (up === undefined || down === undefined) {
      throw new Error('There are no buttons for the levels.');
    }

    expect(folderTools()).toContain('Level 1 of 3');

    press(down);
    press(down);

    expect(folderTools()).toContain('Level 3 of 3');
    expect(titles()).toEqual(DEEPEST);

    press(up);

    expect(folderTools()).toContain('Level 2 of 3');
    expect(titles()).toEqual([...DEEPEST.slice(0, 3), 'Folder src/pay/form']);
    expect([up, down].map((button) => button.getAttribute('aria-disabled'))).toEqual([null, null]);
  });

  it('end with a button that is off, still has the focus, and says why', () => {
    showFolders();

    const up = tool('Folders', 'Level up');

    up.focus();
    press(up);

    expect(titles()).toEqual(HIGHEST);
    expect(up.getAttribute('aria-disabled')).toBe('true');
    expect(up.title).toBe('This is the highest level');
    expect(document.activeElement).toBe(up);

    press(tool('Folders', 'Level down'));
    press(tool('Folders', 'Level down'));
    press(tool('Folders', 'Level down'));

    expect(tool('Folders', 'Level down').getAttribute('aria-disabled')).toBe('true');
    expect(tool('Folders', 'Level down').title).toBe('This is the deepest level');
    expect(folderTools()).toContain('Level 3 of 3');
  });

  it('are off both when all the code is in one folder', () => {
    showFolders(packageOf({ stories: [story(modified(symbolAt('src/a.ts', 'a')))] }));

    expect(folderTools()).toContain('Level 1 of 1');
    expect(['Level up', 'Level down'].map((name) => tool('Folders', name).title)).toEqual([
      'There is only one level',
      'There is only one level',
    ]);
  });
});

describe('the box of a folder', () => {
  it('says how much of the change is in it, also when it is open', () => {
    showFolders();

    expect(HIGHEST.map(aboutBox)).toEqual([
      ['Only unchanged code'],
      ['2 pieces, +3 −23 lines added, 2 removedGap: on 1 card'],
      ['4 pieces, +3 −13 lines added, 1 removedCircular dependency: on 1 card'],
    ]);

    press(tool('Folders', 'Close all'));

    expect(movingMap().querySelectorAll(SHARED_PARTS.card)).toHaveLength(0);
    expect(aboutBox('Folder src/money')).toEqual([
      '2 pieces, +3 −23 lines added, 2 removedGap: on 1 card',
    ]);

    press(tool('Folders', 'Open all'));

    expect(movingMap().querySelectorAll(SHARED_PARTS.card)).toHaveLength(7);
  });

  it('opens and closes by itself, and not twice with a double click', () => {
    showFolders();

    const title = stopNamed('Folder src/pay');

    press(title);

    expect(title.getAttribute('aria-expanded')).toBe('false');
    expect(cardsIn('Folder src/pay')).toEqual([]);
    expect(cardsIn('Folder src/money')).toEqual(['book', 'tax']);

    fireEvent.click(title, { detail: 2 });

    expect(title.getAttribute('aria-expanded')).toBe('false');

    press(title);

    expect(title.getAttribute('aria-expanded')).toBe('true');
  });

  it('says how many of its cards have what is picked under “Show only”, when closed', () => {
    showFolders();
    press(tool('Folders', 'Close all'));
    press(tool('Show only', 'Gap (1)'));

    expect(HIGHEST.map((title) => boxOf(title).dataset.hasFact)).toEqual([
      'false',
      'true',
      'false',
    ]);
    expect(aboutBox('Folder src/money')).toEqual(['Gap: on 1 cardGap: on 1 card']);
    expect(aboutBox('Folder src/lib')).toEqual(['Gap: on no card']);

    press(tool('Folders', 'Open all'));

    expect(boxOf('Folder src/money').dataset.hasFact).toBeUndefined();
    expect(stopNamed(/^book/).dataset.hasFact).toBe('true');
  });

  it('says how much of the change is in it while it is open, or while a path is followed', () => {
    showFolders();
    press(tool('Show only', 'Gap (1)'));

    expect(aboutBox('Folder src/pay')[0]).toMatch(/^4 pieces/u);

    press(tool('Folders', 'Close all'));

    expect(aboutBox('Folder src/pay')[0]).toMatch(/^Gap: on no card/u);

    press(stopNamed('Uses src/money: 2 links'));

    expect(aboutBox('Folder src/pay')[0]).toMatch(/^4 pieces/u);
  });

  it('says the whole path of a folder it uses, also when that is cut off', () => {
    const long = `src/${'very-long-folder-name/'.repeat(3)}deep`;
    const [from, to] = [symbolAt('src/a/x.ts', 'x'), symbolAt(`${long}/y.ts`, 'y')];

    showFolders(
      packageOf({
        stories: [story(modified(from)), story(modified(to))],
        edgeUses: [{ edge: call(from, to), uses: [useAt(1)] }],
      }),
    );

    expect(textOf(stopNamed(`Uses ${long}: 1 link`))).toMatch(/^Uses ….*deep: 1 link$/u);
  });

  it('names the list of the folders it uses after itself, as others can use the same ones', () => {
    showFolders();
    press(tool('Folders', 'Level down'));

    expect(
      ['Folder src/lib', 'Files directly in src/pay'].map((title) =>
        boxOf(title).querySelector('ul[aria-label]')?.getAttribute('aria-label'),
      ),
    ).toEqual(['Folders used by src/lib', 'Folders used by files directly in src/pay']);
  });

  it('leaves its title where it is on the screen when it opens on another row', () => {
    showFolders(fourFolders());
    press(tool('Folders', 'Close all'));

    const title = stopNamed('Folder src/c');

    for (let times = 0; times < 3; times += 1) {
      fireEvent.keyDown(movingMap(), { key: '-' });
    }

    tabTo(title);

    expect(['Folder src/b', 'Folder src/c'].map((name) => isInSight(stopNamed(name)))).toEqual([
      true,
      true,
    ]);

    const [before, place] = [onScreen(title), boxesOnMap(SHARED_PARTS.box)[2]];

    press(title);

    expect(boxesOnMap(SHARED_PARTS.box)[2]).not.toEqual(place);
    expect(onScreen(title)).toEqual(before);
  });

  it('counts what is reviewed, where some of it changed', () => {
    showFolders();
    press(stopNamed(/^tax/));
    press(inPanel('Mark as reviewed'));

    expect(
      HIGHEST.map((title) => boxOf(title).querySelector(SHARED_PARTS.reviewedCount)?.textContent),
    ).toEqual([undefined, '1 of 2 reviewed', '0 of 4 reviewed']);
    expect(aboutBox('Folder src/money').at(-1)).toBe('1 of 2 reviewed');
    expect(textOf(stopNamed(/^tax/))).toContain('✓');
  });
});

describe('following a path by folder', () => {
  it('lights the cards and the lines between them, also inside a folder', () => {
    showFolders();
    press(stopNamed(/^refund/));

    expect(lit()).toEqual(['log', 'book', 'tax', 'amount', 'refund']);
    expect(pathLines()).toBeGreaterThan(0);
    expect(status()).toBe(
      'Path of refund: 4 changed and 1 unchanged piece of code, in 2 stories. 1 of its links is only in the old code. It may be longer: 1 piece has a gap.',
    );
  });

  it('is said on closed folders, with how many of their pieces are on it', () => {
    showFolders();
    press(stopNamed(/^refund/));
    press(tool('Folders', 'Close all'));

    expect(HIGHEST.map((title) => aboutBox(title)[0]?.replace(/Gap.*|Circular.*/u, ''))).toEqual([
      'Unchanged code on the path',
      '2 of 2 pieces on the path',
      '2 of 4 pieces on the path',
    ]);
    expect(HIGHEST.map((title) => boxOf(title).dataset.isOnPath)).toEqual(['true', 'true', 'true']);

    press(tool('Folders', 'Level down'));
    press(tool('Folders', 'Close all'));

    expect(boxOf('Folder src/pay/form').dataset.isOnPath).toBe('true');
  });

  it('is said on a closed folder by the code of it that is on the path, and not by the rest', () => {
    const at = (name: string): ReturnType<typeof symbolAt> =>
      symbolAt(`src/${name === 'log' || name === 'made' ? 'lib' : 'pay'}/${name}.ts`, name);
    const past = (name: string, via: string): ReturnType<typeof fullStep> => ({
      ...fullStep(modified(at(name)), 1),
      via: [at(via)],
    });

    showFolders(
      packageOf({
        stories: [
          story(modified(at('one')), past('two', 'log')),
          story(modified(at('three')), past('four', 'made')),
        ],
        context: { symbols: [unchanged(at('log'), 3)], edges: [], frontier: [] },
        mechanicalChanges: [
          { repoId: REPO, filePath: 'src/lib/made.ts', reason: MechanicalReason.generated },
        ],
        edgeUses: linksBetween(at)('one > log', 'log > two', 'three > made', 'made > four'),
      }),
    );
    press(stopNamed(/^one/));
    press(tool('Folders', 'Close all'));

    expect(aboutBox('Folder src/lib')).toEqual(['Unchanged code on the path']);

    press(tool('Folders', 'Open all'));
    press(stopNamed(/^three/));
    press(tool('Folders', 'Close all'));

    expect(aboutBox('Folder src/lib')).toEqual(['Other code on the path']);
  });

  it('follows the links between two folders from their row, and lets them go again', () => {
    showFolders();

    const row = stopNamed('Uses src/lib: 2 links');

    press(row);

    expect(row.getAttribute('aria-pressed')).toBe('true');
    expect(lit()).toEqual(['log', 'pay', 'refund']);
    expect(status()).toBe(
      '2 links from src/pay to src/lib: 2 changed and 1 unchanged piece of code, in 2 stories.',
    );
    expect(legend()).not.toContain('A path can be longer');
    expect(isOpen()).toBe(false);

    press(row);

    expect(row.getAttribute('aria-pressed')).toBe('false');
    expect(status()).toBe('');
    expect(lit()).toEqual([]);

    fireEvent.click(row, { detail: 2 });

    expect(row.getAttribute('aria-pressed')).toBe('false');
  });

  it('dims the links between folders that aren’t followed, or whose folder is left out', () => {
    showFolders();

    expect(dimmed()).toEqual([]);

    press(stopNamed('Uses src/lib: 2 links'));

    expect(dimmed()).toEqual(['Uses src/money: 2 links', 'Used src/money: 1 old link']);

    press(stopNamed('Uses src/lib: 2 links'));
    press(tool('Show only', /^Circular/));

    expect(dimmed()).toEqual([]);

    press(tool('Folders', 'Close all'));

    expect(HIGHEST.map((title) => boxOf(title).dataset.hasFact)).toEqual([
      'false',
      'false',
      'true',
    ]);
    expect(dimmed()).toEqual(['Uses src/money: 2 links']);
  });

  it('lights the line between two closed folders once, behind the boxes', () => {
    showFolders();
    press(tool('Folders', 'Close all'));
    press(stopNamed('Uses src/money: 2 links'));

    expect(movingMap().querySelectorAll('.path-lines .line')).toHaveLength(1);
    expect(pathLines()).toBe(0);
  });

  it('follows them from their line too', () => {
    showFolders();
    pressLine(1);

    expect(stopNamed('Uses src/lib: 2 links').getAttribute('aria-pressed')).toBe('true');
  });

  it('says when only the files directly in a folder are meant, and not those further in', () => {
    showFolders();
    press(tool('Folders', 'Level down'));

    const row = stopNamed('Uses files in src/pay: 1 link');

    expect(textOf(row)).toBe('Uses files in src/pay: 1 link');

    press(row);

    expect(status()).toMatch(/^1 link from src\/pay\/form to src\/pay: /u);
    expect(status()).toMatch(
      / Only the files directly in the second folder are meant, not those further in\.$/u,
    );

    press(stopNamed('Uses src/lib: 2 links'));

    expect(status()).toBe(
      '2 links from src/pay to src/lib: 2 changed and 1 unchanged piece of code, in 2 stories. Only the files directly in the first folder are meant, not those further in.',
    );
  });

  it('goes on following them after a double click on their line', () => {
    showFolders();
    pressLine(1);
    fireEvent.click(pressableLines()[1] ?? document.body, { detail: 2 });

    expect(status()).toMatch(/^2 links from src\/pay to src\/lib/u);
    expect(isOpen()).toBe(false);
  });

  it('opens a link from its lit line, which the counted one doesn’t have', () => {
    showFolders();

    const counted = pressableLines().length;

    press(stopNamed('Uses src/lib: 2 links'));

    expect(pressableLines()).toHaveLength(counted + 2);

    pressLine(counted + 1);

    expect(textOf(within(panel()).getByRole('heading', { level: 2 }))).toBe('refund');
    expect(status()).toMatch(/^refund references log/u);
    expect(titles()).toEqual(HIGHEST);
  });

  it('shows a circle, and goes on when the grouping changes', () => {
    showFolders();
    press(circleButtons()[0] ?? document.body);

    expect(lit()).toEqual(['send', 'pay']);

    const said = status();

    expect(said).toMatch(/^Circular dependency/u);

    press(tool('Folders', 'Level down'));

    expect(lit()).toEqual(['pay', 'send']);
    expect(status()).toBe(said);
  });

  it('is let go with Escape and with the button', () => {
    showFolders();
    press(stopNamed('Uses src/lib: 2 links'));
    fireEvent.keyDown(movingMap(), { key: 'Escape' });

    expect(lit()).toEqual([]);

    press(stopNamed('Uses src/lib: 2 links'));
    press(screen.getByRole('button', { name: 'Clear the path' }));

    expect(lit()).toEqual([]);
  });
});

describe('the code panel beside the map by folder', () => {
  it('opens the code of a card, and closing it gives the card the focus back', () => {
    showMap(changeInFolders());
    press(stopNamed(/^refund/));
    press(inPanel(/^Uses.*log|^log/u));

    expect(textOf(within(panel()).getByRole('heading', { level: 2 }))).toBe('log');

    press(byFolder());

    const log = stopNamed(/^log/u);

    expect(log.getAttribute('aria-current')).toBe('true');

    press(inPanel('Close'));

    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(log);
  });

  it('opens the closed folder of the code it goes to, and no other one', () => {
    showFolders();
    press(stopNamed(/^refund/));
    press(tool('Folders', 'Close all'));
    press(inPanel(/^Uses.*log|^log/u));

    expect(HIGHEST.map(cardsIn)).toEqual([['log'], [], []]);
    expect(stopNamed(/^log/u).getAttribute('aria-current')).toBe('true');
  });

  it('gives the focus to the title of the folder when it closes and that is closed', () => {
    showFolders();
    press(stopNamed(/^refund/));
    press(tool('Folders', 'Close all'));
    press(inPanel('Close'));

    expect(document.activeElement).toBe(stopNamed('Folder src/pay'));
    expect(cardsIn('Folder src/pay')).toEqual([]);
  });

  it('goes back to the map by story for a story of the overview', async () => {
    await openMap(hostOf(changeInFolders()));
    press(byFolder());
    await goToSection('Overview', 'feat/order-refunds');
    await goToSection(screen.getByRole('link', { name: 'Story 2 refund' }), 'Map of the change');
    await waitForMap();

    expect(byFolder().getAttribute('aria-pressed')).toBe('false');
    expect(document.activeElement).toBe(stopNamed('Story 2: refund'));
  });
});

describe('the map by folder from the keyboard', () => {
  it('stops at each title, its rows and its cards, in that order', () => {
    showFolders();

    expect(stopNames().map((name) => name.split(', ')[0])).toEqual([
      'Folder src/lib',
      'Uses src/money: 2 links',
      'log',
      'Folder src/money',
      'book',
      'tax',
      'Folder src/pay',
      'Uses src/lib: 2 links',
      'Used src/money: 1 old link',
      'amount',
      'send',
      'pay',
      'refund',
    ]);
  });

  it('brings what has the focus into view', () => {
    showFolders();

    for (let press = 0; press < 20; press += 1) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });
    }

    const before = viewNow();

    tabTo(stopNamed(/^refund/));

    const [left = NaN, top = NaN] = boxesOnMap(SHARED_PARTS.box).at(-1) ?? [];
    const { x, y, zoom } = viewNow();

    expect([x, y]).not.toEqual([before.x, before.y]);
    expect(x + left * zoom).toBeLessThan(500);
    expect(y + top * zoom).toBeLessThan(500);
  });

  it('brings a card into view that is far from the title of its folder', () => {
    showFolders(fourFolders());
    tabTo(stopNamed(/^d3/));

    expect(isInSight(stopNamed(/^d3/))).toBe(true);
  });
});
