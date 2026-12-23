/// <reference lib="dom" />
import path from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { buildFixtureRepo } from '../../../core/test/helpers/build-fixture-repo.js';
import { bigChange } from '../../../web/test/helpers/big-change.js';
import { everyKind } from '../../../web/test/helpers/every-kind.js';
import { modified, packageOf, story, symbolAt } from '../../../web/test/helpers/review-package.js';
import { startView, stopView } from './helpers/installed-command.js';
import { logOf, refuseOthers } from './helpers/page-log.js';

const FIXTURES = path.resolve(import.meta.dirname, '../../../../fixtures');

interface OpenChange {
  address: string;
}

const cleanUps: (() => Promise<void>)[] = [];

/** Has every kind of fact, a circle and names that hold HTML. */
let hostileText: OpenChange;
/** Has three stories, unchanged code on the way and a tag. */
let signatureChange: OpenChange;

async function openChange(fixture: string, installed?: string): Promise<OpenChange> {
  const repo = await buildFixtureRepo(
    path.join(FIXTURES, fixture),
    installed === undefined ? {} : { installed },
  );

  cleanUps.push(async () => repo.cleanup());

  const view = startView(repo.repoRoot, { base: repo.baseRef, head: repo.headRef });

  cleanUps.push(async () => stopView(view));

  return { address: await view.printed };
}

async function showMap(page: Page, { address }: OpenChange): Promise<void> {
  await page.goto(`${address}#map`);
  await expect(mapOf(page)).toBeVisible();
}

/** The page of a real change, with the data of another one. */
async function showMapOf(page: Page, reviewPackage: ReviewPackage): Promise<void> {
  await page.route('**/review-package.json', async (route) =>
    route.fulfill({ json: reviewPackage }),
  );
  await showMap(page, signatureChange);
}

function mapOf(page: Page): Locator {
  return page.getByRole('application', { name: 'Map' });
}

function button(page: Page, name: string | RegExp): Locator {
  return page.getByRole('button', { name });
}

async function boxOf(locator: Locator): Promise<{ x: number; y: number; width: number }> {
  const box = await locator.boundingBox();

  if (box === null) {
    throw new Error('not on the screen');
  }

  return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width) };
}

/** Whether nothing hides the card that has the focus, or the name in a story's title. */
function isFocusInSight(page: Page): Promise<boolean> {
  return page.locator(':focus').evaluate((focused) => {
    const shown = focused.querySelector('h2 .name-line') ?? focused;
    const { left, right, top, bottom } = shown.getBoundingClientRect();
    const corners = [left + 8, right - 8].flatMap((x) => [top + 8, bottom - 8].map((y) => [x, y]));

    return corners.every(([x = 0, y = 0]) => focused.contains(document.elementFromPoint(x, y)));
  });
}

function textsTooLarge(page: Page): Promise<(string | null)[]> {
  return page
    .locator('.story-box, .story-box :not(svg, svg *, .visually-hidden)')
    .evaluateAll((all) =>
      all
        .filter(
          ({ clientHeight, clientWidth, scrollHeight, scrollWidth }) =>
            clientWidth > 0 && (scrollWidth > clientWidth + 2 || scrollHeight > clientHeight + 2),
        )
        .map(({ textContent }) => textContent),
    );
}

test.beforeAll(async () => {
  hostileText = await openChange('hostile-text', 'installed');
  signatureChange = await openChange('signature-change');
});

test.afterAll(async () => {
  for (const cleanUp of cleanUps.reverse()) {
    await cleanUp();
  }
});

test('Tab goes through the map in reading order, and brings each stop into sight', async ({
  page,
}) => {
  await page.setViewportSize({ width: 560, height: 520 });
  await showMap(page, signatureChange);
  await mapOf(page).focus();

  const stops = page.locator('.story-box :is(h2 button, .card)');
  const names: string[] = [];

  for (let count = await stops.count(); count > 0; count -= 1) {
    await page.keyboard.press('Tab');
    names.push((await page.locator(':focus').getAttribute('aria-label')) ?? '');
    await expect(page.locator(':focus')).toHaveCSS('outline-style', 'solid');
    await expect.poll(() => isFocusInSight(page), names.at(-1)).toBe(true);
  }

  expect(names).toEqual([
    'Story 1: log',
    'log',
    'Story 2: quote',
    'quote',
    'price, Callers not updated, read from quote',
    'Story 3: start',
    'start',
    'checkout, unchanged, read from start',
    'price, in story 2, read from checkout',
    'printAll, unchanged, read from start',
    'describe, unchanged, read from printAll',
    'Money, Callers not updated, read from describe',
  ]);
});

