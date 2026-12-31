/// <reference lib="dom" />
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { bigChange } from '../../../web/test/helpers/big-change.js';
import { changeInFolders as smallChangeInFolders } from '../../../web/test/helpers/change-in-folders.js';
import { everyFile } from '../../../web/test/helpers/every-file.js';
import { everyKind } from '../../../web/test/helpers/every-kind.js';
import { linkedFiles } from '../../../web/test/helpers/linked-files.js';
import {
  KindOfLine,
  KINDS_OF_LINE,
  kindOfLine,
  linesOfEachKind,
} from '../../../web/test/helpers/lines-of-each-kind.js';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import { smallChange } from '../../../web/test/helpers/small-change.js';
import { usedByMany } from '../../../web/test/helpers/used-by-many.js';
import { closeBoxes, closeBoxesAfter } from './helpers/close-boxes.js';
import { cutOrCovered } from './helpers/cut-or-covered.js';
import { isFocusInSight } from './helpers/focus-in-sight.js';
import { longestPiece, widthsAlong } from './helpers/line-in-picture.js';
import {
  HIGH,
  boxOf,
  button,
  closeChanges,
  mapOf,
  nextFrames,
  openChange,
  panelOf,
  showMap,
  showMapOf,
  type Box,
  type OpenChange,
} from './helpers/open-change.js';
import { logOf, refuseOthers } from './helpers/page-log.js';
import { startsClosed } from './helpers/starts-closed.js';
import { tabTo } from './helpers/tab-to.js';
import { moveOf } from './helpers/move-of.js';

/** Has a file that was removed, one that is new and one that was only formatted. */
let served: OpenChange;

test.beforeAll(async () => {
  served = await openChange('file-lifecycle');
});

test.afterAll(closeChanges);

const { boxTitle, card, group, groupName, file, lineOfBoxes, viewport } = SHARED_PARTS;

const changeInFolders = (): ReviewPackage =>
  startsClosed(smallChangeInFolders(), 'src/pay/refund.ts');

async function showBoxes(page: Page, reviewPackage?: ReviewPackage): Promise<void> {
  await page.goto('about:blank');
  await (reviewPackage === undefined
    ? showMap(page, served)
    : showMapOf(page, served, reviewPackage));
  await button(page, 'Boxes of files').click();
  await closeBoxes(page);
  await expect(page.locator(group).first()).toBeVisible();
}

/** With a line of each look: `a` to `b` plain, `b` to `c` old, `c` to `d` through unchanged code. */
function everyLine(): ReviewPackage {
  return linkedFiles(
    ['a', 'b', 'c', 'd', 'e'],
    'a/a1 > b/b1',
    'b/b1 - c/c1',
    'c/c1 > x/x',
    'x/x > d/d1',
  );
}

/** Where the map itself says that its boxes are, whatever part of it is in sight. */
function placesOf(page: Page): Promise<Record<string, Box>> {
  return page.locator(group).evaluateAll((boxes) =>
    Object.fromEntries(
      boxes.map((box) => {
        const {
          offsetLeft: x,
          offsetTop: y,
          offsetWidth: width,
          offsetHeight: height,
        } = box as HTMLElement;

        return [box.ariaLabel ?? '', { x, y, width, height }];
      }),
    ),
  );
}

/** By how many pixels it lies outside the window of the map; negative when it is all inside. */
async function outOfSight(page: Page, found: Locator): Promise<number> {
  const [map, one] = [await boxOf(mapOf(page)), await boxOf(found)];

  return Math.max(
    map.x - one.x,
    map.y - one.y,
    one.x + one.width - map.x - map.width,
    one.y + one.height - map.y - map.height,
  );
}

test('all the boxes are in sight when the map opens, in a wide and in a narrow window', async ({
  page,
}) => {
  for (const size of [HIGH, { width: 1000, height: 700 }, { width: 480, height: 900 }]) {
    await page.setViewportSize(size);
    await showBoxes(page, bigChange(15));

    const boxes = page.locator(group);

    await expect(boxes).toHaveCount(15);

    for (const box of await boxes.all()) {
      expect(await outOfSight(page, box)).toBeLessThanOrEqual(0);
    }
  }
});

test('a press on a file opens its code, moves no box, and slides the file just into sight', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, bigChange(15));

  const [places, before] = [await placesOf(page), await moveOf(page)];
  const right = page.locator(group).nth(2).getByRole('button').last();

  await right.click();
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toBeVisible();
  await expect(right).toHaveAttribute('aria-current', 'true');
  await expect.poll(async () => outOfSight(page, right)).toBeLessThanOrEqual(0);

  const after = await moveOf(page);

  expect(await placesOf(page)).toEqual(places);
  expect(after.zoom).toBe(before.zoom);
  expect(after.x).toBeLessThan(before.x);
  expect(after.y).toBe(before.y);
  expect(await outOfSight(page, right)).toBeGreaterThan(-60);
});

