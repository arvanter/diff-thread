import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { found } from '../helpers/found.js';
import {
  boxesOnMap,
  inPanel,
  isOpen,
  movingMap,
  panel,
  press,
  pressLine,
  pressableLines,
  showMap,
  status,
  stopNamed,
  tabTo,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

const { boxTitle, file, frameOfLine, group, lineStops, lineThatStandsOut } = SHARED_PARTS;

const all = (selector: string): HTMLElement[] => [
  ...movingMap().querySelectorAll<HTMLElement>(selector),
];
const labelOf = (element: Element | null): string => element?.getAttribute('aria-label') ?? '';

function showBoxes(): void {
  showMap(aroundAPick());
  press(tool('Group', 'Boxes of files'));
}

const linesOf = (box: string): HTMLElement[] =>
  within(screen.getByRole('toolbar', { name: `Lines of ${box}` })).getAllByRole('button');
const names = (box: string): string[] =>
  linesOf(box).map((line) => labelOf(line).split(',')[0] ?? '');
const focused = (): string => labelOf(document.activeElement);
const stopIn = (box: string): HTMLElement =>
  found(linesOf(box).find(({ tabIndex }) => tabIndex === 0));

const key = (name: string, more: object = {}): void => {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: name, ...more });
};

/** Enter on a button, which jsdom doesn't make a click of. */
const enter = (): void => {
  press(document.activeElement as HTMLElement);
};

const P_LINES = ['b3 and p1', 'p1 and u1', 'p1 and o1', 'p1 and t1'];

afterEach(cleanup);

describe('the lines of a box, for the keyboard', () => {
  it('are one stop for Tab, after its files, and the first one has it', () => {
    showBoxes();

    // jsdom finds a list of selectors in another order than that of the page.
    const inOrder = all('*').filter(
      (each) => each.tabIndex === 0 && each.matches(`${boxTitle}, ${file}, ${lineStops} button`),
    );
    const ofP = inOrder.filter((each) => each.closest(group) === stopIn('p1').closest(group));

    expect(ofP.map((each) => labelOf(each).split(',')[0])).toEqual(['p1', 'src/p.ts', 'b3 and p1']);
    expect(all(lineStops)).toHaveLength(all(group).length - 1);
    expect(screen.queryByRole('toolbar', { name: 'Lines of Files on their own' })).toBeNull();
  });

  it('stand in the order of the boxes at the other end, and each is at both its boxes', () => {
    showBoxes();
    expect([...names('p1')].sort()).toEqual([...P_LINES].sort());

    const boxes = all(boxTitle).map((title) => labelOf(title).split(',')[0] ?? '');
    const others = names('p1').map((name) => name.split(' and ').find((each) => each !== 'p1'));

    expect(others).toEqual(boxes.filter((box) => others.includes(box)));

    const everywhere = all(`${lineStops} button`).map(labelOf);

    for (const name of new Set(everywhere)) {
      expect(everywhere.filter((each) => each === name)).toHaveLength(2);
    }
  });

  it('are reached with the arrow keys, which stop at both ends and leave the map there', () => {
    showBoxes();
    tabTo(stopIn('p1'));

    const [first = '', second = '', ...rest] = linesOf('p1').map(labelOf);
    const last = rest.at(-1) ?? '';

    key('ArrowUp');
    expect(focused()).toBe(first);
    key('ArrowDown');
    expect(focused()).toBe(second);
    key('ArrowLeft');
    expect(focused()).toBe(first);
    key('ArrowRight');
    key('ArrowRight');
    key('ArrowRight');
    expect(focused()).toBe(last);

    const before = viewNow();

    key('ArrowDown');
    key('ArrowRight');
    expect(focused()).toBe(last);
    expect(viewNow()).toEqual(before);
  });

  it.each(['ctrlKey', 'metaKey', 'altKey'])('stay where they are with %s', (held) => {
    showBoxes();
    tabTo(stopIn('p1'));

    const [first, before] = [focused(), viewNow()];

    key('ArrowDown', { [held]: true });
    expect(focused()).toBe(first);
    expect(viewNow()).toEqual(before);
  });

  it('keep the stop at the one that was reached last', () => {
    showBoxes();
    tabTo(stopIn('p1'));
    key('ArrowDown');

    const reached = focused();

    tabTo(stopNamed(/^src\/p\.ts, /u));
    expect(labelOf(stopIn('p1'))).toBe(reached);
    expect(linesOf('p1').filter(({ tabIndex }) => tabIndex === 0)).toHaveLength(1);
  });

  it('say how they stand to a pick', () => {
    showBoxes();
    press(stopNamed(/^src\/p\.ts, /u));
    expect(linesOf('p1').map(labelOf)).toContain(
      'b3 and p1, 5 links: p1 references b3 3 times, b3 references p1 2 times, both ways, 1 step away, referenced by 2, references 3',
    );
  });
});

