import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standInForAnimations, type AskedAnimation } from '../helpers/animations.js';
import { HIGHEST_ZOOM } from '../../src/map/view.js';
import { STROKE } from '../../src/ui/values.js';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { hostOf } from '../helpers/host.js';
import { linkedFiles } from '../helpers/linked-files.js';
import {
  goToFiles,
  goToFolders,
  goToStories,
  inPanel,
  movingMap,
  nextInPanel,
  openView,
  press,
  pressLine,
  showMap,
  showStories,
  status,
  stopNamed,
  viewNow,
} from '../helpers/map-page.js';
import { goToSection, openMap, waitForMap } from '../helpers/map-of-app.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { ReaderWish, readerWishes } from '../helpers/reader-wishes.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

const NAME = 'Shimmer';
const { glow, group, layerOfLines, light, lineOfBoxes } = SHARED_PARTS;

const lightButton = (): HTMLElement => within(openView()).getByRole('switch', { name: NAME });

/** In “View”, where there is one. */
const hasButton = (): boolean => {
  if (screen.queryByRole('button', { name: 'View' }) !== null) {
    openView();
  }

  return screen.queryByRole('switch', { name: NAME }) !== null;
};

const isOn = (): boolean => lightButton().getAttribute('aria-checked') === 'true';

function showGroups(): void {
  showMap(aroundAPick());
}

const boxStop = (code: string): HTMLElement => stopNamed(new RegExp(`^Group ${code}, `, 'u'));
const fileStop = (name: string): HTMLElement => stopNamed(new RegExp(`^src/${name}\\.ts, `, 'u'));

const all = (selector: string): HTMLElement[] => [
  ...movingMap().querySelectorAll<HTMLElement>(selector),
];
const inLayer = (layer: string): HTMLElement[] =>
  all(`[data-light="${layer}"], [data-light="${layer}"] *`);
const pathsOf = (selector: string): Set<string | null> =>
  new Set(all(selector).map((path) => path.getAttribute('d')));
const linesIn = (strength: string): Set<string | null> =>
  pathsOf(`${layerOfLines}[data-strength="${strength}"] > ${lineOfBoxes} > path:first-child`);

type Numbers = [left: number, top: number, width: number, height: number];

const placeOf = ({ style }: HTMLElement): Numbers => [
  parseFloat(style.left),
  parseFloat(style.top),
  parseFloat(style.width),
  parseFloat(style.height),
];
const places = (elements: readonly HTMLElement[]): string[] => [
  ...new Set(elements.map((element) => placeOf(element).join(' '))),
];
const boxAround = (name: string): HTMLElement | null => fileStop(name).closest<HTMLElement>(group);
const boxPlace = (name: string): string => placeOf(boxAround(name) ?? document.body).join(' ');

/** Where the light flashes for a moment, and where the band passes. */
const litFrames = (): string[] => places(inLayer('frames').slice(1));

let asked: AskedAnimation[] = [];

const running = (): AskedAnimation[] => asked.filter(({ wasStopped }) => !wasStopped);

const UNTIL_A_MOVE_IS_OVER = 300;

const rest = async (): Promise<void> => {
  await act(async () => new Promise((resolve) => setTimeout(resolve, UNTIL_A_MOVE_IS_OVER)));
};

const passTime = (time: number): void => {
  act(() => {
    vi.advanceTimersByTime(time);
  });
};

const inMap = { clientX: 200, clientY: 100, bubbles: true, cancelable: true };

const wheel = (isZoom: boolean): void => {
  fireEvent.wheel(boxStop('p1'), { ...inMap, deltaY: -40, ctrlKey: isZoom });
};

const pinch = (type: string, scale: number): void => {
  fireEvent(boxStop('p1'), Object.assign(new Event(type, inMap), { scale }));
};

const pressKey = (key: string): void => {
  fireEvent.keyDown(movingMap(), { key });
};

const pressTool = (name: string): void => {
  press(screen.getByRole('button', { name: new RegExp(`^${name}`, 'u') }));
};