test('a drag on the name of a box or on a file moves the map, and opens no code', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, everyLine());

  const box = page.locator(group).first();

  await box.getByText('a1', { exact: true }).click();
  await expect(panelOf(page)).toHaveCount(0);

  for (const start of [box.getByText('a1', { exact: true }), button(page, /^src\/a\.ts, /)]) {
    const before = await moveOf(page);
    const { x, y, height } = await boxOf(start);

    await page.mouse.move(x + 8, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + 68, y + height / 2 + 30, { steps: 5 });
    await page.mouse.up();
    await nextFrames(page);

    const after = await moveOf(page);

    expect(after.x).toBeGreaterThan(before.x + 30);
    expect(after.y).toBeGreaterThan(before.y);
    await expect(panelOf(page)).toHaveCount(0);
  }
});

test('each box stays in its column, with the same boxes above it, when it is detailed', async ({
  page,
}) => {
  await showBoxes(page, everyLine());

  const columns = async (): Promise<string[][]> => {
    const places = Object.entries(await placesOf(page)).map(([name, { x, y, width }]) => ({
      name,
      middle: x + width / 2,
      y,
    }));
    const middles = [...new Set(places.map(({ middle }) => middle))].sort((a, b) => a - b);

    return middles.map((middle) =>
      places
        .filter((place) => place.middle === middle)
        .sort((one, other) => one.y - other.y)
        .map(({ name }) => name),
    );
  };

  const [compact, places] = [await columns(), await placesOf(page)];

  await button(page, 'Detailed').click();
  await nextFrames(page);

  expect(await columns()).toEqual(compact);
  expect(compact.length).toBeGreaterThan(1);
  expect(await placesOf(page)).not.toEqual(places);
});

test('the file nearest to the middle of the map stays there when the cards change', async ({
  page,
}) => {
  const nearestFile = async (): Promise<{ path: string; x: number; y: number }> => {
    await nextFrames(page);

    const map = await boxOf(mapOf(page));
    const files = await page.locator(file).evaluateAll((all) =>
      all.map((each) => {
        const { x, y, width, height } = each.getBoundingClientRect();

        return { path: each.ariaLabel?.split(', ')[0] ?? '', x, y, width, height };
      }),
    );
    const farOf = ({ x, y, width, height }: Box): number =>
      Math.hypot(x + width / 2 - map.x - map.width / 2, y + height / 2 - map.y - map.height / 2);

    return files.reduce((nearest, one) => (farOf(one) < farOf(nearest) ? one : nearest));
  };

  for (const { width, isWhole } of [
    { width: 1440, isWhole: true },
    { width: 1440, isWhole: false },
    { width: 1000, isWhole: false },
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await showBoxes(page, changeInFolders());

    await (isWhole
      ? button(page, 'Detailed').click()
      : button(page, 'Zoom in').click({ clickCount: 2, delay: 400 }));

    for (const cards of isWhole ? ['Compact', 'Detailed'] : ['Detailed', 'Compact', 'Detailed']) {
      const { path, x, y } = await nearestFile();

      await button(page, cards).click();
      await nextFrames(page);

      const now = await page
        .locator(`${file}[aria-label^="${path}, "]`)
        .evaluate((element) => element.getBoundingClientRect().toJSON() as Box);

      expect([now.x - x, now.y - y].map(Math.round), `${String(width)}, ${cards}`).toEqual([0, 0]);
    }
  }
});

test('a removed file, an unchanged one and each kind of line look like what they stand for', async ({
  page,
}) => {
  await showBoxes(page);

  const removed = page.locator(`${file}[data-kind="removed"]`);
  const nameIn = (found: Locator): Locator => found.locator('bdi').locator('..').locator('..');
  const groundOf = (found: Locator): Promise<string> =>
    found.evaluate((element) => getComputedStyle(element).backgroundColor);

  await expect(removed).toHaveCount(1);
  await expect(nameIn(removed)).toHaveCSS('text-decoration-line', 'line-through');
  expect(await groundOf(removed)).not.toBe(
    await groundOf(page.locator(`${file}[data-kind="changed"]`).first()),
  );

  await showBoxes(page, everyKind());
  await expect(page.locator(`${file}[data-kind="unchanged"]`)).toHaveCSS(
    'border-top-style',
    'dashed',
  );
  await expect(page.locator(`${file}[data-kind="changed"]`).first()).toHaveCSS(
    'border-top-style',
    'solid',
  );

  await showBoxes(page, everyLine());

  const looksOf = (lines: Locator): Promise<Record<string, string>[]> =>
    lines.evaluateAll((all) =>
      all.map((line) => {
        const [drawn = line, end = line] = Array.from(line.querySelectorAll('path'));
        const { stroke, strokeDasharray } = getComputedStyle(drawn);

        return { stroke, dashes: strokeDasharray, end: getComputedStyle(end).fill };
      }),
    );
  const [plain, old, through] = await looksOf(mapOf(page).locator(lineOfBoxes));

  expect(plain?.dashes).toBe('none');
  expect(old?.dashes).toBe('7px, 4px');
  expect(through?.dashes).toBe('1px, 6px');
  expect(through?.stroke).toBe(plain?.stroke);
  expect(old?.stroke).not.toBe(plain?.stroke);
  expect([plain, old, through].map((line) => line?.end === line?.stroke)).toEqual([
    true,
    true,
    true,
  ]);
  const legend = page.getByRole('region', { name: 'What the marks mean' });

  expect(await looksOf(legend.locator(lineOfBoxes))).toEqual([plain, old, through]);
});

test('the boxes of files are used with the keyboard alone', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, everyLine());
  await tabTo(page, button(page, /^src\/a\.ts, /));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.locator(`${group}[aria-label^="Group b1, "] ${boxTitle}`)).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(button(page, /^src\/b\.ts, /)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toHaveText('b1');

  await tabTo(page, panelOf(page).getByRole('button', { name: 'Close' }));
  await page.keyboard.press('Enter');
  await expect(button(page, /^src\/b\.ts, /)).toBeFocused();
});

