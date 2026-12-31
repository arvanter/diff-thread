import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FrameState } from '../../src/ui/frame.js';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { found } from '../helpers/found.js';
import {
  boxesOnMap,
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

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

const { boxTitle, file, frameOfLine, glow, group, lineOfBoxes, lineThatStandsOut, wordsOnLine } =
  SHARED_PARTS;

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

const countOf = (selector: string, state: FrameState): number =>
  all(`${selector}[data-is-${state}="true"]`).length;

function showBoxes(): void {
  showMap(aroundAPick());
  press(tool('Group', 'Boxes of files'));
}

const clear = (): HTMLElement => screen.getByRole('button', { name: 'Clear' });

function expectPickedLine(): void {
  expect(status()).toBe('b3 and p1, 5 links');
  expect(countOf(lineOfBoxes, FrameState.picked)).toBe(1);
  expect(countOf(lineOfBoxes, FrameState.dimmed)).toBe(all(lineOfBoxes).length - 1);
  expect(endsAmong(boxTitle)).toEqual(['b3', 'p1']);
  expect(endsAmong(file)).toEqual(['src/b.ts', 'src/p.ts']);
  expect(countOf(file, FrameState.dimmed)).toBe(all(file).length - 2);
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
    expect(countOf(lineOfBoxes, FrameState.picked)).toBe(0);
    expect(countOf(file, FrameState.dimmed)).toBe(0);
    expect(isOpen()).toBe(true);
    expect(inPanel('p1 references b3')).toBeDefined();
  });
});

const mouseOn = (index: number): void => {
  fireEvent.pointerEnter(found(pressableLines()[index]));
};

const mouseOff = (index: number): void => {
  fireEvent.pointerLeave(found(pressableLines()[index]));
};

/** The line itself, as it is drawn a second time. */
const standingLine = (): Element | null | undefined =>
  all(lineThatStandsOut)[0]?.querySelector(lineOfBoxes);
const pathOf = (line: Element | null | undefined): string | null | undefined =>
  line?.querySelector('path')?.getAttribute('d');
const pathToPress = (index: number): string | null | undefined =>
  pressableLines()[index]?.getAttribute('d');

const placeOfBox = (name: string): number[] | undefined =>
  boxesOnMap(`${group}[aria-label^="Group ${name}, "]`)[0];

describe('the mouse on a line between boxes', () => {
  it('makes it stand out with both its boxes, until the mouse leaves it', () => {
    showBoxes();
    expect(all(lineThatStandsOut)).toEqual([]);

    mouseOn(TO_B);

    expect(all(lineThatStandsOut)).toHaveLength(1);
    expect(pathOf(standingLine())).toBe(pathToPress(TO_B));
    expect(boxesOnMap(frameOfLine)).toEqual([placeOfBox('b3'), placeOfBox('p1')]);

    mouseOff(TO_B);

    expect(all(lineThatStandsOut)).toEqual([]);
    expect(all(frameOfLine)).toEqual([]);
  });

  it('goes from one line to the next', () => {
    showBoxes();
    mouseOn(TO_B);
    mouseOff(TO_B);
    mouseOn(TO_B + 1);

    expect(all(lineThatStandsOut)).toHaveLength(1);
    expect(pathOf(standingLine())).toBe(pathToPress(TO_B + 1));
  });

  it('leaves the pick and the line below as they are', () => {
    showBoxes();
    press(all(boxTitle)[0] as HTMLElement);

    const layers = (): string[] => all(SHARED_PARTS.layerOfLines).map((each) => each.outerHTML);
    const [before, words] = [layers(), status()];

    mouseOn(TO_B);

    expect(layers()).toEqual(before);
    expect(status()).toBe(words);
    expect(standingLine()?.getAttribute('data-is-pointed')).toBe('true');
  });

  it('gives no other frame to a box that has the one of a pick', () => {
    showBoxes();
    press(stopNamed(/^Group p1, /u));
    mouseOn(TO_B);
    expect(boxesOnMap(frameOfLine)).toEqual([placeOfBox('b3')]);

    press(stopNamed(/^src\/p\.ts, /u));
    expect(boxesOnMap(frameOfLine)).toEqual([placeOfBox('b3')]);

    pressLine(TO_B);
    expect(standingLine()?.getAttribute('data-is-picked')).toBe('true');
    expect(all(frameOfLine)).toEqual([]);
  });

  it('is forgotten with other cards, where the line runs elsewhere', () => {
    showBoxes();
    mouseOn(TO_B);
    press(tool('Cards', 'Detailed'));
    expect(all(lineThatStandsOut)).toEqual([]);
    expect(all(frameOfLine)).toEqual([]);

    press(tool('Cards', 'Compact'));
    expect(all(lineThatStandsOut)).toEqual([]);
  });

  it('comes back there with the next move of a mouse that never left it', () => {
    showBoxes();
    mouseOn(TO_B);
    press(tool('Cards', 'Detailed'));
    fireEvent.pointerMove(found(pressableLines()[TO_B]));

    expect(all(lineThatStandsOut)).toHaveLength(1);
    expect(pathOf(standingLine())).toBe(pathToPress(TO_B));
  });

  it('isn’t there for a finger, which leaves nothing behind that takes it away', () => {
    showBoxes();

    const line = found(pressableLines()[TO_B]);

    fireEvent.pointerEnter(line, { pointerType: 'touch' });
    fireEvent.pointerMove(line, { pointerType: 'touch' });
    expect(all(lineThatStandsOut)).toEqual([]);
  });
});
