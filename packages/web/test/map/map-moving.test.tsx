import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { bigChange } from '../helpers/big-change.js';
import {
  movingMap,
  onScreen,
  pathButton,
  press,
  showStories,
  stopNamed,
  tabTo,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import {
  fullStep,
  modified,
  packageOf,
  sharedStep,
  story,
  symbolAt,
} from '../helpers/review-package.js';

/** The library takes a window without a size, such as jsdom's, for one of 500 by 500. */
const WINDOW = 500;
const MARGIN = 24;
const ZOOM_BUTTONS = 48;
const CLOSED_STORY = 66;

const at = (name: string) => modified(symbolAt('src/a.ts', name));

const SMALL = packageOf({ stories: [story(at('one'), fullStep(at('two'), 1))] });

const LONG_STORY = story(at('a'), fullStep(at('b'), 1), fullStep(at('c'), 2), fullStep(at('d'), 3));

const WIDE = packageOf({
  stories: [
    LONG_STORY,
    story(at('e'), fullStep(at('f'), 1), sharedStep(symbolAt('src/a.ts', 'd'), 1)),
    story(at('g')),
  ],
});

function isInView(stop: HTMLElement): boolean {
  return onScreen(stop).every((edge) => edge >= MARGIN && edge <= WINDOW - MARGIN);
}

const zoomTools = (): string[] =>
  [...screen.getByRole('group', { name: 'Zoom' }).querySelectorAll('button')].map(
    (button) => button.textContent,
  );

afterEach(() => {
  cleanup();
});

describe('map: the first view', () => {
  it('is the whole map when that can be read, and else its top left at full size', () => {
    showStories(SMALL);

    const whole = viewNow();

    expect(whole).toMatchObject({ x: MARGIN, y: MARGIN });
    expect(whole.zoom).toBeGreaterThan(0.6);
    expect(whole.zoom).toBeLessThan(1);
    expect(onScreen(stopNamed(/^two/))[2]).toBeLessThanOrEqual(WINDOW - MARGIN);
    cleanup();

    showStories(WIDE);

    expect(viewNow()).toEqual({ x: MARGIN, y: MARGIN, zoom: 1 });
  });
});

describe('map: moving and zooming', () => {
  it('zooms with its buttons, which say how far it is zoomed', () => {
    showStories(packageOf({ stories: [LONG_STORY] }));

    expect(zoomTools()).toEqual(['−', '100%', '+', 'Whole map']);

    press(tool('Zoom', 'Zoom in'));

    expect(viewNow().zoom).toBeCloseTo(1.2);
    expect(zoomTools()[1]).toBe('120%');

    press(tool('Zoom', 'Zoom to 100%, now 120%'));
    press(tool('Zoom', 'Zoom out'));

    expect(viewNow().zoom).toBeCloseTo(1 / 1.2);

    press(tool('Zoom', 'Whole map'));

    expect(viewNow()).toMatchObject({ x: MARGIN, y: MARGIN });
    expect(onScreen(stopNamed(/^d,/))[2]).toBeLessThanOrEqual(WINDOW - MARGIN);
    expect(onScreen(stopNamed(/^d,/))[2]).toBeGreaterThan(WINDOW - 3 * MARGIN);
  });

  it('zooms with the events that only Safari has for a pinch, and keeps the page as it is', () => {
    showStories(WIDE);

    const pinch = (type: string, scale: number): boolean =>
      fireEvent(
        stopNamed(/^a$/),
        Object.assign(new Event(type, { bubbles: true, cancelable: true }), { scale }),
      );

    press(tool('Zoom', 'Zoom in'));

    const isLeftToTheBrowser = [pinch('gesturestart', 1), pinch('gesturechange', 1.25)];

    expect(viewNow().zoom).toBeCloseTo(1.5);

    pinch('gesturechange', 0.5);

    expect(viewNow().zoom).toBeCloseTo(0.6);

    pinch('gesturestart', 1);
    pinch('gesturechange', 2);

    expect(viewNow().zoom).toBeCloseTo(1.2);
    expect(isLeftToTheBrowser).toEqual([false, false]);
  });

  it('zooms no further than twice the full size, and out to a tenth', () => {
    showStories(WIDE);

    for (let times = 0; times < 5; times += 1) {
      press(tool('Zoom', 'Zoom in'));
    }

    expect(viewNow().zoom).toBe(2);

    for (let times = 0; times < 20; times += 1) {
      press(tool('Zoom', 'Zoom out'));
    }

    expect(viewNow().zoom).toBe(0.1);
  });

  it.each([
    { keys: 'ArrowLeft', x: 80, y: 0 },
    { keys: 'ArrowRight', x: -80, y: 0 },
    { keys: 'ArrowUp', x: 0, y: 80 },
    { keys: 'ArrowDown', x: 0, y: -80 },
  ])('moves with the arrow keys: $keys', ({ keys, x, y }) => {
    showStories(WIDE);

    const isLeftToTheBrowser = fireEvent.keyDown(movingMap(), { key: keys });

    expect(isLeftToTheBrowser).toBe(false);
    expect(viewNow()).toEqual({ x: MARGIN + x, y: MARGIN + y, zoom: 1 });
  });

  it('zooms with plus, minus and 0, also when a card has the focus', () => {
    showStories(WIDE);

    const card = stopNamed(/^a$/);

    fireEvent.keyDown(card, { key: '+' });
    fireEvent.keyDown(card, { key: '=' });

    expect(viewNow().zoom).toBeCloseTo(1.44);

    fireEvent.keyDown(movingMap(), { key: '-' });

    expect(viewNow().zoom).toBeCloseTo(1.2);

    fireEvent.keyDown(movingMap(), { key: '0' });

    expect(viewNow().zoom).toBe(1);
  });

  it('leaves other keys, and keys with Ctrl, Cmd or Alt, to the browser', () => {
    showStories(WIDE);

    const before = viewNow();
    const left = [
      { key: 'a' },
      { key: 'Tab' },
      { key: 'Enter' },
      { key: 'ArrowLeft', altKey: true },
      { key: '0', ctrlKey: true },
      { key: '+', metaKey: true },
    ].map((keys) => fireEvent.keyDown(movingMap(), keys));

    expect(left).toEqual([true, true, true, true, true, true]);
    expect(viewNow()).toEqual(before);
    expect(fireEvent.keyDown(movingMap(), { key: '0' })).toBe(false);
  });

  it('leaves Space to the browser, which scrolls the page with it or presses a button', () => {
    showStories(WIDE);

    const space = { key: ' ', code: 'Space' };

    expect(fireEvent.keyDown(stopNamed(/^a$/), space)).toBe(true);
    expect(fireEvent.keyDown(movingMap(), space)).toBe(true);
  });

  it('zooms out until the whole of a large map is there, and no further', () => {
    showStories(bigChange(15));
    press(tool('Stories', 'Open all'));
    press(tool('Zoom', 'Whole map'));

    const { zoom } = viewNow();

    expect(zoom).toBeLessThan(0.1);

    press(tool('Zoom', 'Zoom in'));
    press(tool('Zoom', 'Zoom out'));
    press(tool('Zoom', 'Zoom out'));

    expect(viewNow().zoom).toBeCloseTo(zoom, 5);
  });

  it('can have the focus itself, with a name and how to move it', () => {
    showStories(WIDE);

    const map = screen.getByRole('application', { name: 'Map', description: /arrow keys/i });

    expect(map.tabIndex).toBe(0);
  });
});

describe('map: what stays where it is on the screen', () => {
  it('is the title of a story that is opened or closed', () => {
    showStories(WIDE);
    press(tool('Stories', 'Close all'));
    fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });

    const title = stopNamed('Story 2: e');
    const [left, top] = onScreen(title);
    const placeOnMap = title.closest(SHARED_PARTS.box)?.getAttribute('style');

    press(title);

    expect(title.closest(SHARED_PARTS.box)?.getAttribute('style')).not.toBe(placeOnMap);
    expect(onScreen(title).slice(0, 2)).toEqual([left, top]);

    press(title);

    expect(onScreen(title).slice(0, 2)).toEqual([left, top]);
  });

  it('is the title of any closed story that is opened to follow its path', () => {
    for (const number of [1, 2, 3]) {
      showStories(WIDE);
      press(tool('Stories', 'Close all'));

      const title = stopNamed(new RegExp(`^Story ${String(number)}:`, 'u'));
      const before = onScreen(title).slice(0, 2);

      press(pathButton(number));

      expect(title.getAttribute('aria-expanded')).toBe('true');
      expect(onScreen(title).slice(0, 2)).toEqual(before);
      cleanup();
    }
  });

  it('is the same after the path of an open story was picked, which moves nothing', () => {
    const viewAfter = (picked: readonly number[]): ReturnType<typeof viewNow> => {
      cleanup();
      showStories(WIDE);
      fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });
      picked.forEach((number) => {
        press(pathButton(number));
      });
      press(tool('Cards', 'Detailed'));

      return viewNow();
    };

    const view = viewAfter([]);

    expect([1, 2, 3].map((number) => viewAfter([number]))).toEqual([view, view, view]);
  });

  it('is the card nearest the middle of the window when all cards change', () => {
    showStories(WIDE);
    fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });

    const before = ['b', 'e', 'f'].map((name) => onScreen(stopNamed(new RegExp(`^${name}`, 'u'))));

    press(tool('Cards', 'Detailed'));

    const after = ['b', 'e', 'f'].map((name) => onScreen(stopNamed(new RegExp(`^${name}`, 'u'))));

    expect(after[1]?.slice(0, 2)).not.toEqual(before[1]?.slice(0, 2));
    expect(after[2]?.slice(0, 2)).toEqual(before[2]?.slice(0, 2));
  });
});

