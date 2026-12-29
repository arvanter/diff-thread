import type { ReviewPackage } from '@diffthread/core/types';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { linkedFiles } from '../helpers/linked-files.js';
import { codeAt, linked } from '../helpers/made-up-change.js';
import {
  inPanel,
  movingMap,
  panel,
  press,
  showMap,
  status,
  stopNamed,
  tool,
} from '../helpers/map-page.js';
import { textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import {
  fullStep,
  hunkOf,
  modified,
  packageOf,
  removed,
  story,
  unchanged,
} from '../helpers/review-package.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

/** In `src/a.ts`: changed code of two stories, removed code, and unchanged code between them. */
function filesOfTwoStories(): ReviewPackage {
  return packageOf({
    stories: [
      story(
        modified(codeAt('a/a1'), hunkOf('src/a.ts', 3, 1)),
        { ...fullStep(modified(codeAt('b/b1')), 1), via: [codeAt('a/between')] },
        fullStep(removed(codeAt('a/gone'), hunkOf('src/a.ts', 0, 2)), 1),
      ),
      story(modified(codeAt('b/b2')), fullStep(modified(codeAt('a/a2')), 1)),
    ],
    edgeUses: linked('a/a1 > a/between', 'a/between > b/b1', 'a/a1 > a/gone', 'b/b2 > a/a2'),
    context: { symbols: [unchanged(codeAt('a/between'), 7)], edges: [], frontier: [] },
  });
}

const fileNamed = (name: string): HTMLElement => stopNamed(new RegExp(`^src/${name}\\.ts, `, 'u'));

function showFile(reviewPackage: ReviewPackage, name: string): void {
  showMap(reviewPackage);
  press(tool('Group', 'Boxes of files'));
  press(fileNamed(name));
}

const LIST = { name: /pieces of code in/u };

const list = (): HTMLElement => within(panel()).getByRole('group', LIST);
const hasList = (): boolean => screen.queryByRole('group', LIST) !== null;
const rows = (): HTMLElement[] => within(list()).getAllByRole('button');
const rowTexts = (): string[] => rows().map(textOf);
const openRows = (): string[] =>
  rows()
    .filter((row) => row.getAttribute('aria-current') === 'true')
    .map((row) => textOf(row).split(' ')[0] ?? '');

function pressRow(index: number): void {
  press(rows()[index] ?? document.body);
}

const title = (): string => textOf(within(panel()).getByRole('heading', { level: 2 }));
const pickedFiles = (): (string | undefined)[] =>
  [...movingMap().querySelectorAll(`${SHARED_PARTS.file}[data-is-picked="true"]`)].map(
    (file) => file.getAttribute('aria-label')?.split(', ')[0],
  );

afterEach(cleanup);

describe('the pieces of a picked file', () => {
  it('are listed in reading order beside the code of the first one', () => {
    showFile(filesOfTwoStories(), 'a');

    expect(within(panel()).getByRole('group', { name: '4 pieces of code in a.ts' })).toBe(list());
    expect(rowTexts()).toEqual([
      'a1 function, changed +3 −1 3 lines added, 1 removed',
      'between unchanged code',
      'gone function, removed +0 −2 2 lines removed',
      'a2 function, changed +0 −0 no changed line',
    ]);
    expect(title()).toBe('a1');
    expect(openRows()).toEqual(['a1']);
    expect(status()).toMatch(/^a\.ts: /u);
  });

  it('stay when another one is opened from them, which is marked and picked by itself', () => {
    showFile(aroundAPick(), 'p');

    const before = rows();

    pressRow(2);

    expect(title()).toBe('p3');
    expect(rows()).toEqual(before);
    expect(openRows()).toEqual(['p3']);
    expect(status()).toMatch(/^p3: /u);
    expect(pickedFiles()).toEqual(['src/p.ts']);
    expect(document.activeElement).toBe(within(panel()).getByRole('heading', { level: 2 }));
    expect(within(panel()).queryByRole('button', { name: /^Back to/u })).toBeNull();
  });

  it('open unchanged code too', () => {
    showFile(filesOfTwoStories(), 'a');
    pressRow(1);

    expect(title()).toBe('between');
    expect(openRows()).toEqual(['between']);
    expect(status()).toMatch(/^between: /u);
  });

  it('come before the open code for the keyboard, so that its links are not on the way', () => {
    showFile(aroundAPick(), 'p');

    const code = within(panel()).getByRole('group', { name: 'Code and its links' });
    const [first, ...others] = [list(), within(panel()).getByRole('heading', { level: 2 }), code];
    const follows = (one: Element | undefined, other: Element): boolean =>
      ((one?.compareDocumentPosition(other) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

    expect(others.every((each, index) => follows([first, ...others][index], each))).toBe(true);
  });

  it('say which ones are reviewed', () => {
    showFile(aroundAPick(), 'p');
    press(inPanel('Mark as reviewed'));

    expect(rowTexts()[0]).toMatch(/^✓ p1 function, changed, reviewed/u);
    expect(rowTexts()[1]).toMatch(/^p2 function, changed \+/u);
  });

  it('go when “Next” or a link leads elsewhere, and come back with “Back”, which picks the piece', () => {
    showFile(aroundAPick(), 'p');
    press(inPanel(/^Next: /u));

    expect(title()).toBe('p2');
    expect(hasList()).toBe(false);

    press(fileNamed('p'));
    press(inPanel(/^o1\b/u));

    expect(title()).toBe('o1');
    expect(hasList()).toBe(false);

    press(inPanel(/^Back to/u));

    expect(openRows()).toEqual(['p1']);
    expect(status()).toMatch(/^p1: /u);
  });

  it('come back with “Back” to the piece that was opened from them, picked by itself', () => {
    showFile(aroundAPick(), 'p');
    pressRow(1);
    press(
      within(panel())
        .getByRole('group', { name: 'Code and its links' })
        .querySelector<HTMLElement>('.code-links li button') ?? document.body,
    );

    expect(hasList()).toBe(false);

    press(inPanel(/^Back to/u));

    expect(openRows()).toEqual(['p2']);
    expect(status()).toMatch(/^p2: /u);
  });

  it('make room for those of another file, and go with the panel and the reading order', () => {
    showFile(aroundAPick(), 'p');
    pressRow(2);
    press(fileNamed('b'));

    expect(rows()).toHaveLength(5);
    expect(openRows()).toEqual(['b1']);

    press(inPanel('Reading order'));

    expect(hasList()).toBe(false);

    press(fileNamed('b'));
    press(inPanel('Close'));
    press(screen.getByRole('button', { name: 'Code panel' }));

    expect(hasList()).toBe(false);
  });

  it('are not listed for a file with one piece', () => {
    showFile(aroundAPick(), 'n');

    expect(title()).toBe('n1');
    expect(hasList()).toBe(false);
  });

  it('stay as they are when a box is pressed', () => {
    showFile(aroundAPick(), 'p');
    pressRow(1);

    const before = panel().innerHTML;

    press(stopNamed(/^Group b\d, /u));

    expect(status()).toMatch(/^b\d: /u);
    expect(panel().innerHTML).toBe(before);
  });

  it('stay in full screen, on the other maps, and on the way back', () => {
    showFile(linkedFiles(['a', 'b'], 'a/a1 > b/b1'), 'a');
    pressRow(1);
    press(inPanel('Full screen'));

    expect(openRows()).toEqual(['a2']);

    pressRow(0);
    press(inPanel('Back to the map'));

    expect(openRows()).toEqual(['a1']);

    for (const name of ['By folder', 'Boxes of files', 'Boxes of files']) {
      const wasOn = tool('Group', name).getAttribute('aria-pressed') === 'true';

      press(tool('Group', name));

      expect(tool('Group', name).getAttribute('aria-pressed'), name).toBe(String(!wasOn));

      expect(openRows(), name).toEqual(['a1']);
    }
  });
});
