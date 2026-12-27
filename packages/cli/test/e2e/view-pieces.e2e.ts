/// <reference lib="dom" />
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import {
  call,
  fullStep,
  hunkOf,
  modified,
  packageOf,
  story,
  symbolAt,
  useAt,
} from '../../../web/test/helpers/review-package.js';
import { cutOrCovered } from './helpers/cut-or-covered.js';
import {
  boxOf,
  button,
  closeChanges,
  mapOf,
  nextFrames,
  openChange,
  panelOf,
  showMapOf,
  type OpenChange,
} from './helpers/open-change.js';

/** What the command serves; the tests give the page the data of a made-up change. */
let served: OpenChange;

test.beforeAll(async () => {
  served = await openChange('signature-change');
});

test.afterAll(closeChanges);

const COUNT = 28;

/** In turn short and long, so that the title and the buttons above the code take more lines or fewer. */
function nameAt(index: number): string {
  return index % 3 === 0
    ? `p${String(index)}`
    : `RefundRequestDetails.${index % 3 === 1 ? 'open' : 'closeAndSendAgain'}TheWholeRequest${String(index)}`;
}

/** A file with many pieces of code, each of which uses the next one, and one that uses the first. */
function manyPieces(): ReviewPackage {
  const symbols = Array.from({ length: COUNT }, (_, index) =>
    symbolAt('src/requests.ts', nameAt(index)),
  );
  const other = symbolAt('src/other.ts', 'other');

  return packageOf({
    stories: [
      story(
        modified(other, hunkOf('src/other.ts', 2, 0)),
        ...symbols.map((symbol, index) =>
          fullStep(modified(symbol, hunkOf('src/requests.ts', 30 + index, index % 4)), 1),
        ),
      ),
    ],
    edgeUses: [other, ...symbols].slice(0, -1).flatMap((from, index) => {
      const to = symbols[index];

      return to === undefined ? [] : [{ edge: call(from, to), uses: [useAt(1)] }];
    }),
  });
}

const FILE = /^src\/requests\.ts, /;
const LIST = { name: /pieces of code in/ };

const listOf = (page: Page): Locator => panelOf(page).getByRole('group', LIST);
const rowsOf = (page: Page): Locator => listOf(page).getByRole('button');
const openRowOf = (page: Page): Locator => listOf(page).locator('[aria-current="true"]');
const titleOf = (page: Page): Locator => panelOf(page).getByRole('heading', { level: 2 });
const codeOf = (page: Page): Locator => page.getByRole('group', { name: 'Code and its links' });

/** Wide, normal, low, narrow, and narrow and low. */
const WINDOWS = [
  [1440, 1000],
  [1000, 800],
  [1320, 560],
  [600, 1000],
  [375, 700],
] as const;

async function showBoxes(page: Page): Promise<void> {
  await page.goto('about:blank');
  await showMapOf(page, served, manyPieces());
  await button(page, 'Boxes of files').click();
  await expect(page.locator(SHARED_PARTS.group).first()).toBeVisible();
}

/** Without the page, which Playwright would move too. */
async function scrollListTo(row: Locator): Promise<void> {
  await row.evaluate((element) => {
    const list = element.closest('ol');

    if (list !== null) {
      const [inner, outer] = [element, list].map((each) => each.getBoundingClientRect());

      list.scrollTop += (inner?.top ?? 0) - (outer?.top ?? 0) - 20;
    }
  });
}

/** The frame of the map, and where the map is moved to in it. */
async function mapNow(page: Page): Promise<unknown> {
  const moved = await page
    .locator(SHARED_PARTS.viewport)
    .evaluate((viewport) => getComputedStyle(viewport).transform);

  return [await boxOf(mapOf(page)), moved];
}

test('a press on a piece of a file moves neither the list nor the map', async ({ page }) => {
  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    await showBoxes(page);
    await button(page, FILE).click();
    await expect(openRowOf(page)).toBeVisible();

    const heights = new Set<number>();
    const map = await mapNow(page);

    for (const index of [1, 3, 2, 0, 14, 16, 15, 27, 26]) {
      const row = rowsOf(page).nth(index);

      await scrollListTo(row);

      const { x, y, ...size } = await boxOf(row);
      const before = [await boxOf(listOf(page)), { x, y, ...size }];

      await page.mouse.click(x + 40, y + 12);
      await expect(row).toHaveAttribute('aria-current', 'true');
      await expect(titleOf(page)).toHaveText(nameAt(index));
      await nextFrames(page);

      expect(
        [await boxOf(listOf(page)), await boxOf(row)],
        `${String(width)}: ${nameAt(index)}`,
      ).toEqual(before);
      heights.add((await boxOf(codeOf(page))).y - (await boxOf(titleOf(page))).y);
    }

    expect(heights.size, String(width)).toBeGreaterThan(1);
    expect(await mapNow(page), String(width)).toEqual(map);
  }
});