test('the arrow keys go over the boxes and files, in a wide and in a low window', async ({
  page,
}) => {
  const scrolled = (): Promise<number> => page.evaluate(() => window.scrollY);
  const canScroll = (): Promise<boolean> =>
    page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);
  const box = page.locator(`${group}[aria-label^="Group refund, "] ${boxTitle}`);
  const [pay, log, fee] = [/^src\/pay\.ts, /, /^src\/log\.ts, /, /^src\/fee\.ts, /].map((name) =>
    button(page, name),
  ) as [Locator, Locator, Locator];

  for (const size of [HIGH, { width: 1320, height: 400 }]) {
    await page.setViewportSize(size);
    await showBoxes(page, smallChange());
    expect(await canScroll()).toBe(true);

    await tabTo(page, box);
    await expect.poll(() => isFocusInSight(page)).toBe(true);
    await page.keyboard.press('Enter');
    await expect(panelOf(page)).toHaveCount(0);

    for (const [key, file] of [
      ['ArrowDown', pay],
      ['ArrowRight', log],
      ['ArrowRight', fee],
    ] as const) {
      await page.keyboard.press(key);
      await expect(file).toBeFocused();
      await expect.poll(() => isFocusInSight(page)).toBe(true);
    }

    const [top, before] = [await scrolled(), await moveOf(page)];

    await page.keyboard.press('ArrowLeft');
    await expect(log).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await nextFrames(page);
    await expect(fee).toBeFocused();
    expect((await moveOf(page)).x).toBeLessThan(before.x);
    expect(await scrolled()).toBe(top);

    await page.keyboard.press('Enter');
    await expect(panelOf(page).getByRole('heading', { level: 2 })).toBeVisible();
    await tabTo(page, panelOf(page).getByRole('button', { name: 'Close' }));
    await page.keyboard.press('Enter');
    await expect(fee).toBeFocused();
  }
});

test('an arrow key on a box or a file never scrolls the page', async ({ page }) => {
  const scrolled = (): Promise<number> => page.evaluate(() => window.scrollY);
  const focused = page.locator(':focus');

  await page.setViewportSize({ width: 1320, height: 560 });
  await showBoxes(page, smallChange());
  await tabTo(page, page.locator(`${group}[aria-label^="Group refund, "] ${boxTitle}`));

  const top = await scrolled();

  for (const [key, name] of [
    ['ArrowDown', /^src\/pay\.ts, /],
    ['ArrowUp', /^refund$/],
    ['ArrowUp', /^refund$/],
    ['ArrowDown', /^src\/pay\.ts, /],
    ['ArrowDown', /^now$/],
    ['ArrowDown', /^src\/clock\.ts, /],
    ['ArrowDown', /^src\/clock\.ts, /],
  ] as const) {
    await page.keyboard.press(key);
    await expect(focused).toHaveAttribute('aria-label', name);
    await nextFrames(page);
    expect(await scrolled(), key).toBe(top);
  }

  await page.locator(':focus').evaluate((element) => {
    element.blur();
  });
  await page.keyboard.press('ArrowDown');
  await expect.poll(scrolled).toBeGreaterThan(top);
});

