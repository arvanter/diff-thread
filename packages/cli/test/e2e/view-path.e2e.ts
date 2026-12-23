/// <reference lib="dom" />
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage, SymbolChange } from '@diffthread/core/types';
import { bigChange } from '../../../web/test/helpers/big-change.js';
import { everyKind } from '../../../web/test/helpers/every-kind.js';
import { longCode } from '../../../web/test/helpers/long-code.js';
import {
  fullStep,
  modified,
  packageOf,
  story,
  symbolAt,
  useAt,
} from '../../../web/test/helpers/review-package.js';
import { smallChange } from '../../../web/test/helpers/small-change.js';
import {
  boxOf,
  button,
  closeChanges,
  mapOf,
  nextFrames,
  openChange,
  panelOf,
  showMap,
  showMapOf,
  type OpenChange,
} from './helpers/open-change.js';
import { logOf, refuseOthers } from './helpers/page-log.js';
import { textsTooLarge } from './helpers/texts-too-large.js';

/** Has a circle, and names and code that hold HTML. */
let hostileText: OpenChange;
let signatureChange: OpenChange;

test.beforeAll(async () => {
  hostileText = await openChange('hostile-text', 'installed');
  signatureChange = await openChange('signature-change');
});

test.afterAll(closeChanges);

const HIGH = { width: 1320, height: 900 };

function statusOf(page: Page): Locator {
  return page.getByRole('main').getByRole('status');
}

function litCards(page: Page): Locator {
  return page.locator('.card[data-is-on-path="true"]');
}

/** More than the page has in any of these tests. */
const MOST_STOPS = 100;

/** Presses Tab until the element has the focus, or Shift and Tab when it is before the open one. */
async function tabTo(page: Page, element: Locator, key = 'Tab'): Promise<void> {
  const hasFocus = (): Promise<boolean> =>
    element.evaluateAll((found) => found.some((each) => each === document.activeElement));

  for (let presses = 0; presses < MOST_STOPS && !(await hasFocus()); presses += 1) {
    await page.keyboard.press(key);
  }

  await expect(element).toBeFocused();
  await expect(element).toHaveCSS('outline-style', 'solid');
  await expect(element).toBeInViewport();
}

/** The middle of the first of its lines that can be pressed, on the screen. */
async function middleOfLine(line: Locator): Promise<{ x: number; y: number }> {
  return line.evaluate((element) => {
    const path = element as SVGPathElement;
    const { x, y } = path.getPointAtLength(path.getTotalLength() / 2);
    const matrix = path.getScreenCTM() ?? new DOMMatrix();
    const point = new DOMPoint(x, y).matrixTransform(matrix);

    return { x: point.x, y: point.y };
  });
}

test('a story, a card, a link and a circle are followed and let go with the keyboard alone', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, signatureChange, smallChange());
  await mapOf(page).focus();

  await tabTo(page, button(page, 'Path of story 1'));
  await page.keyboard.press('Enter');
  await expect(statusOf(page)).toHaveText(/^Path of story 1/);
  await expect(button(page, 'Path of story 1')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(statusOf(page)).toBeEmpty();

  await tabTo(page, button(page, /^log(,|$)/));
  await page.keyboard.press('Enter');
  await expect(statusOf(page)).toHaveText(/^Path of log/);
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toBeFocused();

  await tabTo(page, panelOf(page).getByRole('button', { name: 'line 3: pay uses log' }));
  await page.keyboard.press('Enter');
  await expect(statusOf(page)).toHaveText(/^pay uses log: /);
  await expect(page.locator(':focus')).toHaveText(/^Called here: log/);
  await expect(page.locator(':focus')).toBeInViewport();

  await tabTo(page, button(page, /^Circular dependency: tick uses now/), 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(statusOf(page)).toHaveText(/^Circular dependency tick → now → tick/);
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toBeFocused();

  await tabTo(page, button(page, 'Clear the path'), 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(statusOf(page)).toBeEmpty();
  await expect(mapOf(page)).toBeFocused();
});

test('the buttons for a path and a circle come into sight with the focus', async ({ page }) => {
  await page.setViewportSize({ width: 560, height: 520 });
  await showMapOf(page, signatureChange, everyKind());
  await mapOf(page).focus();

  const stops = page.locator('.story-box button');
  const buttons = page.locator('.path-button, .circle-button');
  let reached = 0;

  for (let count = await stops.count(); count > 0; count -= 1) {
    await page.keyboard.press('Tab');

    const focused = page.locator(':is(.path-button, .circle-button):focus');

    if ((await focused.count()) > 0) {
      reached += 1;
      await expect(focused).toHaveCSS('outline-style', 'solid');
      await expect.poll(() => focused.evaluate(isWholeInMap)).toBe(true);
    }
  }

  expect(await buttons.count()).toBeGreaterThan(4);
  expect(reached).toBe(await buttons.count());
});

test('the button for the path of a story comes into sight when the focus goes back to it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 560, height: 520 });
  await showMapOf(page, signatureChange, everyKind());

  const pathButton = page.locator('.path-button').first();
  const firstCard = page.locator('.story-box').first().locator('.card').first();

  await firstCard.focus();
  await mapOf(page).hover();
  await page.mouse.wheel(0, 200);
  await expect(pathButton).not.toBeInViewport();
  await page.keyboard.press('Shift+Tab');
  await expect(pathButton).toBeFocused();
  await expect.poll(() => pathButton.evaluate(isWholeInMap)).toBe(true);
});