describe('map: a closed story that gets the focus', () => {
  it('comes into view as a whole, with what it says below its title', () => {
    showStories(WIDE);
    press(stopNamed('Story 1: a'));

    const title = stopNamed('Story 1: a');

    for (let times = 0; times < 5; times += 1) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowUp' });
    }

    const top = onScreen(title)[1] ?? NaN;

    expect(top).toBeGreaterThan(WINDOW - ZOOM_BUTTONS - CLOSED_STORY);
    expect(top).toBeLessThan(WINDOW - ZOOM_BUTTONS);

    tabTo(title);

    expect(onScreen(title)[1]).toBe(WINDOW - ZOOM_BUTTONS - MARGIN - CLOSED_STORY);
  });
});

describe('map: a story that is closed while its title is out of sight', () => {
  it('brings the title into view, so that the focus and the map stay in sight', () => {
    showStories(WIDE);

    const title = stopNamed('Story 1: a');

    tabTo(title);

    for (let times = 0; times < 8; times += 1) {
      fireEvent.keyDown(title, { key: 'ArrowDown' });
    }

    expect(onScreen(title)[1]).toBeLessThan(-100);

    press(title);

    expect(title.getAttribute('aria-expanded')).toBe('false');
    expect(isInView(title)).toBe(true);
  });

  it('comes back as a whole, with what it says below its title', () => {
    showStories(WIDE);

    const title = stopNamed('Story 1: a');

    for (let times = 0; times < 6; times += 1) {
      fireEvent.keyDown(title, { key: 'ArrowUp' });
    }

    expect(onScreen(title)[1]).toBeGreaterThan(WINDOW);

    press(title);

    expect(onScreen(title)[1]).toBe(WINDOW - ZOOM_BUTTONS - MARGIN - CLOSED_STORY);
  });
});

