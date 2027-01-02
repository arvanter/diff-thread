/// <reference lib="dom" />
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  FileDiffStatus,
  MechanicalReason,
  UnresolvedReason,
  type ReviewPackage,
} from '@diffthread/core/types';
import { bigChange } from '../../../web/test/helpers/big-change.js';
import { longCode } from '../../../web/test/helpers/long-code.js';
import { markedFile } from '../../../web/test/helpers/marked-file.js';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import {
  REPO,
  call,
  fullStep,
  gap,
  modified,
  packageOf,
  story,
  symbolAt,
  useAt,
} from '../../../web/test/helpers/review-package.js';
import { pay, smallChange } from '../../../web/test/helpers/small-change.js';
import {
  answerWith,
  boxOf,
  button,
  closeChanges,
  goToMap,
  HIGH,
  mapOf,
  nextFrames,
  nextInPanel,
  openChange,
  panelOf,
  showStories,
  showStoriesOf,
  type Box,
  type OpenChange,
} from './helpers/open-change.js';
import { openAllIn } from './helpers/open-groups.js';
import { isOpenedCardInSight } from './helpers/opened-card-in-sight.js';
import { logOf, refuseOthers } from './helpers/page-log.js';

let signatureChange: OpenChange;
/** Has gaps, a circle, set-aside files, and names and code that hold HTML. */
let hostileText: OpenChange;

test.beforeAll(async () => {
  signatureChange = await openChange('signature-change');
  hostileText = await openChange('hostile-text', { installed: 'installed' });
});

test.afterAll(closeChanges);

function codeOf(page: Page): Locator {
  return page.getByRole('group', { name: 'Code and its links' });
}

function titleOf(page: Page): Locator {
  return panelOf(page).getByRole('heading', { level: 2 });
}

function gripOf(page: Page): Locator {
  return page.getByRole('separator', { name: 'Width of the code panel' });
}

async function pressAll(page: Page, ...names: string[]): Promise<void> {
  for (const name of names) {
    await button(page, name).click();
  }
}

/** For a button that scrolls with the code, which a mouse would bring into sight first. */
async function pressWithoutScrolling(page: Page, name: string): Promise<void> {
  await button(page, name).evaluate((element: HTMLElement) => {
    element.click();
  });
}

/** The code, or all above the bar of the panel: what scrolls depends on the height of the window. */
async function boxOfCode(page: Page): Promise<Locator> {
  const isCode = await codeOf(page).evaluate((code) => getComputedStyle(code).overflowY === 'auto');

  return isCode
    ? codeOf(page)
    : panelOf(page).locator(`> div:not(${SHARED_PARTS.panelBar}):has(h2)`);
}

interface EdgeOfCode {
  /** The numbers in its file, on both sides, of the row that the top edge of the box runs through. */
  rows: number[];
  /** How far that row starts above the edge. */
  above: number;
}

async function edgeOf(page: Page): Promise<EdgeOfCode> {
  return (await boxOfCode(page)).evaluate((box) => {
    const { left, top } = box.getBoundingClientRect();
    const row = document.elementFromPoint(left + 40, top + 2)?.closest('tr');
    const { old, now } = row?.dataset ?? {};

    return {
      rows: [old, now].filter((number) => number !== undefined).map(Number),
      above: top - (row?.getBoundingClientRect().top ?? NaN),
    };
  });
}

/** How far the line that was at the edge has moved from there. */
async function movedFrom(page: Page, before: EdgeOfCode): Promise<number> {
  const { rows, above } = await edgeOf(page);

  return rows.some((row) => before.rows.includes(row)) ? Math.abs(above - before.above) : Infinity;
}

/** In pixels: less than a row that doesn't wrap. */
const PART_OF_A_ROW = 12;