test('the list moves nothing above the code when it comes or goes', async ({ page }) => {
  const placesOf = async (): Promise<unknown> => [
    await boxOf(panelOf(page)),
    await boxOf(titleOf(page)),
    await boxOf(button(page, /^Next: /)),
    await boxOf(button(page, 'Full screen')),
    (await boxOf(codeOf(page))).y,
  ];

  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    await showBoxes(page);
    await button(page, FILE).click();
    await rowsOf(page).nth(1).click();
    await nextFrames(page);

    const withList = await placesOf();

    await button(page, /^Previous: /).click();
    await expect(listOf(page)).toHaveCount(0);
    await button(page, /^Next: /).click();
    await expect(titleOf(page)).toHaveText(nameAt(1));
    await nextFrames(page);

    expect(await placesOf(), String(width)).toEqual(withList);
  }
});

test('the list takes a third of the panel at most, at its lower edge, and shows what is open', async ({
  page,
}) => {
  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    await showBoxes(page);
    await button(page, FILE).click();
    await expect(openRowOf(page)).toBeVisible();

    const isInSight = async (): Promise<boolean> => {
      const [row, list] = [await boxOf(openRowOf(page)), await boxOf(listOf(page))];

      return row.y >= list.y && row.y + row.height <= list.y + list.height;
    };

    const [panel, list] = [await boxOf(panelOf(page)), await boxOf(listOf(page))];

    expect(list.height, String(width)).toBeLessThanOrEqual(Math.ceil(panel.height / 3));
    expect(
      Math.abs(panel.y + panel.height - list.y - list.height),
      String(width),
    ).toBeLessThanOrEqual(1);
    expect(await isInSight(), String(width)).toBe(true);
    expect(await cutOrCovered(page), String(width)).toEqual([]);

    await rowsOf(page).nth(20).click();
    await codeOf(page)
      .getByRole('button', { name: nameAt(21) })
      .last()
      .click();
    await expect(listOf(page)).toHaveCount(0);
    await button(page, /^Back to /).click();

    expect(await isInSight(), String(width)).toBe(true);
  }
});

test('the list covers no code and nothing that has the focus', async ({ page }) => {
  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    await showBoxes(page);
    await button(page, FILE).click();
    await expect(titleOf(page)).toBeFocused();
    await rowsOf(page).first().focus();

    const focused = panelOf(page).locator(':focus:is(button, a, h2)');
    const isInPanel = (): Promise<boolean> =>
      panelOf(page).evaluate((panel) => panel.contains(document.activeElement));
    let count = 0;

    for (; await isInPanel(); count += 1) {
      if ((await focused.count()) > 0 && (await listOf(page).locator(':focus').count()) === 0) {
        const [stop, list] = [await boxOf(focused), await boxOf(listOf(page))];

        expect(stop.y + stop.height, `${String(width)}: ${String(count)}`).toBeLessThanOrEqual(
          list.y + 1,
        );
        await expect(focused).toBeInViewport();
      }

      await page.keyboard.press('Tab');
    }

    expect(count, String(width)).toBeGreaterThan(COUNT);

    await titleOf(page).focus();

    const last = codeOf(page).getByRole('button').last();

    await last.scrollIntoViewIfNeeded();

    expect((await boxOf(last)).y, String(width)).toBeLessThan((await boxOf(listOf(page))).y);
  }
});

test('the pieces of a file can be read by keyboard alone, and Escape leads back to it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1320, height: 900 });
  await showBoxes(page);
  await button(page, FILE).press('Enter');
  await expect(titleOf(page)).toBeFocused();

  for (let count = 0; count < 4; count += 1) {
    await page.keyboard.press('Shift+Tab');
  }

  await expect(rowsOf(page).last()).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(titleOf(page)).toHaveText(nameAt(COUNT - 2));
  await expect(titleOf(page)).toBeFocused();

  await codeOf(page).focus();
  await page.keyboard.press('PageDown');
  await expect.poll(() => codeOf(page).evaluate((code) => code.scrollTop)).toBeGreaterThan(0);

  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toBeHidden();
  await expect(button(page, FILE)).toBeFocused();
});

test('the list of pieces is accessible, in light and dark, and shows what is open in high contrast', async ({
  page,
}) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 1320, height: 900 });
    await showBoxes(page);
    await button(page, FILE).click();

    for (const what of ['the first', 'another']) {
      const { violations } = await new AxeBuilder({ page }).analyze();

      expect({
        colorScheme,
        what,
        violations: violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
      }).toEqual({ colorScheme, what, violations: [] });

      await rowsOf(page).nth(2).click();
    }
  }

  const lookOf = (row: Locator): Promise<string[]> =>
    row.evaluate((element) => {
      const { outlineStyle, outlineWidth } = getComputedStyle(element);

      return [outlineStyle, outlineWidth];
    });

  await page.emulateMedia({ forcedColors: 'active' });

  expect(await lookOf(openRowOf(page))).not.toEqual(await lookOf(rowsOf(page).first()));
});