describe('map: what stays put after a story was opened or closed', () => {
  it('is again the card nearest the middle, for the next change', () => {
    showStories(WIDE);
    fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
    press(stopNamed('Story 3: g'));

    const before = onScreen(stopNamed(/^f/)).slice(0, 2);

    press(tool('Cards', 'Detailed'));

    expect(onScreen(stopNamed(/^f/)).slice(0, 2)).toEqual(before);
  });
});

describe('map: the card to go to', () => {
  it('gets the focus and comes into view, once', () => {
    showStories(WIDE);

    const card = stopNamed('d, read from c');

    expect(isInView(card)).toBe(false);

    press(stopNamed(/^d, in story 1/));

    expect(document.activeElement).toBe(card);
    expect(isInView(card)).toBe(true);

    const button = tool('Cards', 'Detailed');

    button.focus();
    press(button);

    expect(document.activeElement).toBe(button);
  });

  it('gets it also in a story that was closed', () => {
    showStories(WIDE);
    press(stopNamed('Story 1: a'));
    press(stopNamed(/^d, in story 1/));

    expect(document.activeElement).toBe(stopNamed('d, read from c'));
  });

  it('comes into view above the zoom buttons', () => {
    showStories(WIDE);

    const card = stopNamed(/^g/);

    tabTo(card);

    expect(onScreen(card)[3]).toBe(WINDOW - ZOOM_BUTTONS - MARGIN);
  });

  it('stays where the reviewer moved it when the window loses the focus and gets it back', () => {
    showStories(WIDE);

    const card = stopNamed(/^c,/);

    tabTo(card);

    for (let times = 0; times < 6; times += 1) {
      fireEvent.keyDown(card, { key: 'ArrowDown' });
    }

    const moved = viewNow();

    expect(isInView(card)).toBe(false);

    fireEvent.blur(card);
    fireEvent.focus(card);

    expect(viewNow()).toEqual(moved);

    tabTo(stopNamed(/^d, read/));
    tabTo(card);

    expect(isInView(card)).toBe(true);

    tabTo(tool('Zoom', 'Zoom in'));

    for (let times = 0; times < 6; times += 1) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });
    }

    expect(isInView(card)).toBe(false);

    tabTo(card);

    expect(isInView(card)).toBe(true);
  });

  it('comes into view when the keyboard stops at it, and stays put for a click', () => {
    showStories(WIDE);

    const clicked = stopNamed('d, read from c');

    clicked.matches = () => false;
    act(() => {
      clicked.focus();
    });

    expect(viewNow()).toEqual({ x: MARGIN, y: MARGIN, zoom: 1 });

    for (const name of [/^c,/, 'Story 3: g'] as const) {
      const stop = stopNamed(name);

      expect(isInView(stop)).toBe(false);

      tabTo(stop);

      expect(isInView(stop)).toBe(true);
    }
  });
});