async function readFarDown(page: Page): Promise<EdgeOfCode> {
  await showStoriesOf(page, signatureChange, longCode());
  await button(page, /^long/).click();
  await (
    await boxOfCode(page)
  ).evaluate((box) => {
    box.scrollTop = box.scrollHeight * 0.8;
  });
  await expect.poll(async () => (await edgeOf(page)).rows[0]).toBeGreaterThan(500);

  const { above } = await edgeOf(page);

  await (
    await boxOfCode(page)
  ).evaluate((box, distance) => {
    box.scrollTop -= distance;
  }, above - PART_OF_A_ROW);
  await expect.poll(async () => (await edgeOf(page)).above).toBeCloseTo(PART_OF_A_ROW, 0);

  return edgeOf(page);
}

/** Goes to the link to `main`, below all of the open code of `long`. */
async function goToTheEnd(page: Page): Promise<Locator> {
  const link = codeOf(page).getByRole('button', { name: 'main', exact: true });

  await expect(async () => {
    await link.scrollIntoViewIfNeeded();
    await nextFrames(page);
    await expect(link).toBeInViewport({ timeout: 100 });
  }).toPass();

  return link;
}

async function readToTheEnd(page: Page): Promise<Locator> {
  await showStoriesOf(page, signatureChange, longCode());
  await button(page, /^long/).click();

  return goToTheEnd(page);
}

/** In whole pixels, rounded only once. */
async function belowEdge(page: Page, link: Locator): Promise<number> {
  const topOf = (element: Element): number => element.getBoundingClientRect().top;

  return Math.round((await link.evaluate(topOf)) - (await (await boxOfCode(page)).evaluate(topOf)));
}

async function dragGrip(
  page: Page,
  distance: number,
  mouseButton: 'left' | 'right' = 'left',
): Promise<void> {
  const { x, y } = await boxOf(gripOf(page));

  await page.mouse.move(x + 2, y + 100);
  await page.mouse.down({ button: mouseButton });
  await page.mouse.move(x + 2 + distance, y + 140, { steps: 12 });
  await page.mouse.up({ button: mouseButton });
}

interface ChangeOfSize {
  what: string;
  change: (page: Page) => Promise<void>;
}

const NARROWER: ChangeOfSize = {
  what: 'a narrower panel, by keyboard',
  change: async (page) => {
    await gripOf(page).focus();

    for (const key of ['ArrowRight', 'ArrowRight', 'Home']) {
      await page.keyboard.press(key);
    }
  },
};

const OTHER_SECTION: ChangeOfSize = {
  what: 'another section',
  change: async (page) => {
    await page.getByRole('link', { name: /^Gaps/ }).click();
    await expect(codeOf(page)).toBeHidden();
    await page.getByRole('link', { name: 'Map', exact: true }).click();
    await expect(codeOf(page)).toBeVisible();
  },
};

const LOW = { width: 1320, height: 560 };
/** As a page of 1,320 by 900 pixels that is shown at one and a half times its size. */
const ZOOMED = { width: 880, height: 600 };

const CHANGES_OF_SIZE: readonly ChangeOfSize[] = [
  { what: 'a wider panel, by dragging', change: (page) => dragGrip(page, -180) },
  NARROWER,
  { what: 'two columns', change: (page) => pressWithoutScrolling(page, 'Side by side') },
  { what: 'full screen', change: (page) => pressAll(page, 'Full screen') },
  { what: 'one column', change: (page) => pressWithoutScrolling(page, 'One column') },
  { what: 'the map again', change: (page) => pressAll(page, 'Back to the map') },
  OTHER_SECTION,
  { what: 'a larger page', change: (page) => page.setViewportSize(ZOOMED) },
  { what: 'the first size', change: (page) => page.setViewportSize(HIGH) },
];

test('the code keeps its place, whatever changes its size', async ({ page }) => {
  await page.setViewportSize(HIGH);

  const place = await readFarDown(page);

  for (const { what, change } of CHANGES_OF_SIZE) {
    await change(page);
    await expect.poll(() => movedFrom(page, place), what).toBeLessThanOrEqual(1);
  }
});

test('the code keeps its place in a low window too, where all of the panel scrolls', async ({
  page,
}) => {
  await page.setViewportSize(LOW);

  const place = await readFarDown(page);

  for (const { what, change } of [NARROWER, OTHER_SECTION]) {
    await change(page);
    await expect.poll(() => movedFrom(page, place), what).toBeLessThanOrEqual(1);
  }
});

