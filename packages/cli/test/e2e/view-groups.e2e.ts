/// <reference lib="dom" />
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { bigChange } from '../../../web/test/helpers/big-change.js';
import { everyKind } from '../../../web/test/helpers/every-kind.js';
import { linkedFiles } from '../../../web/test/helpers/linked-files.js';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import { usedByMany } from '../../../web/test/helpers/used-by-many.js';
import { cutOrCovered } from './helpers/cut-or-covered.js';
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
import { tabTo } from './helpers/tab-to.js';

/** Has a file that was removed, one that is new and one that was only formatted. */
let served: OpenChange;

test.beforeAll(async () => {
  served = await openChange('file-lifecycle');
});

test.afterAll(closeChanges);

const { group, file, lineOfBoxes, viewport } = SHARED_PARTS;

async function showBoxes(page: Page, reviewPackage?: ReviewPackage): Promise<void> {
  await page.goto('about:blank');
  await (reviewPackage === undefined
    ? showMap(page, served)
    : showMapOf(page, served, reviewPackage));
  await button(page, 'Boxes of files').click();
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

async function moveOf(page: Page): Promise<{ x: number; y: number; zoom: number }> {
  return page.locator(viewport).evaluate((moving) => {
    const { e: x, f: y, a: zoom } = new DOMMatrixReadOnly(getComputedStyle(moving).transform);

    return { x, y, zoom };
  });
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

  for (const start of [box.getByText('a1', { exact: true }), box.getByRole('button')]) {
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

  expect(await columns()).toEqual(compact);
  expect(compact.length).toBeGreaterThan(1);
  expect(await placesOf(page)).not.toEqual(places);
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
  await expect(button(page, /^src\/b\.ts, /)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toHaveText('b1');

  await tabTo(page, panelOf(page).getByRole('button', { name: 'Close' }));
  await page.keyboard.press('Enter');
  await expect(button(page, /^src\/b\.ts, /)).toBeFocused();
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

test('the boxes of files are accessible and offline, in light and dark', async ({ page }) => {
  const { messages, requests } = logOf(page);

  await refuseOthers(page, served.address);

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await showMap(page, served);
    await page.reload();

    for (const press of ['Boxes of files', 'Detailed', /^src\/legacy\.ts, /]) {
      await button(page, press).click();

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