test('the map follows an arrow key to a box or a file out of sight, on each side', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, smallChange());

  const map = await boxOf(mapOf(page));
  const box = `${group}[aria-label^="Group now, "]`;
  const [pay, log, now] = [
    button(page, /^src\/pay\.ts, /),
    button(page, /^src\/log\.ts, /),
    page.locator(`${box} ${boxTitle}`),
  ];

  await page.mouse.move(map.x + map.width - 200, map.y + map.height / 2);

  for (const {
    from,
    wheel: [right, down],
    key,
    to,
  } of [
    { from: log, wheel: [0, -120], key: 'ArrowDown', to: now },
    { from: now, wheel: [0, 120], key: 'ArrowUp', to: pay },
    { from: pay, wheel: [-120, 0], key: 'ArrowRight', to: log },
    { from: log, wheel: [120, 0], key: 'ArrowLeft', to: pay },
  ] as const) {
    const shown = to === now ? page.locator(`${box} ${groupName}`) : to;

    await button(page, 'Whole map').click();
    await tabTo(page, from, from === now ? 'Tab' : 'Shift+Tab');

    for (let times = 0; times < 40 && (await outOfSight(page, shown)) <= 0; times += 1) {
      await page.mouse.move(map.x + map.width - 200, map.y + map.height / 2);
      await page.mouse.wheel(right, down);
      await nextFrames(page);
    }

    expect(await outOfSight(page, shown), key).toBeGreaterThan(0);
    await page.keyboard.press(key);
    await expect(to).toBeFocused();
    await expect.poll(() => outOfSight(page, shown), key).toBeLessThanOrEqual(0);
    expect(await isFocusInSight(page), key).toBe(true);
  }
});

test('a file that gets the focus out of sight comes into sight, above the zoom buttons', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, bigChange(15));
  await button(page, 'Zoom in').click({ clickCount: 3, delay: 400 });

  const last = page.locator(group).last().getByRole('button').last();

  expect(await outOfSight(page, last)).toBeGreaterThan(0);

  await tabTo(page, last);
  await expect.poll(() => outOfSight(page, last)).toBeLessThanOrEqual(0);

  const [file, tools] = [await boxOf(last), await boxOf(button(page, 'Whole map'))];

  expect(file.y + file.height).toBeLessThanOrEqual(tools.y);
});

interface Room {
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
}

/** Moves the map with the wheel, until that many pixels of it are beside what is found. */
async function giveRoom(page: Page, found: Locator, room: Room): Promise<void> {
  await nextFrames(page);

  const [map, { x, y, width, height }] = [await boxOf(mapOf(page)), await boxOf(found)];
  const { left = x - map.x, top = y - map.y } = room;
  const goal = {
    x: map.x + (room.right === undefined ? left : map.width - room.right - width),
    y: map.y + (room.bottom === undefined ? top : map.height - room.bottom - height),
  };

  await page.mouse.move(map.x + map.width / 2, map.y + map.height / 4);
  await page.mouse.wheel(x - goal.x, y - goal.y);
  await nextFrames(page);

  const now = await boxOf(found);

  expect(Math.abs(now.x - goal.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(now.y - goal.y)).toBeLessThanOrEqual(1);
}

/** Where the map and the page stand. */
async function placeOf(page: Page): Promise<object> {
  await nextFrames(page);

  return { ...(await moveOf(page)), scrolled: await page.evaluate(() => window.scrollY) };
}

test('an arrow key to a file that is all in sight moves neither the map nor the page', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, smallChange());

  const title = page.locator(`${group}[aria-label^="Group now, "] ${boxTitle}`);
  const [pay, log, fee] = [/^src\/pay\.ts, /, /^src\/log\.ts, /, /^src\/fee\.ts, /].map((name) =>
    button(page, name),
  ) as [Locator, Locator, Locator];

  for (const { from, key, to, room } of [
    { from: log, key: 'ArrowRight', to: fee, room: { right: 4 } },
    { from: log, key: 'ArrowLeft', to: pay, room: { left: 4 } },
    { from: title, key: 'ArrowUp', to: pay, room: { top: 4 } },
    { from: pay, key: 'ArrowRight', to: log, room: { right: 304, bottom: 4 } },
    { from: pay, key: 'ArrowRight', to: log, room: { left: 76, bottom: 4 } },
  ] as const) {
    await button(page, 'Whole map').click();
    await tabTo(page, from);
    await giveRoom(page, to, room);

    const before = await placeOf(page);

    await page.keyboard.press(key);
    await expect(to).toBeFocused();
    expect(await placeOf(page), JSON.stringify(room)).toEqual(before);
  }
});

test('Tab to a card that is all in sight moves nothing by story and by folder either', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, served, changeInFolders());

  const second = page.locator(card).nth(1);

  for (const presses of [['Open all'], ['By folder', 'Open all']]) {
    for (const press of presses) {
      await button(page, press).click();
    }

    await tabTo(page, second);
    await page.keyboard.press('Shift+Tab');
    await giveRoom(page, second, { left: 76, bottom: 4 });

    const before = await placeOf(page);

    await page.keyboard.press('Tab');
    await expect(second).toBeFocused();
    expect(await placeOf(page), presses[0]).toEqual(before);
  }
});