test('the way back leads to where the reviewer was in the code', async ({ page }) => {
  await page.setViewportSize(HIGH);

  const link = await readToTheEnd(page);
  const place = await belowEdge(page, link);

  await link.click();
  await expect(page.getByRole('heading', { level: 2, name: 'main' })).toBeFocused();
  expect(await codeOf(page).evaluate((box) => box.scrollTop)).toBe(0);
  await button(page, 'Back to long').click();
  await expect.poll(() => belowEdge(page, link)).toBe(place);
});

test('the way back leads there in a low window too', async ({ page }) => {
  await page.setViewportSize(LOW);

  const link = await readToTheEnd(page);
  const place = await belowEdge(page, link);

  await link.click();
  await button(page, 'Back to long').click();
  await expect.poll(() => belowEdge(page, link)).toBe(place);
});

test('the grip follows the pointer, and the panel gets the width that the map loses', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showStoriesOf(page, signatureChange, longCode(100));
  await button(page, /^long/).click();

  const layout = async (): Promise<number[]> => {
    await nextFrames(page);

    return (await Promise.all([mapOf(page), gripOf(page), codeOf(page)].map(boxOf))).flatMap(
      ({ x, width }) => [x, width],
    );
  };

  const [mapStart = 0, mapWidth = 0, gripStart = 0, gripWidth = 0, codeStart = 0, codeWidth = 0] =
    await layout();

  await dragGrip(page, -100, 'right');
  expect(await layout()).toEqual([mapStart, mapWidth, gripStart, gripWidth, codeStart, codeWidth]);

  await dragGrip(page, -100);
  expect(await layout()).toEqual([
    mapStart,
    mapWidth - 100,
    gripStart - 100,
    gripWidth,
    codeStart - 100,
    codeWidth + 100,
  ]);
});

/** The part of the width that the panel has, in percent. */
async function shareOfPanel(page: Page): Promise<number> {
  const { width } = await boxOf(panelOf(page));

  return (100 * width) / (await boxOf(page.locator('.map-and-panel'))).width;
}

test('the grip says the width that the panel has, also where the map gives no more', async ({
  page,
}) => {
  await showStoriesOf(page, signatureChange, longCode(100));
  await page.setViewportSize({ width: 1000, height: 900 });
  await button(page, /^long/).click();
  await gripOf(page).focus();

  for (const key of ['End', 'ArrowRight', 'Home']) {
    await page.keyboard.press(key);
    await nextFrames(page);

    const said = Number(await gripOf(page).getAttribute('aria-valuenow'));

    expect(Math.abs(said - (await shareOfPanel(page))), key).toBeLessThan(1);
  }
});

test('a press with Ctrl, which opens a menu on a Mac, doesn’t grab the grip', async ({ page }) => {
  await showStoriesOf(page, signatureChange, longCode(100));
  await button(page, /^long/).click();

  const before = await boxOf(panelOf(page));

  await page.keyboard.down('Control');
  await dragGrip(page, -100);
  await page.keyboard.up('Control');
  await nextFrames(page);
  expect(await boxOf(panelOf(page))).toEqual(before);
});

test('neither the map nor the panel gets too narrow, and no text is marked on the way', async ({
  page,
}) => {
  await showStoriesOf(page, signatureChange, longCode(100));
  await button(page, /^long/).click();

  const widths = async (): Promise<number[]> =>
    Promise.all([mapOf(page), panelOf(page)].map(async (part) => (await boxOf(part)).width));

  for (const { size, narrowest, widest } of [
    { size: HIGH, narrowest: [920, 340], widest: [440, 820] },
    { size: ZOOMED, narrowest: [480, 340], widest: [440, 380] },
  ]) {
    await page.setViewportSize(size);
    await dragGrip(page, 600);
    expect(await widths()).toEqual(narrowest);
    await dragGrip(page, -900);
    expect(await widths()).toEqual(widest);
    expect(
      await page.evaluate(() => [
        document.documentElement.scrollWidth,
        getSelection()?.toString() ?? '',
      ]),
    ).toEqual([size.width, '']);
  }
});