beforeEach(() => {
  readerWishes();
  asked = standInForAnimations();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('the button for the moving light', () => {
  it('is there on the map with boxes of files, and on at first', () => {
    showGroups();

    expect(isOn()).toBe(true);
  });

  it('is off after a press, and on again after another one', () => {
    showGroups();
    press(lightButton());

    expect(isOn()).toBe(false);

    press(lightButton());

    expect(isOn()).toBe(true);
  });

  it('stays off after a visit to the overview and to another map', async () => {
    await openMap(hostOf(aroundAPick()));
    press(lightButton());
    await goToSection('Overview', 'feat/order-refunds');
    await goToSection('Map', 'Map of the change');
    await waitForMap();

    expect(isOn()).toBe(false);

    goToStories();
    goToFiles();

    expect(isOn()).toBe(false);
  });

  it('is not there by story, nor by folder', () => {
    showStories(aroundAPick());

    expect(hasButton()).toBe(false);

    goToFolders();

    expect(hasButton()).toBe(false);
  });

  it('comes last in “View”, so that it moves nothing there', () => {
    showGroups();

    const names = [...openView().querySelectorAll('button')].map(({ textContent }) => textContent);

    expect(names).toEqual(['Compact', 'Detailed', 'System', 'Light', 'Dark', NAME]);
  });

  it.each(Object.values(ReaderWish))('is not there for a reader with %s', (wish) => {
    readerWishes(wish);
    showGroups();

    expect(hasButton()).toBe(false);
  });

  it('goes and comes back with that wish while the page is open, and is as it was', () => {
    showGroups();
    press(lightButton());

    for (const wish of Object.values(ReaderWish)) {
      readerWishes(wish);

      expect(hasButton()).toBe(false);

      readerWishes();

      expect(isOn()).toBe(false);
    }
  });
});

describe('the light on the map', () => {
  it('is not there before something is picked', () => {
    showGroups();

    expect(all(light)).toEqual([]);
    expect(asked).toEqual([]);
  });

  it('passes over a box, along each line in full strength, and over the boxes at their ends', () => {
    showGroups();
    press(boxStop('p1'));

    expect(all(light).map(({ dataset }) => dataset.light)).toEqual(['glow', 'lines', 'frames']);
    expect(linesIn('full').size).toBeGreaterThan(2);
    expect(pathsOf('[data-light="lines"] path')).toEqual(linesIn('full'));
    expect(litFrames().sort()).toEqual(['p', 'u', 'o', 'b', 't'].map(boxPlace).sort());
  });

  it('leaves what is further on still', () => {
    showGroups();
    press(boxStop('p1'));

    const further = linesIn('further');

    expect(further.size).toBeGreaterThan(0);
    expect([...pathsOf('[data-light="lines"] path')].filter((path) => further.has(path))).toEqual(
      [],
    );
    expect(litFrames()).not.toContain(boxPlace('w'));
    expect(litFrames()).not.toContain(boxPlace('d'));
  });

  it('passes over a picked file, and over the frame of the box around it', () => {
    showGroups();
    press(fileStop('p'));

    const [file, around] = [fileStop('p'), boxAround('p')];
    const [left, top, width, height] = placeOf(file);
    const [boxLeft, boxTop] = placeOf(around ?? document.body);
    const inBox = [boxLeft + left, boxTop + top].map((place) => place + STROKE.frame);
    const onGlow = all('[data-light="glow"]');

    expect(onGlow.map((each) => each.closest(group))).toEqual([around]);
    expect(onGlow.map((each) => each.dataset.on)).toEqual(['card']);
    expect(litFrames()).toContain([...inBox, width, height].join(' '));
    expect(litFrames()).toContain(boxPlace('p'));
  });

  it('passes over the square of a card that is picked in a closed box, and not over its file', () => {
    showGroups();
    press(fileStop('p'));
    press(nextInPanel());

    const [file, around] = [fileStop('p'), boxAround('p')];
    const [square] = all(SHARED_PARTS.pickedSquare);
    const corners = [around, file, square].map((each) => placeOf(each ?? document.body));
    const inMap = [0, 1].map((side) =>
      corners.reduce((sum, corner) => sum + (corner[side] ?? NaN), 2 * STROKE.frame),
    );
    const onGlow = all('[data-light="glow"]');

    expect(onGlow.map((each) => [each.dataset.on, each.closest('button')])).toEqual([
      ['square', file],
    ]);
    expect(litFrames()).toContain([...inMap, 9, 9].join(' '));
    expect(litFrames()).toContain(boxPlace('p'));
    expect(
      litFrames().filter((place) => place.endsWith(` ${placeOf(file).slice(2).join(' ')}`)),
    ).toEqual([]);
  });

  it('lies above the lines and below the boxes, and its frames above the boxes', () => {
    showGroups();
    press(boxStop('p1'));

    const order = all(`${layerOfLines}, ${light}, ${group}`).map(
      ({ dataset }) => dataset.light ?? dataset.kind ?? 'line',
    );

    expect(order.filter((each, index) => each !== order[index - 1])).toEqual([
      'glow',
      'line',
      'lines',
      'group',
      'frames',
    ]);
  });

  it('has one start and one length for all its parts', () => {
    showGroups();
    press(boxStop('p1'));

    expect(new Set(asked.map(({ startTime }) => startTime)).size).toBe(1);
    expect(asked[0]?.startTime).toBeGreaterThan(0);
    expect(new Set(asked.map(({ options }) => options.duration)).size).toBe(1);
  });

  it('starts anew for another pick, and goes on when the same box is pressed again', () => {
    showGroups();
    press(boxStop('p1'));

    const first = running();

    press(boxStop('p1'));

    expect(running()).toEqual(first);

    press(boxStop('o1'));

    expect(first.every(({ wasStopped }) => wasStopped)).toBe(true);
    expect(running().length).toBeGreaterThan(0);
  });

  it('is not there for a pick without a card, which has no place and no line in full', () => {
    showMap(linkedFiles(['a', 'b'], 'a/a1 > x/x', 'x/x > b/b1'));
    press(fileStop('a'));

    expect(all(light)).toHaveLength(3);

    press(inPanel(/^x\b/u));
    press(inPanel(/^b1\b/u));
    press(inPanel(/^Back/u));

    while (!status().startsWith('x: ')) {
      press(inPanel(/^x\b/u));
    }

    expect(all(light)).toEqual([]);
  });

  it('runs both ways on a picked link, in the color of the line', () => {
    showGroups();
    press(fileStop('p'));
    press(inPanel('line 3: p1 references b3'));

    const onLines = all('[data-light="lines"] > g');

    expect(all('[data-light="glow"]')).toEqual([]);
    expect(pathsOf('[data-light="lines"] path')).toEqual(linesIn('full'));
    expect(onLines).toHaveLength(2);
    expect(
      onLines.every(({ style }) => style.getPropertyValue('--light-color').includes('var(--path)')),
    ).toBe(true);
    expect(litFrames().sort()).toEqual([boxPlace('p'), boxPlace('b')].sort());
  });

  it('runs along a line that is pressed, over the frames of its two boxes and nothing else', () => {
    showGroups();
    pressLine(0);

    expect(all('[data-light="glow"]')).toEqual([]);
    expect(pathsOf('[data-light="lines"] path')).toEqual(linesIn('full'));
    expect(linesIn('full').size).toBe(1);
    expect(litFrames().sort()).toEqual([boxPlace('p'), boxPlace('b')].sort());
  });

  it('keeps its speed on the screen once the map rests at another zoom, and is out until then', async () => {
    showGroups();
    press(boxStop('p1'));
    await waitFor(() => {
      expect(viewNow().zoom).toBeGreaterThan(0);
    });
    await new Promise((resolve) => setTimeout(resolve, 300));

    const before = running();
    const { zoom } = viewNow();

    press(screen.getByRole('button', { name: 'Zoom in' }));

    expect(viewNow().zoom).toBeGreaterThan(zoom);
    expect(running()).toEqual([]);

    await waitFor(() => {
      expect(before.every(({ wasStopped }) => wasStopped)).toBe(true);
    });
    await rest();

    const seenFor = ([first]: AskedAnimation[]): number => Number(first?.steps[1]?.offset);

    expect(seenFor(running())).toBeGreaterThan(seenFor(before));
  });

  it.each([
    [
      'the wheel with Ctrl, as for a pinch',
      () => {
        wheel(true);
      },
    ],
    [
      'a pinch in Safari',
      () => {
        pinch('gesturestart', 1);
        pinch('gesturechange', 1.1);
      },
    ],
    ...['+', '=', '-', '0'].map((key): [string, () => void] => [
      `the key ${key}`,
      () => {
        pressKey(key);
      },
    ]),
    ...['Zoom in', 'Zoom out', 'Zoom to 100%', 'Whole map'].map((name): [string, () => void] => [
      `the button ${name}`,
      () => {
        pressTool(name);
      },
    ]),
  ])('goes out with the first step of a zoom, and starts anew after it: %s', async (_, zoom) => {
    showGroups();
    press(boxStop('p1'));
    pressTool('Zoom in');
    await rest();

    const [{ zoom: before }, framed] = [viewNow(), all(glow).length];
    const lastStart = Number(running()[0]?.startTime);

    expect(all(light)).toHaveLength(3);

    zoom();

    expect(viewNow().zoom).not.toBe(before);
    expect(all(light)).toEqual([]);
    expect(running()).toEqual([]);
    expect(framed).toBeGreaterThan(0);
    expect(all(glow)).toHaveLength(framed);
    expect(status()).toContain('p1: ');
    expect(isOn()).toBe(true);

    await rest();

    expect(all(light)).toHaveLength(3);
    expect(Number(running()[0]?.startTime)).toBeGreaterThan(lastStart);
  });

  it('stays out as long as the zoom goes on, also when the map was moved right before it', () => {
    showGroups();
    press(boxStop('p1'));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    wheel(false);

    expect(all(light)).toHaveLength(3);

    for (let step = 0; step < 6; step += 1) {
      wheel(true);

      expect(all(light)).toEqual([]);

      passTime(60);

      expect(all(light)).toEqual([]);
    }

    passTime(UNTIL_A_MOVE_IS_OVER);

    expect(all(light)).toHaveLength(3);
  });

  it('goes on when the map can’t be zoomed any further', async () => {
    showGroups();
    press(boxStop('p1'));

    while (viewNow().zoom < HIGHEST_ZOOM) {
      pressTool('Zoom in');
    }

    await rest();

    const before = running();

    pressTool('Zoom in');
    await rest();

    expect(before.length).toBeGreaterThan(0);
    expect(running()).toEqual(before);
  });

  it.each([
    ['a box', (): HTMLElement => boxStop('p1')],
    ['a file', (): HTMLElement => fileStop('p')],
  ])(
    'goes on in all its parts when the map is moved or the code panel opens: %s',
    async (_, stop) => {
      showGroups();
      press(stop());
      await new Promise((resolve) => setTimeout(resolve, 300));

      const before = running();
      const { x } = viewNow();

      fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
      await new Promise((resolve) => setTimeout(resolve, 300));

      expect(viewNow().x).not.toBe(x);

      press(screen.getByRole('button', { name: 'Code panel' }));

      expect(before.length).toBeGreaterThan(0);
      expect(before.filter(({ wasStopped }) => wasStopped)).toEqual([]);
      expect(running()).toHaveLength(before.length);
    },
  );

  it('has its right speed at once when the reviewer comes back to a map that was zoomed', async () => {
    showGroups();
    press(boxStop('p1'));
    press(screen.getByRole('button', { name: 'Zoom in' }));
    await waitFor(() => {
      expect(asked.some(({ wasStopped }) => wasStopped)).toBe(true);
    });
    await rest();

    const timesOf = (all: AskedAnimation[]): unknown[] =>
      all.map(({ steps, options }) => ({ steps, duration: options.duration }));
    const before = timesOf(running());

    goToStories();
    goToFiles();

    expect(before.length).toBeGreaterThan(0);
    expect(timesOf(running())).toEqual(before);
  });

  const expectNothingLeft = (): void => {
    expect(document.querySelectorAll(light)).toHaveLength(0);
    expect(asked.length).toBeGreaterThan(0);
    expect(running()).toEqual([]);
  };

  it('leaves nothing after “Clear”', () => {
    showGroups();
    press(boxStop('p1'));
    press(screen.getByRole('button', { name: 'Clear' }));
    expectNothingLeft();
  });

  it('leaves nothing after the button, which brings it back', () => {
    showGroups();
    press(fileStop('p'));
    press(lightButton());
    expectNothingLeft();
    press(lightButton());

    expect(all(light)).toHaveLength(3);
    expect(running().length).toBeGreaterThan(0);
  });

  it('leaves nothing on another map and in another section, and is back after it', async () => {
    await openMap(hostOf(aroundAPick()));
    press(boxStop('p1'));
    goToStories();
    expectNothingLeft();
    goToFiles();

    expect(all(light)).toHaveLength(3);

    await goToSection('Overview', 'feat/order-refunds');
    expectNothingLeft();
  });

  it.each(Object.values(ReaderWish))('is never there for a reader with %s', (wish) => {
    readerWishes(wish);
    showGroups();
    press(boxStop('p1'));

    expect(all(light)).toEqual([]);
    expect(asked).toEqual([]);

    readerWishes();

    expect(all(light)).toHaveLength(3);

    readerWishes(wish);
    expectNothingLeft();
  });
});