test('dragging and scrolling move the map, and Ctrl with scrolling zooms it', async ({ page }) => {
  await showMap(page, signatureChange);

  const card = page.locator('.card').first();
  const start = await boxOf(card);

  await card.hover();
  await page.mouse.down();
  await page.mouse.move(start.x + 200, start.y + 100, { steps: 5 });
  await page.mouse.move(start.x + 220, start.y + 130, { steps: 5 });
  await page.mouse.up();

  const dragged = await boxOf(card);

  expect(dragged.x).toBeGreaterThan(start.x + 60);
  expect(dragged.y).toBeGreaterThan(start.y + 60);

  await page.mouse.wheel(30, 50);
  await expect
    .poll(() => boxOf(card))
    .toEqual({ ...dragged, x: dragged.x - 30, y: dragged.y - 50 });

  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await boxOf(card)).width).toBeGreaterThan(start.width);
  expect(
    await page.evaluate(() => [window.scrollX, window.scrollY, window.devicePixelRatio]),
  ).toEqual([0, 0, 1]);
});

test('a click gives a card the focus, and moves nothing', async ({ page }) => {
  await page.setViewportSize({ width: 560, height: 520 });
  await showMap(page, signatureChange);

  const title = page.locator('.story-box h2 button').first();
  const card = page.locator('.card').first();

  await page.mouse.move(280, 400);
  await page.mouse.wheel(60, 0);
  await expect.poll(async () => (await boxOf(card)).x).toBeLessThan(24);

  const place = await boxOf(title);
  const { x, y, width } = await boxOf(card);

  await page.mouse.click(x + width - 40, y + 20);

  await expect(card).toBeFocused();
  await expect(card).toHaveCSS('outline-style', 'solid');
  expect(await boxOf(title)).toEqual(place);
});

test('a double click on the map doesn’t zoom it', async ({ page }) => {
  await page.clock.install();
  await showMap(page, signatureChange);

  const card = page.locator('.card').first();
  const place = await boxOf(card);

  await card.dblclick();
  await page.clock.runFor(400);

  expect(await boxOf(card)).toEqual(place);
});

test('a story picked far down in the overview has the focus, on a map seen from its top', async ({
  page,
}) => {
  await page.setViewportSize({ width: 560, height: 520 });
  await page.goto(signatureChange.address);
  await page.getByRole('link', { name: 'Story 3 start' }).click();

  await expect(button(page, 'Story 3: start')).toBeFocused();
  await expect.poll(() => isFocusInSight(page)).toBe(true);
  expect((await boxOf(mapOf(page))).y).toBeGreaterThan(0);
});

test('a story picked with the mouse is marked, also where its box doesn’t have to move', async ({
  page,
}) => {
  await page.goto(signatureChange.address);
  await page.getByRole('link', { name: 'Story 1 log' }).click();

  await expect(button(page, 'Story 1: log')).toBeFocused();
  await expect(button(page, 'Story 1: log')).toHaveCSS('outline-style', 'solid');
});

test('a tag goes to the card it stands for', async ({ page }) => {
  await page.setViewportSize({ width: 560, height: 520 });
  await showMap(page, signatureChange);
  await button(page, 'Close all').click();
  await button(page, 'Whole map').click();
  await button(page, 'Story 3: start').click();
  await button(page, 'Whole map').click();
  await button(page, /^price, in story 2/).click();

  const card = page.getByRole('group', { name: 'price, Callers not updated, read from quote' });

  await expect(card).toBeFocused();
  await expect(card).toHaveCSS('outline-style', 'solid');
  await expect.poll(() => isFocusInSight(page)).toBe(true);
});

test('the lines are there at first, and after switching the cards', async ({ page }) => {
  await showMap(page, signatureChange);

  const lines = page.locator('.story-box .line');
  const shortest = (): Promise<number> =>
    lines.evaluateAll((all) => Math.min(...all.map((line) => line.getBoundingClientRect().width)));

  await expect(lines).toHaveCount(2);
  expect(await shortest()).toBeGreaterThan(20);

  await button(page, 'Detailed').click();
  await expect(lines).toHaveCount(2);
  expect(await shortest()).toBeGreaterThan(20);
});

test('a theme with forced colors still tells apart what is pressed, picked and changed', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await showMap(page, signatureChange);
  await button(page, /^Callers not updated/).click();

  const backgroundOf = (locator: Locator): Promise<string> =>
    locator.evaluate((element) => getComputedStyle(element).backgroundColor);
  const picked = page.locator('.card[data-has-fact="true"]').first();
  const other = page.locator('.card[data-has-fact="false"]').first();

  expect(await backgroundOf(button(page, /^Callers not updated/))).not.toBe(
    await backgroundOf(button(page, 'Detailed')),
  );
  expect(await backgroundOf(page.getByRole('link', { name: 'Map' }))).not.toBe(
    await backgroundOf(page.getByRole('link', { name: 'Overview' })),
  );
  expect(await backgroundOf(page.locator('.dot:not(.dot-warned)').first())).not.toBe(
    await backgroundOf(page.locator('.dot-warned').first()),
  );
  await expect(picked).toHaveCSS('border-top-width', '3px');
  await expect(other).toHaveCSS('border-top-width', '1px');

  await button(page, 'Close all').click();
  await expect(page.locator('.story-box[data-has-fact="true"]').first()).toHaveCSS(
    'border-top-width',
    '3px',
  );
});