test('Escape leaves full screen and closes the panel, also after a click in it', async ({
  page,
}) => {
  await showStoriesOf(page, signatureChange, longCode(100));
  await button(page, /^long/).click();
  await pressAll(page, 'Full screen');
  await page.getByText('function, changed, 200 lines added').click();
  await page.keyboard.press('Escape');
  await expect(mapOf(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(codeOf(page)).toBeHidden();
});

test('the code scrolls in the panel, and the page has only its own height to scroll', async ({
  page,
}) => {
  const isMoreThanSection = (): Promise<boolean> =>
    page.evaluate(() => {
      const bottom = document.querySelector('main')?.getBoundingClientRect().bottom ?? NaN;
      const height = Math.max(window.innerHeight, bottom + window.scrollY);

      return document.documentElement.scrollHeight > height + 1;
    });

  const isMoreThanWindow = (): Promise<boolean> =>
    page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);

  await showStoriesOf(page, signatureChange, longCode(100));
  await button(page, /^long/).click();

  for (const [width, height] of [
    [1320, 900],
    [900, 700],
    [700, 800],
    [1320, 500],
  ] as const) {
    await page.setViewportSize({ width, height });

    expect([width, height, await isMoreThanSection()]).toEqual([width, height, false]);

    await pressAll(page, 'Full screen');
    expect([width, height, await isMoreThanWindow()]).toEqual([width, height, false]);
    await pressAll(page, 'Back to the map');
  }
});

/** Pieces with long names, each of which uses the next. */
function longNames(): ReviewPackage {
  const code = markedFile('src/refund-request-details.component.ts', [
    ...Array.from({ length: 4 }, (_, index) => `+step(${String(index)});`),
  ]);
  const [first, ...rest] = ['open', 'check', 'send', 'close'].map((step) =>
    symbolAt(
      code.source.head?.filePath ?? '',
      `RefundRequestDetailsComponent.${step}TheWholeRequest`,
    ),
  );
  const names = first === undefined ? [] : [first, ...rest];
  const changes = names.map((name, index) => modified(name, code.hunk(index + 1)));

  return packageOf(
    {
      stories: changes
        .slice(0, 1)
        .map((change) =>
          story(change, ...changes.slice(1).map((next, index) => fullStep(next, index + 1))),
        ),
      edgeUses: names.slice(1).flatMap((name, index) => {
        const from = names[index];

        return from === undefined ? [] : [{ edge: call(from, name), uses: [useAt(index + 1)] }];
      }),
    },
    { sources: [code.source] },
  );
}

test('there is room for code in a low window, whatever the names around it take', async ({
  page,
}) => {
  await showStoriesOf(page, signatureChange, longNames());
  await button(page, /^RefundRequestDetailsComponent\.checkTheWholeRequest, read/).click();
  await button(page, 'RefundRequestDetailsComponent.sendTheWholeRequest').last().click();
  await expect(button(page, /^Back to RefundRequest/)).toBeVisible();

  for (const [width, height] of [
    [1280, 650],
    [900, 620],
    [900, 700],
    [480, 900],
  ] as const) {
    await page.setViewportSize({ width, height });

    const room = await (await boxOfCode(page)).evaluate((box) => box.clientHeight);

    expect([width, height, room >= 150]).toEqual([width, height, true]);
  }
});

test('the bar stays at the bottom of the panel, whatever scrolls or opens', async ({ page }) => {
  await showStoriesOf(page, signatureChange, longCode());

  /** In the panel, since a press can scroll a low page. */
  const barInPanel = async (): Promise<Box> => {
    const bar = await boxOf(page.locator(SHARED_PARTS.panelBar));
    const { x, y } = await boxOf(panelOf(page));

    return { ...bar, x: bar.x - x, y: bar.y - y };
  };

  for (const [width, height] of [
    [1320, 900],
    [1280, 560],
    [480, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await button(page, /^long/).first().press('Enter');
    await nextFrames(page);

    const before = await barInPanel();
    const { height: panelHeight } = await boxOf(panelOf(page));
    const size = `${String(width)} by ${String(height)}`;

    expect(Math.abs(panelHeight - before.y - before.height), size).toBeLessThan(2);

    await (
      await boxOfCode(page)
    ).evaluate((box) => {
      box.scrollTop = 400;
    });
    await nextFrames(page);
    expect(await barInPanel(), `${size}, scrolled`).toEqual(before);

    await nextInPanel(page).press('Enter');
    await nextFrames(page);
    expect(await barInPanel(), `${size}, other code`).toEqual(before);
  }

  const expectAtTheBottom = async (where: string): Promise<void> => {
    await nextFrames(page);

    const { height } = await boxOf(panelOf(page));
    const bar = await barInPanel();

    expect(Math.abs(height - bar.y - bar.height), where).toBeLessThan(2);
  };

  await button(page, 'Full screen').press('Enter');
  await expectAtTheBottom('full screen');
  await button(page, 'Back to the map').press('Enter');
  await button(page, 'Back to Files').press('Enter');
  await expectAtTheBottom('beside the boxes of files');
});

test('the reading order is where the reviewer left it, after code and other sections', async ({
  page,
}) => {
  await showStoriesOf(page, signatureChange, bigChange(12));
  await pressAll(page, 'Code panel');

  const order = page.getByRole('group', { name: 'Pieces in reading order' });
  const piece = order.getByRole('button', { name: /^Story6Service.handle3 / });

  await piece.scrollIntoViewIfNeeded();

  const before = await boxOf(piece);

  await piece.click();
  await expect(order).toBeHidden();
  await pressAll(page, 'Reading order');
  await expect.poll(() => boxOf(piece)).toEqual(before);

  await page.getByRole('link', { name: 'Overview' }).click();
  await expect(order).toBeHidden();
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect.poll(() => boxOf(piece)).toEqual(before);
});

test('a card opens its code beside the map, by click and by keyboard, and stays in sight', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);

  for (const { by, open } of [
    { by: 'click', open: (card: Locator) => card.click() },
    { by: 'keyboard', open: (card: Locator) => card.press('Enter') },
  ]) {
    await showStories(page, signatureChange);
    await page.reload();
    await goToMap(page, 'Stories');
    await mapOf(page).hover();
    await page.mouse.wheel(-900, 0);

    const card = button(page, /^quote/);

    await expect.poll(async () => (await boxOf(card)).x, by).toBeGreaterThan(900);

    const { width } = await boxOf(card);

    await open(card);
    await expect(titleOf(page), by).toBeFocused();
    await expect(titleOf(page), by).toHaveText('quote');
    await expect(card, by).toHaveAttribute('aria-current', 'true');

    const [map, panel] = [await boxOf(mapOf(page)), await boxOf(panelOf(page))];

    expect(panel.x, by).toBeGreaterThanOrEqual(map.x + map.width);
    expect(panel.y, by).toBe(map.y);
    expect(await isOpenedCardInSight(page), by).toBe(true);
    expect((await boxOf(card)).width, by).toBe(width);
  }
});

test('the card whose code is open stays in sight when the map gets smaller', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showStories(page, signatureChange);
  await mapOf(page).hover();
  await page.mouse.wheel(-900, 0);
  await button(page, /^quote/).click();
  await expect(titleOf(page)).toBeFocused();
  await gripOf(page).focus();

  for (const change of [
    () => page.keyboard.press('ArrowLeft'),
    () => page.keyboard.press('End'),
    () => page.setViewportSize({ width: 1000, height: 640 }),
  ]) {
    await change();
    await expect.poll(() => isOpenedCardInSight(page)).toBe(true);
  }

  await mapOf(page).hover();
  await page.mouse.wheel(2000, 0);
  await expect(page.locator(`${SHARED_PARTS.card}[aria-current="true"]`)).not.toBeInViewport();
  await page.setViewportSize({ width: 980, height: 620 });
  await expect(page.locator(`${SHARED_PARTS.card}[aria-current="true"]`)).not.toBeInViewport();
});