test('opening the code of a file that is all in sight moves neither the map nor the page', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, everyLine());

  const panel = panelOf(page);
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((name) =>
    button(page, new RegExp(`^src/${name}\\.ts, `)),
  ) as [Locator, Locator, Locator, Locator];

  const link = panel.getByRole('button', { name: 'a1', exact: true }).first();
  const inReadingOrder = panel
    .getByRole('group', { name: 'Pieces in reading order' })
    .getByRole('button', { name: /^c2 / });

  for (const { how, to, open } of [
    {
      how: 'the press that opens the panel',
      to: b,
      open: async () => {
        await b.click();
        await expect(panel.getByRole('heading', { level: 2 })).toHaveText('b1');
      },
    },
    { how: 'a link', to: a, open: () => link.press('Enter') },
    { how: 'a press on the file', to: d, open: () => d.click() },
    {
      how: 'the reading order',
      to: c,
      open: async () => {
        await button(page, 'Reading order').press('Enter');
        await inReadingOrder.press('Enter');
      },
    },
  ]) {
    await giveRoom(page, to, { left: 76, bottom: 4 });

    const before = await placeOf(page);

    await open();
    await expect(to).toHaveAttribute('aria-current', 'true');
    await nextFrames(page);
    expect(await placeOf(page), how).toEqual(before);
  }
});

test('a file that something covers, or the lower edge cuts off, comes out by an arrow key', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, smallChange());

  const [pay, log] = [button(page, /^src\/pay\.ts, /), button(page, /^src\/log\.ts, /)];
  const map = await boxOf(mapOf(page));
  const zoomButtons = await boxOf(page.getByRole('group', { name: 'Zoom' }));
  const name = await boxOf(page.locator('.react-flow__attribution'));

  for (const { room, lowest } of [
    {
      room: { right: map.x + map.width - zoomButtons.x - 2, bottom: 4 },
      lowest: zoomButtons.y,
    },
    { room: { left: name.x + name.width - map.x - 2, bottom: 4 }, lowest: name.y },
    { room: { left: 4, bottom: map.y + map.height - name.y - 2 }, lowest: name.y },
    { room: { left: 200, bottom: -4 }, lowest: map.y + map.height },
  ]) {
    await button(page, 'Whole map').click();
    await tabTo(page, pay);
    await giveRoom(page, log, room);
    await page.keyboard.press('ArrowRight');
    await expect(log).toBeFocused();
    await nextFrames(page);

    const { y, height } = await boxOf(log);

    expect(y + height, JSON.stringify(room)).toBeLessThanOrEqual(lowest);
  }
});

test('a file under the button for lines behind boxes comes out by an arrow key, and for its code', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, usedByMany());

  const behind = button(page, /lines behind boxes$/);
  const [one, other] = [button(page, /^src\/page5\.ts, /), button(page, /^src\/parts5\.ts, /)];

  const expectAbove = async (file: Locator): Promise<void> => {
    await nextFrames(page);

    const { y, height } = await boxOf(file);

    expect(y + height).toBeLessThanOrEqual((await boxOf(behind)).y);
  };

  await button(page, /^Zoom to 100%/).click();
  await tabTo(page, one);
  await giveRoom(page, other, { left: 20, bottom: 30 });
  await page.keyboard.press('ArrowDown');
  await expect(other).toBeFocused();
  await expectAbove(other);

  await giveRoom(page, one, { left: 20, bottom: 30 });

  const { height } = await boxOf(one);

  await one.click({ position: { x: 90, y: height - 4 } });
  await expect(panelOf(page)).toBeVisible();
  await expectAbove(one);
});

/** The map ends that far below the window, whatever room the tools above it take. */
async function endBelowWindow(page: Page, width: number, pixels: number): Promise<void> {
  const { y, height } = await boxOf(mapOf(page));

  await page.setViewportSize({ width, height: y + height - pixels });
  await page.locator('.map-and-panel').evaluate((element, above) => {
    element.style.setProperty('--above-map', `${String(above)}px`);
  }, y - pixels);
}

test('going down a column moves the map in a low window, and never the page, also in a narrow one', async ({
  page,
}) => {
  const title = page.locator(`${group}[aria-label^="Group parts0A, "] ${boxTitle}`);
  const [first, second] = [button(page, /^src\/page0\.ts, /), button(page, /^src\/parts0\.ts, /)];

  for (const { width, height, isLow } of [
    { width: 1320, height: 560, isLow: true },
    { width: 720, height: 800, isLow: false },
  ]) {
    await page.goto('about:blank');
    await page.setViewportSize({ width, height });
    await showBoxes(page, usedByMany());

    if (isLow) {
      await endBelowWindow(page, width, 30);
    }

    await button(page, /^Zoom to 100%/).click();
    await tabTo(page, title);
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });

    await giveRoom(page, first, { left: 100, bottom: 40 });

    const before = await moveOf(page);

    for (const file of [first, second]) {
      await page.keyboard.press('ArrowDown');
      await expect(file).toBeFocused();
      await nextFrames(page);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await expect(file).toBeInViewport({ ratio: 1 });
    }

    if (isLow) {
      expect((await moveOf(page)).y).toBeLessThan(before.y);
    } else {
      expect(await moveOf(page)).toEqual(before);
    }
  }
});