test('every text fits its place, a long name too, on closed stories and on both kinds of card', async ({
  page,
}) => {
  await showMapOf(page, bigChange());

  for (const { press, cards } of [
    { press: 'Close all', cards: 0 },
    { press: 'Open all', cards: 359 },
    { press: 'Detailed', cards: 359 },
  ]) {
    await button(page, press).click();
    await expect(page.locator('.card')).toHaveCount(cards);

    const tooLarge = await textsTooLarge(page);

    expect({ press, tooLarge }).toEqual({ press, tooLarge: [] });
  }
});

test('every kind of row fits its card, with large numbers and long texts', async ({ page }) => {
  await showMapOf(page, everyKind());
  await button(page, 'Detailed').click();

  for (const words of [
    'template of',
    'Callers not updated',
    '2 circular dependencies',
    'and 2 more gaps',
    'Widely used: 1234 pieces use it',
    '1234 more callers were not loaded',
    'Loading stopped here',
    'in the old code',
  ]) {
    await expect(mapOf(page)).toContainText(words);
  }

  expect(await textsTooLarge(page)).toEqual([]);
});

test('a name that is cut on a closed story is whole when the mouse points at it', async ({
  page,
}) => {
  const name = 'x'.repeat(300);

  await showMapOf(page, packageOf({ stories: [story(modified(symbolAt('src/a.ts', name)))] }));
  await button(page, 'Close all').click();

  const { x, y } = await boxOf(page.locator('.story-box .name-line').first());
  const tooltip = await page.evaluate(
    ([left = 0, top = 0]) =>
      document.elementFromPoint(left, top)?.closest('[title]')?.getAttribute('title'),
    [x + 20, y + 8],
  );

  expect(tooltip).toBe(name);
});

test('the map stays where it is when a fact is picked, and leaves room to scroll the page', async ({
  page,
}) => {
  const picked = button(page, /^Callers not updated/);
  const status = page.locator('[role="status"].note');

  await showMapOf(page, everyKind());

  for (const width of [1280, 560]) {
    await page.setViewportSize({ width, height: 380 });

    const before = await mapOf(page).boundingBox();

    await picked.click();
    await expect(status).toHaveText('Callers not updated: on 4 cards.');

    expect(await mapOf(page).boundingBox()).toEqual(before);
    expect(before?.height).toBeLessThan(300);

    await picked.click();
    await expect(status).toHaveText('');
  }
});

test('a line and a card look like what they stand for', async ({ page }) => {
  await showMapOf(page, everyKind());
  await button(page, /^Other links/).click();

  const box = page.locator('.story-box').first();
  const looks = await box.locator('.line').evaluateAll((lines) =>
    lines.map((line) => {
      const { stroke, strokeDasharray } = getComputedStyle(line);

      return { stroke, dashes: strokeDasharray };
    }),
  );
  const [oldOther, other, oldRead, read] = looks;

  expect(looks.map(({ dashes }) => dashes)).toEqual(['7px, 4px', '2px, 4px', '7px, 4px', 'none']);
  expect([oldOther?.stroke, other?.stroke]).toEqual([oldRead?.stroke, read?.stroke]);
  expect(oldRead?.stroke).not.toBe(read?.stroke);

  await expect(box.locator('.card[data-kind="changed"]').first()).toHaveCSS(
    'border-top-style',
    'solid',
  );
  await expect(box.locator('.card[data-kind="unchanged"]')).toHaveCSS('border-top-style', 'dashed');
});

test.describe('on a Mac', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' });

  test('Cmd with scrolling zooms the map', async ({ page }) => {
    await showMap(page, signatureChange);

    const card = page.locator('.card').first();
    const { width } = await boxOf(card);

    await card.hover();
    await page.keyboard.down('Meta');
    await expect
      .poll(async () => {
        await page.mouse.wheel(0, -50);

        return (await boxOf(card)).width;
      })
      .toBeGreaterThan(width);
  });
});

test('the map is accessible and offline in every state, in light and dark', async ({ page }) => {
  const { messages, requests } = logOf(page);

  for (const { change, presses } of [
    { change: hostileText, presses: ['Detailed', /^Other links/, /^Gap/, 'Close all'] },
    { change: signatureChange, presses: ['Detailed', /^Callers not updated/, 'Close all'] },
  ]) {
    await refuseOthers(page, change.address);

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await showMap(page, change);
      await page.reload();

      for (const press of presses) {
        await button(page, press).click();

        const { violations } = await new AxeBuilder({ page }).analyze();

        expect({
          colorScheme,
          press,
          violations: violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
        }).toEqual({ colorScheme, press, violations: [] });
      }
    }

    await page.unroute('**/*');
  }

  const own = [hostileText.address, signatureChange.address];
  const outside = requests.filter((url) => !own.some((address) => url.startsWith(address)));

  expect(outside).toEqual([]);
  expect(messages).toEqual([]);
});