test('in a window too narrow for both, the code opens below the map', async ({ page }) => {
  await page.setViewportSize({ width: 860, height: 900 });
  await showStories(page, signatureChange);
  await button(page, /^quote/).click();
  await expect(titleOf(page)).toBeFocused();

  const [map, panel] = [await boxOf(mapOf(page)), await boxOf(panelOf(page))];

  expect([panel.x, panel.width]).toEqual([map.x, map.width]);
  expect(panel.y).toBeGreaterThanOrEqual(map.y + map.height);
  expect(await isOpenedCardInSight(page)).toBe(true);
  await expect(titleOf(page)).toBeInViewport();
  await expect(gripOf(page)).toHaveCount(0);
});

test('the map goes along with the code and keeps its zoom, also when keys open and close it', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showStoriesOf(page, signatureChange, bigChange(12));
  await pressAll(page, 'Open all', 'Whole map');

  const opened = page.locator(`${SHARED_PARTS.card}[aria-current="true"]`);
  const zoomOf = (card: Locator): Promise<number> =>
    card.evaluate((element) => element.getBoundingClientRect().width);

  const zoom = await zoomOf(page.locator(SHARED_PARTS.card).first());

  await page.locator(SHARED_PARTS.card).first().click();
  await expect(titleOf(page)).toBeFocused();
  expect(await zoomOf(opened)).toBeCloseTo(zoom, 3);

  for (let count = 0; count < 3; count += 1) {
    const before = await opened.getAttribute('id');

    await nextInPanel(page).press('Enter');
    await expect(nextInPanel(page)).toBeFocused();
    await expect(opened).not.toHaveAttribute('id', before ?? '');
    expect(await zoomOf(opened)).toBeCloseTo(zoom, 3);
    expect(await isOpenedCardInSight(page)).toBe(true);
  }

  const last = page.locator(`[id="${(await opened.getAttribute('id')) ?? ''}"]`);

  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toBeHidden();
  await expect(last).toBeFocused();
  expect(await zoomOf(last)).toBeCloseTo(zoom, 3);
});