test('the button for a path comes into sight past the end of a long title', async ({ page }) => {
  const at = (name: string): SymbolChange => modified(symbolAt('src/a.ts', name));
  const long = at('renewTheSubscriptionsThatEndBeforeTheNextInvoiceIsSent');
  const steps = [fullStep(at('b'), 1), fullStep(at('c'), 2), fullStep(at('d'), 3)];

  await page.setViewportSize({ width: 560, height: 520 });
  await showMapOf(page, signatureChange, packageOf({ stories: [story(long, ...steps)] }));
  await mapOf(page).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');

  const pathButton = button(page, 'Path of story 1');

  await expect(pathButton).toBeFocused();
  await expect.poll(() => pathButton.evaluate(isWholeInMap)).toBe(true);
});

/** Whether all of it is on the screen, with nothing over its corners. */
function isWholeInMap(element: Element): boolean {
  const { left, right, top, bottom } = element.getBoundingClientRect();
  const edge = Math.min(6, (bottom - top) / 4);
  const corners = [left + edge, right - edge].flatMap((x) =>
    [top + edge, bottom - edge].map((y) => [x, y]),
  );

  return corners.every(([x = 0, y = 0]) => element.contains(document.elementFromPoint(x, y)));
}

/** Its first piece uses `helper` on these lines of its long code. */
function longCodeWithUses(...lines: number[]): ReviewPackage {
  const { walkthrough, ...rest } = longCode();
  const [uses, ...others] = walkthrough.edgeUses;
  const first = uses === undefined ? [] : [{ ...uses, uses: lines.map((line) => useAt(line)) }];

  return { ...rest, walkthrough: { ...walkthrough, edgeUses: [...first, ...others] } };
}

test('a press on a line opens its code at the place, far down in a long file', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, signatureChange, longCodeWithUses(702));

  const { x, y } = await middleOfLine(page.locator('.pressable-line').first());

  await page.mouse.click(x, y);
  await expect(statusOf(page)).toHaveText(/^long uses helper: /);

  const label = panelOf(page).getByText(/^Called here: helper/);

  await expect(label).toBeInViewport();
  await expect(page.locator(':focus')).toHaveText(/^Called here: helper/);
  await expect(panelOf(page).locator('mark[data-place="open"]')).toBeInViewport();
});