describe('the line with the focus', () => {
  it('stands out with both its boxes, until the focus leaves it', () => {
    showBoxes();
    tabTo(stopIn('p1'));

    expect(all(lineThatStandsOut).map((line) => line.dataset.hasFocus)).toEqual(['true']);
    expect(all(frameOfLine)).toHaveLength(2);

    tabTo(stopNamed(/^src\/p\.ts, /u));
    expect(all(lineThatStandsOut)).toEqual([]);
    expect(all(frameOfLine)).toEqual([]);
  });

  it('stands out with the next key where the browser didn’t show its focus', () => {
    showBoxes();

    const line = stopIn('t1');
    const matches = vi.spyOn(line, 'matches').mockReturnValue(false);

    tabTo(line);
    expect(all(lineThatStandsOut)).toEqual([]);

    key('ArrowDown');
    expect(document.activeElement).toBe(line);
    expect(all(lineThatStandsOut).map((each) => each.dataset.hasFocus)).toEqual(['true']);
    matches.mockRestore();
  });

  it('has the look of the focus when the mouse is on it too, and else both stand out', () => {
    showBoxes();
    tabTo(stopIn('p1'));

    const [first, second] = pressableLines();
    const looks = (): (string | undefined)[] =>
      all(lineThatStandsOut).map((line) => line.dataset.hasFocus);

    fireEvent.pointerEnter(found(first));
    expect(looks()).toEqual(['true']);
    expect(all(frameOfLine)).toHaveLength(2);

    fireEvent.pointerLeave(found(first));
    fireEvent.pointerEnter(found(second));
    expect(looks()).toEqual(['false', 'true']);

    const framed = boxesOnMap(frameOfLine).map(String);

    expect(new Set(framed).size).toBe(framed.length);
  });
});

const heading = (): string => textOf(within(panel()).getByRole('heading', { level: 2 }));

const escapePanel = (): void => {
  fireEvent.keyDown(panel(), { key: 'Escape' });
};

describe('Enter on a line', () => {
  it('lists its links, and Escape on the map lets go of the pick', () => {
    showBoxes();
    tabTo(stopIn('p1'));
    enter();

    expect(heading()).toBe('b3 and p1, 5 links');
    expect(status()).toBe('b3 and p1, 5 links');
    expect(linesOf('p1').map(labelOf)[0]).toMatch(/, picked$/u);

    fireEvent.keyDown(stopIn('p1'), { key: 'Escape' });
    expect(status()).toBe('');
  });
});

/** Opens the line at the box with this name with the keyboard, and gives its button. */
function openWithKeys(name: string, box = 'p1'): HTMLElement {
  const line = found(linesOf(box).find((each) => labelOf(each).startsWith(name)));

  tabTo(line);
  enter();
  expect(isOpen()).toBe(true);

  return line;
}

describe('the way back to a line', () => {
  it.each(['b3', 'p1'])('leads to the button at the box where it was opened: %s', (box) => {
    showBoxes();

    const line = openWithKeys('b3 and p1', box);

    escapePanel();
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(line);
  });

  it.each([
    {
      from: 'its list, with “Close”',
      close: () => {
        press(inPanel('Close'));
      },
    },
    {
      from: 'a link of its list',
      close: () => {
        press(inPanel('p1 references b3'));
        escapePanel();
      },
    },
  ])('leads there from $from', ({ close }) => {
    showBoxes();

    const line = openWithKeys('b3 and p1');

    close();
    expect(document.activeElement).toBe(line);
  });

  it('leads there from the code of a line with one link', () => {
    showBoxes();

    const line = openWithKeys('p1 and u1');

    escapePanel();
    expect(document.activeElement).toBe(line);
  });

  it('leads there from full screen, when the map is drawn anew', () => {
    showBoxes();

    const name = labelOf(openWithKeys('b3 and p1')).split(',')[0];

    press(inPanel('Full screen'));
    press(inPanel('Close'));
    expect(focused().split(',')[0]).toBe(name);
    expect(document.activeElement?.closest(group)).toBe(stopIn('p1').closest(group));
  });

  it('leads to the file of other code that was opened after it', () => {
    showBoxes();
    openWithKeys('b3 and p1');
    press(stopNamed(/^src\/w\.ts, /u));
    escapePanel();
    expect(focused()).toMatch(/^src\/w\.ts, /u);
  });

  it.each([
    { what: 'its first link', open: undefined, card: 'b1' },
    { what: 'the link that is open', open: 'p1 references b3', card: 'p1' },
  ])('leads on another map to the card of $what', ({ open, card }) => {
    showBoxes();
    openWithKeys('b3 and p1');

    if (open !== undefined) {
      press(inPanel(open));
    }

    press(tool('Group', 'Boxes of files'));
    press(tool('Stories', 'Open all'));
    escapePanel();
    expect(focused().split(',')[0]).toBe(card);
  });

  it('is not taken by “Code panel”, which keeps the focus', () => {
    showBoxes();
    openWithKeys('b3 and p1');

    const button = screen.getByRole('button', { name: 'Code panel' });

    tabTo(button);
    press(button);
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('is as before after a press with the mouse, also on a line that was open from the keyboard', () => {
    showBoxes();
    openWithKeys('b3 and p1');
    pressLine(0);
    escapePanel();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Code panel' }));
  });
});