test('a drag that starts on a card moves the map, and opens no code', async ({ page }) => {
  await showStories(page, signatureChange);

  const card = button(page, /^quote/);
  const { x, y } = await boxOf(card);

  await card.hover();
  await page.mouse.down();
  await page.mouse.move(x + 150, y + 60, { steps: 5 });
  await page.mouse.move(x + 220, y + 90, { steps: 5 });
  await page.mouse.up();

  await expect.poll(async () => (await boxOf(card)).x).toBeGreaterThan(x + 60);
  await expect(panelOf(page)).toBeHidden();
});

test('a gap far down in the list opens with its label in sight, on a page seen from its top', async ({
  page,
}) => {
  const { walkthrough, ...rest } = longCode();
  const long = symbolAt('src/long.ts', 'long');
  const gaps = Array.from({ length: 40 }, (_, index) => ({
    edge: gap(long, `late${String(index)}(...)`, UnresolvedReason.callbackParameter),
    uses: [useAt(600 + index)],
  }));

  await page.setViewportSize(HIGH);
  await answerWith(page, {
    ...rest,
    walkthrough: { ...walkthrough, edgeUses: [...walkthrough.edgeUses, ...gaps] },
  });
  await page.goto(`${signatureChange.address}#gaps`);
  await page.getByRole('link', { name: 'long', exact: true }).last().click();

  const focused = page.locator(':focus');

  await expect(focused).toContainText('Gap: late39(...)');
  await expect(focused).toBeInViewport({ ratio: 1 });
  await expect(panelOf(page).locator('[data-now]:has(+ :focus) .number').last()).toHaveText('639');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('in a small window the page stays when code opens', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 800 });
  await showStories(page, signatureChange);
  await button(page, /^quote/).click();
  await expect(titleOf(page)).toBeFocused();
  await expect(titleOf(page)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('the way back gives the focus to something in sight', async ({ page }) => {
  await answerWith(page, longCode());

  for (const size of [HIGH, LOW]) {
    await page.setViewportSize(size);
    await page.goto('about:blank');
    await showStories(page, signatureChange);
    await button(page, /^long/).click();
    await (await goToTheEnd(page)).click();
    await button(page, 'Back to long').click();
    await expect(titleOf(page)).toHaveText('long');
    await expect(page.locator('.code-panel:focus, .code-panel :focus')).toBeInViewport();
  }
});

test('the way back to a gap that was left behind gives the focus to the title', async ({
  page,
}) => {
  const { walkthrough, ...rest } = longCode();
  const late = {
    edge: gap(symbolAt('src/long.ts', 'long'), 'late(...)', UnresolvedReason.callbackParameter),
    uses: [useAt(300)],
  };

  await page.setViewportSize(HIGH);
  await answerWith(page, {
    ...rest,
    walkthrough: { ...walkthrough, edgeUses: [...walkthrough.edgeUses, late] },
  });
  await page.goto(`${signatureChange.address}#gaps`);
  await page.getByRole('link', { name: 'long', exact: true }).last().click();
  await expect(page.locator(':focus')).toContainText('Gap: late(...)');
  await (await goToTheEnd(page)).click();
  await button(page, 'Back to long').click();
  await expect(titleOf(page)).toBeFocused();
});

test('the code panel works by keyboard alone, with a visible focus', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showStoriesOf(page, signatureChange, smallChange());
  await button(page, /^refund/).press('Enter');
  await expect(titleOf(page)).toBeFocused();

  const stops = page.locator('.panel-grip, .code-panel :is(button, a, [tabindex="0"])');
  const names = await stops.allTextContents();
  const reached: string[] = [];

  expect(names.length).toBeGreaterThan(12);
  await gripOf(page).focus();

  for (const name of names) {
    const focused = page.locator(':focus');

    reached.push((await focused.textContent()) ?? '');
    await expect(focused, name).toHaveCSS('outline-style', 'solid');
    await expect(focused, name).toHaveCSS('outline-width', '3px');
    await expect(focused, name).toBeInViewport();
    await page.keyboard.press('Tab');
  }

  expect(reached).toEqual(names);
  await expect(panelOf(page).locator(':focus')).toHaveCount(0);
});

const PLACES_OF_CODE = [
  { place: 'code with a gap', go: (page: Page) => button(page, /, Gap/).first().press('Enter') },
  { place: 'two columns', go: (page: Page) => pressAll(page, 'Side by side') },
  { place: 'the next piece', go: (page: Page) => nextInPanel(page).click() },
  { place: 'full screen', go: (page: Page) => pressAll(page, 'Full screen') },
  { place: 'the reading order', go: (page: Page) => pressAll(page, 'Reading order') },
  { place: 'the set-aside files', go: (page: Page) => openAllIn(page, /^Set aside/) },
  { place: 'the gaps', go: (page: Page) => openAllIn(page, /^Gaps/) },
] as const;

/** A small change with one more line of each kind that the lists of the page can open. */
function changeWithLists(): ReviewPackage {
  const { walkthrough, ...rest } = smallChange();
  const lockfile = markedFile('pnpm-lock.yaml', [' a: 1', '-b: 1', '+b: \u200b2']);
  const lost = symbolAt('src/lost.ts', 'lost');

  return {
    ...rest,
    walkthrough: {
      ...walkthrough,
      mechanicalChanges: [
        { repoId: REPO, filePath: 'pnpm-lock.yaml', reason: MechanicalReason.lockfile },
      ],
      unclassifiedChanges: [modified(lost, markedFile('src/lost.ts', ['-lost();']).hunk())],
    },
    setAside: [
      {
        repoId: REPO,
        filePath: 'pnpm-lock.yaml',
        status: FileDiffStatus.modified,
        hunks: [lockfile.hunk()],
      },
    ],
  };
}

test('code is accessible and offline wherever it opens, in light and dark', async ({ page }) => {
  const { messages, requests } = logOf(page);
  const placesWithCode: string[] = [];

  for (const { change, reviewPackage } of [
    { change: hostileText },
    { change: signatureChange, reviewPackage: changeWithLists() },
  ]) {
    await refuseOthers(page, change.address);

    if (reviewPackage !== undefined) {
      await answerWith(page, reviewPackage);
    }

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto('about:blank');
      await showStories(page, change);

      const before = requests.length;

      for (const { place, go } of PLACES_OF_CODE) {
        await go(page);

        const { violations } = await new AxeBuilder({ page }).analyze();

        expect({
          colorScheme,
          place,
          violations: violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
        }).toEqual({ colorScheme, place, violations: [] });
        await expect(page.locator('main :is(img, script, iframe, u, marquee)')).toHaveCount(0);

        placesWithCode.push(...((await page.locator('.code-table').count()) > 0 ? [place] : []));
      }

      expect(requests.slice(before)).toEqual([]);
    }

    await page.unrouteAll();
  }

  expect(messages).toEqual([]);
  expect(PLACES_OF_CODE.filter(({ place }) => !placesWithCode.includes(place))).toEqual([
    expect.objectContaining({ place: 'the reading order' }),
  ]);
});

