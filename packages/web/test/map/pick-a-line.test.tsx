import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aroundAPick } from '../helpers/around-a-pick.js';
import {
  inPanel,
  isOpen,
  movingMap,
  press,
  pressLine,
  pressableLines,
  showMap,
  status,
  stopNamed,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { SHARED_PARTS } from '../helpers/parts.js';

const { boxTitle, file, glow, lineOfBoxes, wordsOnLine } = SHARED_PARTS;

/** The line between `src/b.ts` and `src/p.ts`, with five links. */
const TO_B = 0;

const all = (selector: string): Element[] => [...movingMap().querySelectorAll(selector)];
const labelOf = (element: Element): string => element.getAttribute('aria-label') ?? '';

/** Those that say so to a screen reader, by the start of their label. */
const endsAmong = (selector: string): string[] =>
  all(selector)
    .map(labelOf)
    .filter((label) => label.endsWith(', end of the picked line'))
    .map((label) => label.split(', ')[0] ?? '')
    .sort();

const countOf = (selector: string, state: string): number =>
  all(`${selector}[data-is-${state}="true"]`).length;

function showBoxes(): void {
  showMap(aroundAPick());
  press(tool('Group', 'Boxes of files'));
}

const clear = (): HTMLElement => screen.getByRole('button', { name: 'Clear' });

function expectPickedLine(): void {
  expect(status()).toBe('b3 and p1, 5 links');
  expect(countOf(lineOfBoxes, 'picked')).toBe(1);
  expect(countOf(lineOfBoxes, 'dimmed')).toBe(all(lineOfBoxes).length - 1);
  expect(endsAmong(boxTitle)).toEqual(['b3', 'p1']);
  expect(endsAmong(file)).toEqual(['src/b.ts', 'src/p.ts']);
  expect(countOf(file, 'dimmed')).toBe(all(file).length - 2);
  expect(all(glow)).toEqual([]);
  expect(all(wordsOnLine)).toEqual([]);
}

afterEach(cleanup);

describe('a press on a line between boxes', () => {
  it('picks it with both its boxes, and dims all else', () => {
    showBoxes();

    expect(pressableLines()).toHaveLength(all(lineOfBoxes).length);

    pressLine(TO_B);
    expectPickedLine();
  });

  it.each([
    { what: 'a box', pick: () => all(boxTitle)[0] },
    { what: 'a file', pick: () => stopNamed(/^src\/w\.ts, /u) },
  ])('takes the place of $what that is picked', ({ pick }) => {
    showBoxes();
    press(pick() as HTMLElement);
    pressLine(TO_B);
    expectPickedLine();
  });

  it('keeps the frames of only two files once one of its links is open', () => {
    showBoxes();
    pressLine(TO_B);
    press(inPanel('p1 uses b3'));

    expect(status()).toBe('p1 uses b3');
    expect(countOf(lineOfBoxes, 'picked')).toBe(1);
    expect(endsAmong(file)).toEqual(['src/b.ts', 'src/p.ts']);
  });

  it('moves nothing, and leaves what was pressed there', () => {
    showBoxes();

    const [before, pressed] = [viewNow(), pressableLines()[TO_B]];

    pressLine(TO_B);

    expect(viewNow()).toEqual(before);
    expect(pressableLines()[TO_B]).toBe(pressed);
  });

  it('counts once when it is a double one', () => {
    showBoxes();
    fireEvent.click(pressableLines()[TO_B] ?? document.body, { detail: 2 });

    expect(isOpen()).toBe(false);
    expect(status()).toBe('');
  });

  it('stays the pick with other cards', () => {
    showBoxes();
    pressLine(TO_B);
    press(tool('Cards', 'Detailed'));
    expectPickedLine();
  });

  it.each([
    {
      how: 'with “Clear”',
      letGo: () => {
        press(clear());
      },
    },
    {
      how: 'with Escape',
      letGo: () => {
        fireEvent.keyDown(movingMap(), { key: 'Escape' });
      },
    },
  ])('can be let go of $how, and the list stays', ({ letGo }) => {
    showBoxes();
    pressLine(TO_B);
    letGo();

    expect(status()).toBe('');
    expect(countOf(lineOfBoxes, 'picked')).toBe(0);
    expect(countOf(file, 'dimmed')).toBe(0);
    expect(isOpen()).toBe(true);
    expect(inPanel('p1 uses b3')).toBeDefined();
  });
});