test('the map goes along evenly with the edge of the code panel, by mouse and by key', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, smallChange());

  const fee = button(page, /^src\/fee\.ts, /);
  const edge = page.getByRole('separator', { name: 'Width of the code panel' });

  await fee.click();
  await expect(fee).toHaveAttribute('aria-current', 'true');

  const grip = await boxOf(edge);
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];

  const movesOf = async (times: number, moveEdge: (time: number) => Promise<void>) => {
    const moves: number[] = [];

    for (let time = 1; time <= times; time += 1) {
      const before = await moveOf(page);

      await moveEdge(time);
      await nextFrames(page);

      const after = await moveOf(page);

      moves.push(before.x - after.x);
      expect(after.y).toBe(before.y);
      expect(await outOfSight(page, fee)).toBeLessThanOrEqual(0);
    }

    return moves;
  };

  await giveRoom(page, fee, { right: 20 });
  await page.mouse.move(x, y);
  await page.mouse.down();

  const byMouse = await movesOf(20, (time) => page.mouse.move(x - 4 * time, y));

  await page.mouse.up();
  await giveRoom(page, fee, { right: 100 });

  const byKey = await movesOf(5, () => edge.press('ArrowLeft'));

  for (const { moves, step } of [
    { moves: byMouse, step: 4 },
    { moves: byKey, step: 40 },
  ]) {
    expect(moves[0]).toBe(0);
    expect(Math.max(...moves)).toBeLessThanOrEqual(step + 1);
    expect(moves.at(-1)).toBeGreaterThanOrEqual(step - 1);
  }
});

test('the boxes of files are accessible and offline, in light and dark', async ({ page }) => {
  const { messages, requests } = logOf(page);

  await refuseOthers(page, served.address);

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await showMap(page, served);
    await page.reload();

    for (const press of ['Boxes of files', 'Detailed', /^src\/legacy\.ts, /]) {
      await button(page, press).click();

      await closeBoxesAfter(page, press);

      const { violations } = await new AxeBuilder({ page }).analyze();

      expect({
        colorScheme,
        press,
        violations: violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
      }).toEqual({ colorScheme, press, violations: [] });
    }
  }

  expect(messages).toEqual([]);
  expect(requests.filter((url) => !url.startsWith(new URL(served.address).origin))).toEqual([]);
});

test('the boxes of files are accessible with a removed, an unchanged and an unlinked file, in light and dark', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await showBoxes(page, everyFile());

    for (const kind of ['removed', 'unchanged']) {
      await expect(page.locator(`${file}[data-kind="${kind}"]`).first()).toBeVisible();
    }

    await expect(page.getByRole('group', { name: /^Files on their own, / })).toBeVisible();

    for (const press of ['Detailed', 'Compact']) {
      await button(page, press).click();

      const { violations } = await new AxeBuilder({ page }).analyze();

      expect({
        colorScheme,
        press,
        violations: violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
      }).toEqual({ colorScheme, press, violations: [] });
    }
  }
});

const LIST_BUTTON = /^\d+ lines? behind boxes$/;

async function openLinesBehind(page: Page): Promise<string[]> {
  await showBoxes(page, usedByMany());
  await button(page, LIST_BUTTON).click();

  return panelOf(page).getByRole('listitem').allInnerTexts();
}

interface DrawnLine {
  start: string;
  end: string;
  behind: string[];
}

/** For each line the boxes that its ends touch, and all others that it passes. */
function drawnLines(page: Page): Promise<DrawnLine[]> {
  return page.locator(viewport).evaluate(
    (map, { group, lineOfBoxes }) => {
      const nearEnough = 12;
      const boxes = Array.from(map.querySelectorAll<HTMLElement>(group), (box) => ({
        name: /^Group (\w+)/.exec(box.ariaLabel ?? '')?.[1] ?? '',
        left: box.offsetLeft,
        top: box.offsetTop,
        right: box.offsetLeft + box.offsetWidth,
        bottom: box.offsetTop + box.offsetHeight,
      }));
      const boxesAt = ({ x, y }: DOMPoint, around: number): string[] =>
        boxes
          .filter(
            ({ left, top, right, bottom }) =>
              x > left - around && x < right + around && y > top - around && y < bottom + around,
          )
          .map(({ name }) => name);

      return Array.from(map.querySelectorAll(lineOfBoxes), (line) => {
        const path = line.querySelector('path');

        if (path === null) {
          throw new Error('A line without a path');
        }

        const length = path.getTotalLength();
        const points = Array.from({ length: Math.ceil(length) }, (_, at) =>
          path.getPointAtLength(at),
        );
        const [start = '', end = ''] = [0, length].map((at) =>
          boxesAt(path.getPointAtLength(at), nearEnough).join(' '),
        );

        return {
          start,
          end,
          behind: [...new Set(points.flatMap((point) => boxesAt(point, -1)))].filter(
            (name) => name !== start && name !== end,
          ),
        };
      });
    },
    { group, lineOfBoxes },
  );
}