test('a theme with forced colors still tells which card is open, and what is written out', async ({
  page,
}) => {
  const code = markedFile(pay.filePath, ['+pay(\u202e1);']);

  await page.emulateMedia({ forcedColors: 'active' });
  await showStoriesOf(
    page,
    signatureChange,
    packageOf({ stories: [story(modified(pay, code.hunk()))] }, { sources: [code.source] }),
  );

  const card = page.locator(SHARED_PARTS.card);
  const { width } = await boxOf(card);

  await expect(card).toHaveCSS('border-left-width', '1px');
  await card.click();
  await expect(card).toHaveCSS('border-left-width', '8px');
  expect((await boxOf(card)).width).toBe(width);
  await expect(page.locator('.escape')).toHaveText('\\u{202e}');
  await expect(page.locator('.escape')).toHaveCSS('outline-style', 'solid');
});

/** Many times as long as each press takes, for a slow machine. */
const NO_LONG_WAIT = { timeout: 5_000 };

test('the longest file a package can hold opens as a whole without a long wait', async ({
  page,
}) => {
  const count = 28_000;
  const code = markedFile(
    pay.filePath,
    Array.from({ length: count }, (_, index) => {
      const sign = index % 4 === 0 ? '+' : ' ';

      return `${sign}  total.add(${String(index)}, price);`;
    }),
  );
  const lines = page.locator('.code-panel tr[data-now]');
  const tool = (name: string): Locator => panelOf(page).getByRole('button', { name });

  await showStoriesOf(
    page,
    signatureChange,
    packageOf({ stories: [story(modified(pay, code.hunk()))] }, { sources: [code.source] }),
  );
  await page.locator(SHARED_PARTS.card).click();
  await expect(lines).toHaveCount(1_000, NO_LONG_WAIT);

  for (const shown of [11_000, 21_000, count]) {
    await tool('of the file').or(tool('Whole file')).click(NO_LONG_WAIT);
    await expect(lines).toHaveCount(shown, NO_LONG_WAIT);
  }

  await tool('Side by side').click(NO_LONG_WAIT);
  await expect(tool('Side by side')).toHaveAttribute('aria-pressed', 'true', NO_LONG_WAIT);
  await tool('Full screen').click(NO_LONG_WAIT);
  await expect(tool('Back to the map')).toBeInViewport(NO_LONG_WAIT);
});

test('a line with very many characters that hide opens as a whole without a long wait', async ({
  page,
}) => {
  const count = 150_000;
  const code = markedFile(pay.filePath, [`+${'a\u200b'.repeat(count)}`]);

  await showStoriesOf(
    page,
    signatureChange,
    packageOf({ stories: [story(modified(pay, code.hunk()))] }, { sources: [code.source] }),
  );
  await page.locator(SHARED_PARTS.card).click();
  await button(page, /^Show the other/).click(NO_LONG_WAIT);
  await expect(page.locator('.escape')).toHaveCount(count, NO_LONG_WAIT);
});