for (const { width, height } of [
  { width: 1280, height: 720 },
  { width: 1024, height: 640 },
  { width: 900, height: 560 },
  { width: 480, height: 900 },
]) {
  const size = `${String(width)} by ${String(height)}`;

  test(`each place of a link is in sight with its buttons in a window of ${size}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await showMapOf(page, signatureChange, longCodeWithUses(41, 701));
    await button(page, /^long(,|$)/).click();
    await panelOf(page).getByRole('button', { name: 'lines 41, 701: long uses helper' }).click();

    for (const line of [41, 701, 41]) {
      const label = panelOf(page).locator('#opened-spot');
      const mark = panelOf(page).locator('mark[data-place="open"]');

      await expect(panelOf(page).getByRole('group', { name: 'The link' })).toContainText(
        `line ${String(line)}`,
      );
      await expect(label).toHaveText(/^Called here: helper/);
      await expect.poll(() => label.evaluate(isWholeInMap)).toBe(true);
      await expect.poll(() => mark.evaluate(isWholeInMap)).toBe(true);

      const next = button(page, 'Next place');

      expect(await next.evaluate(isWholeInMap)).toBe(true);
      await next.click();
    }
  });
}

test('a drag keeps the path, and a press on an empty part of the map or a box lets it go', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, signatureChange, smallChange());

  const path = button(page, 'Path of story 2');
  const map = await boxOf(mapOf(page));
  const empty = { x: map.x + map.width - 60, y: map.y + 40 };

  await path.click();
  await expect(statusOf(page)).toHaveText(/^Path of story 2/);
  await page.mouse.move(empty.x, empty.y);
  await page.mouse.down();
  await page.mouse.move(empty.x - 30, empty.y + 20, { steps: 5 });
  await page.mouse.up();
  await expect(statusOf(page)).toHaveText(/^Path of story 2/);

  await expect(async () => {
    await page.mouse.click(empty.x, empty.y);
    await expect(statusOf(page)).toBeEmpty({ timeout: 100 });
  }).toPass();

  await path.click();
  await expect(statusOf(page)).toHaveText(/^Path of story 2/);

  const box = await boxOf(page.locator('.story-box').first());

  await page.mouse.click(box.x + box.width - 12, box.y + box.height - 6);
  await expect(statusOf(page)).toBeEmpty();
});

test('letting go of a closed story’s path doesn’t move the map at the next change', async ({
  page,
}) => {
  await page.setViewportSize({ width: 560, height: 520 });
  await showMapOf(page, signatureChange, everyKind());

  const pathButton = page.locator('.path-button').first();
  const title = page.locator('.story-box h2 button').first();

  await pathButton.click();
  await title.click();
  await pathButton.click();
  await expect(statusOf(page)).toBeEmpty();
  await mapOf(page).hover();
  await page.mouse.wheel(0, 300);
  await expect(title).not.toBeInViewport();
  await button(page, 'Detailed').click();
  await expect(button(page, 'Detailed')).toHaveAttribute('aria-pressed', 'true');
  await nextFrames(page);
  await expect(title).not.toBeInViewport();
});

test('a line can be pressed beside it, also when the map is too small to read', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, signatureChange, smallChange());

  for (let steps = 0; steps < 5; steps += 1) {
    await button(page, 'Zoom out').click();
  }

  const line = page.locator('.pressable-line').first();
  const { x, y } = await middleOfLine(line);

  expect(
    await line.evaluate((element, at) => document.elementFromPoint(at.x, at.y) === element, {
      x,
      y: y + 4,
    }),
  ).toBe(true);
});

test('a double click does what one click does', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, signatureChange, smallChange());

  const [title, pathButton] = [button(page, /^Story 1: /), button(page, 'Path of story 1')];

  await title.dblclick();
  await expect(title).toHaveAttribute('aria-expanded', 'false');
  await pathButton.dblclick();
  await expect(statusOf(page)).toHaveText(/^Path of story 1/);
  await expect(title).toHaveAttribute('aria-expanded', 'true');
});

test('the map stays where it is when a path is picked and let go', async ({ page }) => {
  await showMapOf(page, signatureChange, smallChange());

  for (const width of [1280, 560]) {
    await page.setViewportSize({ width, height: 700 });

    const before = await mapOf(page).boundingBox();

    await button(page, 'Path of story 1').click();
    await expect(statusOf(page)).toHaveText(/^Path of story 1/);

    expect(await mapOf(page).boundingBox()).toEqual(before);

    await button(page, 'Clear the path').click();
    await expect(statusOf(page)).toBeEmpty();

    expect(await mapOf(page).boundingBox()).toEqual(before);
  }
});

function topInPage(element: Element): number {
  return element.getBoundingClientRect().top + window.scrollY;
}

test('the map stays where it is with a path of many words, however wide the page is', async ({
  page,
}) => {
  await showMapOf(page, signatureChange, everyKind());

  for (const width of [1280, 1040, 1000, 880, 800, 700, 560]) {
    await page.setViewportSize({ width, height: 700 });

    const before = await mapOf(page).evaluate(topInPage);

    await page.locator('.card').filter({ hasText: 'template of' }).first().press('Enter');
    await panelOf(page).getByRole('button', { name: 'Close' }).click();
    await expect(statusOf(page)).toHaveText(/It may be longer: 1 piece has a gap, and at 2 pieces/);

    expect(await mapOf(page).evaluate(topInPage)).toBe(before);

    await button(page, 'Clear the path').click();
    await expect(statusOf(page)).toBeEmpty();
  }
});

interface PathState {
  state: string;
  go: (page: Page) => Promise<void>;
}

const STATES: readonly PathState[] = [
  { state: 'a story', go: (page) => button(page, 'Path of story 1').click() },
  { state: 'a card', go: (page) => page.locator('.card').nth(1).click() },
  {
    state: 'a link',
    go: (page) => page.locator('.code-links li button[aria-label]').first().click(),
  },
  { state: 'a circle', go: (page) => page.locator('.circle-button').first().click() },
  { state: 'detailed cards', go: (page) => button(page, 'Detailed').click() },
  {
    state: 'a kind of fact too',
    go: async (page) => {
      await button(page, /^Gap/).click();
      await button(page, 'Path of story 1').press('Enter');
    },
  },
  { state: 'closed stories', go: (page) => button(page, 'Close all').click() },
];

test('a path is accessible and offline in every state, in light and dark', async ({ page }) => {
  const { messages, requests } = logOf(page);
  const pathsShown: string[] = [];

  await page.setViewportSize(HIGH);

  for (const { change, reviewPackage } of [
    { change: hostileText },
    { change: signatureChange, reviewPackage: smallChange() },
  ] satisfies { change: OpenChange; reviewPackage?: ReviewPackage }[]) {
    await refuseOthers(page, change.address);

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto('about:blank');
      await (reviewPackage === undefined
        ? showMap(page, change)
        : showMapOf(page, change, reviewPackage));

      const before = requests.length;

      for (const { state, go } of STATES) {
        await go(page);
        await expect(page.locator('.stories[data-picked]')).toHaveCount(1);

        const { violations } = await new AxeBuilder({ page }).analyze();

        expect({
          colorScheme,
          state,
          violations: violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
        }).toEqual({ colorScheme, state, violations: [] });
        await expect(page.locator('main :is(img, script, iframe, u, marquee)')).toHaveCount(0);

        pathsShown.push(state);
      }

      expect(requests.slice(before)).toEqual([]);
    }

    await page.unrouteAll();
  }

  expect(messages).toEqual([]);
  expect(STATES.filter(({ state }) => !pathsShown.includes(state))).toEqual([]);
});

test('forced colors tell apart what is on a path, what isn’t, and a circle', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize(HIGH);
  await showMapOf(page, signatureChange, smallChange());

  const on = litCards(page).and(page.locator(':not([aria-current])')).first();
  const off = page.locator('.card[data-is-on-path="false"]').first();
  const line = page.locator('.path-lines:not([data-kind="same-code"]) .line').first();
  const colorOf = (card: Locator): Promise<string> =>
    card.evaluate((element) => getComputedStyle(element).color);

  await button(page, /^fee/).click();
  await expect(on).toHaveCSS('border-top-style', 'solid');
  await expect(on).toHaveCSS('border-top-width', '3px');
  await expect(off).toHaveCSS('border-top-width', '1px');
  expect(await colorOf(on)).not.toBe(await colorOf(off));

  await button(page, 'Path of story 1').click();
  await expect(line).toHaveCSS('stroke-dasharray', 'none');

  await page.locator('.circle-button').first().click();
  await expect(on).toHaveCSS('border-top-style', 'double');
  await expect(line).toHaveCSS('stroke-dasharray', '10px, 4px');
  await expect(page.locator('.circle-button[aria-current]')).toHaveCSS('outline-style', 'solid');
});

test('every text on the map fits its place while a path is lit', async ({ page }) => {
  await page.setViewportSize(HIGH);

  for (const reviewPackage of [everyKind(), bigChange()]) {
    await page.goto('about:blank');
    await showMapOf(page, signatureChange, reviewPackage);

    for (const press of [/^Path of story 1$/, 'Detailed', 'Close all']) {
      await button(page, press).click();
      await expect(page.locator('.stories[data-picked="story"]')).toHaveCount(1);
      expect({ press, tooLarge: await textsTooLarge(page) }).toEqual({ press, tooLarge: [] });
    }

    await page.unrouteAll();
  }
});

test('lit cards look different from the others, and a circle from a path', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, signatureChange, smallChange());

  const looks = async (): Promise<{ frame: string; dashes: string; color: string }> => {
    const card = page.locator('.card[data-is-on-path="true"]:not([aria-current])').first();
    const line = page.locator('.path-lines:not([data-kind="same-code"]) .line').first();

    return {
      frame: await card.evaluate((element) => getComputedStyle(element).boxShadow),
      ...(await line.evaluate((element) => {
        const { stroke, strokeDasharray } = getComputedStyle(element);

        return { dashes: strokeDasharray, color: stroke };
      })),
    };
  };

  await button(page, 'Path of story 1').click();

  const path = await looks();

  await page.locator('.circle-button').first().click();
  await expect(litCards(page)).toHaveCount(2);

  const circle = await looks();

  expect(path.dashes).toBe('none');
  expect(circle.dashes).toBe('10px, 4px');
  expect(circle.color).not.toBe(path.color);
  expect(circle.frame).not.toBe(path.frame);
});