test('each line of the list runs from one of its boxes to the other, below the boxes in between', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);

  const entries = await openLinesBehind(page);
  const lines = await drawnLines(page);
  const inWords = ({ start, end }: DrawnLine): string => `${start} and ${end}, 1 link`;
  const behind = lines.filter((line) => line.behind.length > 0);

  expect(lines).toHaveLength(39);
  expect(entries.length).toBeGreaterThan(1);
  expect(lines.map(inWords)).toEqual(expect.arrayContaining(entries));
  expect(behind.length).toBeGreaterThan(0);
  expect(entries).toEqual(expect.arrayContaining(behind.map(inWords)));

  await button(page, 'Close').click();
  await nextFrames(page);

  const passed = page.getByRole('group', { name: `Group ${behind[0]?.behind[0] ?? ''},` });
  const { x, y, width, height } = await boxOf(passed);
  const inside = { x: x + 4, y: y + 4, width: width - 8, height: height - 8 };
  const around = { x: x - 8, y: y - 8, width: width + 16, height: height + 16 };
  const withLines = await page.screenshot({ clip: inside });
  const aroundWithLines = await page.screenshot({ clip: around });

  await page.locator(`${viewport} svg`).evaluateAll((all) => {
    for (const drawing of all) {
      (drawing as SVGElement).style.visibility = 'hidden';
    }
  });
  expect((await page.screenshot({ clip: inside })).equals(withLines)).toBe(true);
  expect((await page.screenshot({ clip: around })).equals(aroundWithLines)).toBe(false);
});

test('a file at the lower left moves up only in a window where the button stands on the map', async ({
  page,
}) => {
  await page.setViewportSize({ width: 880, height: 900 });
  await showBoxes(page, usedByMany());
  await button(page, /^Zoom to 100%/).click();

  const [one, other] = [button(page, /^src\/page5\.ts, /), button(page, /^src\/parts5\.ts, /)];

  for (const { width, isMoved } of [
    { width: 880, isMoved: true },
    { width: 879, isMoved: false },
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await nextFrames(page);
    await one.focus();
    await giveRoom(page, other, { left: 20, bottom: 64 });

    const { y } = await boxOf(other);

    await page.keyboard.press('ArrowDown');
    await expect(other).toBeFocused();
    await nextFrames(page);
    expect((await boxOf(other)).y < y, String(width)).toBe(isMoved);
  }
});

test('the list of lines behind boxes is not cut off, also in a low and in a narrow window', async ({
  page,
}) => {
  for (const size of [
    { width: 1280, height: 560 },
    { width: 900, height: 700 },
    { width: 480, height: 700 },
  ]) {
    await page.setViewportSize(size);
    await openLinesBehind(page);
    expect(await cutOrCovered(page)).toEqual([]);

    const last = panelOf(page).getByRole('listitem').last();

    await last.scrollIntoViewIfNeeded();

    const [entry, panel] = [await boxOf(last), await boxOf(panelOf(page))];

    expect(entry.y).toBeGreaterThanOrEqual(panel.y);
    expect(entry.y + entry.height).toBeLessThanOrEqual(panel.y + panel.height);
    expect(entry.y + entry.height).toBeLessThanOrEqual(size.height);
  }
});

test('the reading order is where it was scrolled to, after a look at the lines behind boxes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await showBoxes(page, usedByMany());
  await button(page, 'Code panel').click();

  const scrolled = (): Promise<number> =>
    panelOf(page)
      .getByRole('group', { name: 'Pieces in reading order' })
      .evaluate(({ scrollTop }) => scrollTop);

  await panelOf(page).getByRole('listitem').nth(60).scrollIntoViewIfNeeded();
  await nextFrames(page);

  const before = await scrolled();

  expect(before).toBeGreaterThan(500);

  await button(page, LIST_BUTTON).click();
  await expect(panelOf(page).getByRole('listitem').first()).toBeInViewport();
  await button(page, 'Reading order').click();
  await nextFrames(page);

  expect(Math.abs((await scrolled()) - before)).toBeLessThanOrEqual(1);
});

test('the list of lines behind boxes is accessible, in light and dark', async ({ page }) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await openLinesBehind(page);

    const { violations } = await new AxeBuilder({ page }).analyze();

    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  }
});

async function zoomTo(page: Page, goal: number): Promise<void> {
  const { x, y } = await boxOf(mapOf(page));
  const { zoom } = await moveOf(page);
  const scale = await page.evaluate(() => devicePixelRatio);

  await page.mouse.move(x + 40, y + 40);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, scale * 500 * Math.log2(zoom / goal));
  await page.keyboard.up('Control');
  await expect.poll(async () => (await moveOf(page)).zoom).toBeCloseTo(goal, 3);
  await nextFrames(page);
}

interface Strength {
  /** Both as a share of what the solid line has. */
  mean: number;
  /** How much it goes up and down, where that is least. */
  swing: number;
}

const meanOf = (widths: readonly number[]): number =>
  widths.reduce((sum, width) => sum + width, 0) / widths.length;

function leastSwing(widths: readonly number[], length: number): number {
  const swings = widths.slice(length - 1).map((_, start) => {
    const stretch = widths.slice(start, start + length);

    return Math.max(...stretch) - Math.min(...stretch);
  });

  return Math.min(...swings);
}

const SHORTEST_PIECE = 10;
const STRETCH = 8;

async function strengthsOf(
  page: Page,
  reader: Page,
  scale: number,
): Promise<Map<KindOfLine | undefined, Strength>> {
  const lines = await page.locator(`${viewport} ${lineOfBoxes}`).all();
  const kinds = await Promise.all(
    lines.map(async (line) =>
      kindOfLine({
        isOld: (await line.getAttribute('data-old-use')) === 'true',
        isThrough: (await line.getAttribute('data-is-through')) === 'true',
      }),
    ),
  );
  const pieces = await Promise.all(lines.map((line) => longestPiece(line.locator('path').first())));
  const read = await widthsAlong(reader, await page.screenshot(), { pieces, scale });
  const solid = meanOf(read[kinds.indexOf(KindOfLine.solid)] ?? []);

  expect(Math.min(...read.map(({ length }) => length))).toBeGreaterThanOrEqual(
    SHORTEST_PIECE * scale,
  );

  return new Map(
    read.map((widths, index) => [
      kinds[index],
      { mean: meanOf(widths) / solid, swing: leastSwing(widths, STRETCH * scale) / solid },
    ]),
  );
}

const LINKS_OF_WIDTH = { link: 1, lit: 3, strong: 8, stripe: 32 };

const NONE: Strength = { mean: NaN, swing: NaN };

function wrongKinds(strengths: ReadonlyMap<KindOfLine | undefined, Strength>): string[] {
  const [solid, dashed, dotted, dottedAndOld] = KINDS_OF_LINE.map(
    (kind) => strengths.get(kind) ?? NONE,
  ) as [Strength, Strength, Strength, Strength];
  const isRight: Record<KindOfLine, boolean> = {
    solid: solid.swing <= 0.1,
    dashed: dashed.mean >= 0.5 && dashed.mean <= 0.8 && dashed.swing >= 0.4,
    dotted: dotted.mean <= 0.45 && dotted.swing >= 0.4 && dashed.mean - dotted.mean >= 0.1,
    dottedAndOld: Math.abs(dottedAndOld.mean - dashed.mean) <= 0.05 && dottedAndOld.swing >= 0.4,
  };

  return KINDS_OF_LINE.filter((kind) => !isRight[kind]).map((kind) => {
    const { mean, swing } = strengths.get(kind) ?? NONE;

    return `${kind}: mean ${mean.toFixed(2)}, swing ${swing.toFixed(2)}`;
  });
}

const LOOKS_ON_SMALL_MAP = [0.22, 0.2, 0.19].flatMap((zoom) =>
  (['none', 'active'] as const).flatMap((forcedColors) =>
    (['light', 'dark'] as const).map((colorScheme) => ({ zoom, forcedColors, colorScheme })),
  ),
);

async function hardToTellApart(browser: Browser, scale: number): Promise<string[]> {
  const context = await browser.newContext({ viewport: HIGH, deviceScaleFactor: scale });
  const [page, reader] = [await context.newPage(), await context.newPage()];
  const wrong: string[] = [];

  for (const [width, links] of Object.entries(LINKS_OF_WIDTH)) {
    await showBoxes(page, linesOfEachKind(links));
    await expect(page.locator(`${viewport} [data-width="${width}"]`)).toHaveCount(4);

    for (const { zoom, ...colors } of LOOKS_ON_SMALL_MAP) {
      await zoomTo(page, zoom);
      await page.emulateMedia(colors);
      await nextFrames(page);

      const strengths = await strengthsOf(page, reader, scale);

      wrong.push(
        ...wrongKinds(strengths).map((each) =>
          [width, zoom, ...Object.values(colors), each].join(', '),
        ),
      );
    }
  }

  await context.close();

  return wrong;
}

test('solid, dashed and dotted lines can be told apart on a small map, on a normal screen', async ({
  browser,
}) => {
  expect(await hardToTellApart(browser, 1)).toEqual([]);
});

test('solid, dashed and dotted lines can be told apart on a small map, on a sharp screen', async ({
  browser,
}) => {
  expect(await hardToTellApart(browser, 2)).toEqual([]);
});
