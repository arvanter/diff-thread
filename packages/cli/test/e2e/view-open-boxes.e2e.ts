/// <reference lib="dom" />
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { linked } from '../../../web/test/helpers/made-up-change.js';
import { mapByFolderReview } from '../../../web/test/helpers/map-by-folder-change.js';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import {
  fullStep,
  modified,
  packageOf,
  story,
  symbolAt,
} from '../../../web/test/helpers/review-package.js';
import { smallChange } from '../../../web/test/helpers/small-change.js';
import { closeBoxes } from './helpers/close-boxes.js';
import { cutOrCovered } from './helpers/cut-or-covered.js';
import { isFocusInSight } from './helpers/focus-in-sight.js';
import { middleOfLine } from './helpers/middle-of-line.js';
import { moveOf } from './helpers/move-of.js';
import {
  answerWith,
  button,
  closeChanges,
  mapOf,
  nextFrames,
  openChange,
  panelOf,
  pressTool,
  showMap,
  showMapOf,
  type Box,
  type OpenChange,
} from './helpers/open-change.js';

let served: OpenChange;

test.beforeAll(async () => {
  served = await openChange('file-lifecycle');
});

test.afterAll(closeChanges);

const {
  boxTitle,
  cardInFile,
  file,
  fileTitle,
  group,
  lineOfBoxes,
  openedFile,
  roundButton,
  viewport,
} = SHARED_PARTS;

const WIDE = { width: 1440, height: 900 };
const NORMAL = { width: 1000, height: 800 };
const LIST_BUTTON = /^\d+ lines? behind boxes$/;

/** To the hundredth of a pixel, which is less than anyone sees and more than a computer is off by. */
const EXACT = 2;

/** The recorded big change has no cards for its unchanged code. With them there are 29. */
const LINES_BETWEEN_BOXES = 34;

async function showBoxes(page: Page, reviewPackage: ReviewPackage): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('about:blank');
  await showMapOf(page, served, reviewPackage);
  await expect(page.locator(group).first()).toBeVisible();
  await nextFrames(page);
}

const inFolder = (page: Page, part = ''): Locator =>
  page.locator(`${group}[aria-label^="Group Folder, "] ${part}`);

const openFolder = async (page: Page): Promise<void> => {
  await button(page, 'Open Folder').press('Enter');
  await expect(button(page, 'Close Folder')).toBeFocused();
  await nextFrames(page);
};

async function placeOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();

  if (box === null) {
    throw new Error('not on the screen');
  }

  return box;
}

/** Of its first words, which are the name in a title. */
const placeOfWords = (locator: Locator): Promise<Box> =>
  locator.evaluate((shown) => {
    const range = document.createRange();

    range.selectNodeContents(shown.firstElementChild ?? shown);

    const { x, y, width, height } = range.getBoundingClientRect();

    return { x, y, width, height };
  });

interface Held {
  shown: Box;
  map: Box;
  zoom: number;
  scrolled: number;
}

async function heldBy(page: Page, shown: Locator): Promise<Held> {
  await nextFrames(page);

  return {
    shown: await placeOf(shown),
    map: await placeOf(mapOf(page)),
    zoom: (await moveOf(page)).zoom,
    scrolled: await page.evaluate(() => window.scrollY),
  };
}

function expectSame(now: Held, before: Held, what: string): void {
  expect(now.shown.x, what).toBeCloseTo(before.shown.x, EXACT);
  expect(now.shown.y, what).toBeCloseTo(before.shown.y, EXACT);
  expect(now.map, what).toEqual(before.map);
  expect(now.zoom, what).toBe(before.zoom);
  expect(now.scrolled, what).toBe(before.scrolled);
}

async function isWholeInMap(page: Page, shown: Locator): Promise<boolean> {
  const [part, map] = [await placeOf(shown), await placeOf(mapOf(page))];

  return (
    part.x >= map.x &&
    part.y >= map.y &&
    part.x + part.width <= map.x + map.width &&
    part.y + part.height <= map.y + map.height
  );
}

const opensFromItsTitle =
  (size: typeof WIDE) =>
  async ({ page }: { page: Page }): Promise<void> => {
    test.slow();
    await page.setViewportSize(size);
    await showBoxes(page, mapByFolderReview());

    const count = await page.locator(roundButton).count();
    let triedByTitle = 0;
    let buttonsCutOff = 0;

    expect(count).toBeGreaterThan(5);

    for (let index = 0; index < count; index += 1) {
      await button(page, 'Whole map').click();
      await nextFrames(page);

      const round = page.locator(roundButton).nth(index);
      const id = (await round.getAttribute('id')) ?? '';
      const box = page.locator(`${group}:has([id="${id}"])`);
      const title = page.locator(`${group}:has([id="${id}"]) ${boxTitle}`);
      const name = `box ${String(index)}`;

      const isOpen = async (): Promise<boolean> =>
        ((await round.getAttribute('aria-label')) ?? '').startsWith('Close ');

      let [before, view] = [await heldBy(page, box), await moveOf(page)];

      const expectHeld = async (what: string, isOpenNow: boolean): Promise<void> => {
        expect(await isOpen(), `${name}, ${what}`).toBe(isOpenNow);
        expectSame(await heldBy(page, box), before, `${name}, ${what}`);

        const { x, y } = await moveOf(page);

        if (!isOpenNow) {
          expect(x, `${name}, ${what}`).toBeCloseTo(view.x, EXACT);
          expect(y, `${name}, ${what}`).toBeCloseTo(view.y, EXACT);
        }
      };

      expect(await isWholeInMap(page, round), name).toBe(true);
      await round.click();
      await expectHeld('opened by mouse', true);
      await page.waitForTimeout(600);

      if (await isWholeInMap(page, round)) {
        const { x, y, width, height } = await placeOf(round);

        await page.mouse.click(x + width / 2, y + height / 2);
      } else {
        buttonsCutOff += 1;
        await page.keyboard.press('Enter');
      }

      await expectHeld('closed again', false);
      await round.focus();

      for (const expected of [true, false]) {
        await page.keyboard.press('Enter');
        await expectHeld('Enter on the button', expected);
        await expect(round).toBeFocused();
      }

      if ((await title.count()) > 0) {
        triedByTitle += 1;
        await title.focus();
        await page.keyboard.press('Enter');
        expect(await isOpen(), name).toBe(false);
        [before, view] = [await heldBy(page, box), await moveOf(page)];

        for (const expected of [true, false]) {
          await page.keyboard.press('Enter');
          await expectHeld('Enter on the title', expected);
          await expect(title).toBeFocused();
        }

        await page.keyboard.press('Escape');
      }
    }

    expect(triedByTitle).toBeGreaterThan(5);
    expect(buttonsCutOff).toBeGreaterThan(0);
  };

test(
  'a box opens and closes with its title in place, by mouse and keyboard, at 1440',
  opensFromItsTitle(WIDE),
);
test(
  'a box opens and closes with its title in place, by mouse and keyboard, at 1000',
  opensFromItsTitle(NORMAL),
);

test('a box that is closed far from its title is in sight afterwards', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await showBoxes(page, mapByFolderReview());
  await openFolder(page);

  const round = inFolder(page, roundButton);
  const map = await placeOf(mapOf(page));
  const place = await placeOf(round);

  await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
  await page.mouse.wheel(place.x - map.x - 60, 0);
  await expect.poll(async () => (await placeOf(round)).x).toBeCloseTo(map.x + 60, 0);

  const name = await placeOf(inFolder(page, `${boxTitle} > :first-child`));

  expect(name.x + name.width).toBeLessThan(map.x);

  const before = await heldBy(page, round);

  await page.mouse.click(
    before.shown.x + before.shown.width / 2,
    before.shown.y + before.shown.height / 2,
  );
  await expect(button(page, 'Open Folder')).toBeVisible();
  expectSame(await heldBy(page, round), before, 'the button');
});

const opensAroundItsFile =
  (size: typeof WIDE) =>
  async ({ page }: { page: Page }): Promise<void> => {
    test.slow();
    await page.setViewportSize(size);
    await showBoxes(page, mapByFolderReview());

    const ids = await page.locator(file).evaluateAll((files) => files.map(({ id }) => id));
    let tried = 0;

    expect(ids.length).toBeGreaterThan(30);

    for (const id of ids) {
      const target = page.locator(`[id="${id}"]`);

      await button(page, 'Whole map').click();
      await target.focus();
      await page.keyboard.press('Enter');
      await panelOf(page).getByRole('button', { name: 'Close', exact: true }).press('Enter');
      await expect(target).toBeFocused();

      const before = await heldBy(page, target);

      if (!(await isWholeInMap(page, target))) {
        continue;
      }

      tried += 1;
      await page.keyboard.press('Enter');

      const opened = page.locator(`${openedFile}:has([id="${id}"])`);

      await expect(opened).toBeVisible();
      expectSame(await heldBy(page, opened), before, `file ${id}`);
      await expect(target).toBeFocused();
      await page.locator(`${group}:has([id="${id}"]) ${roundButton}`).press('Enter');
      await expect(opened).toBeHidden();
      await page.keyboard.press('Escape');
    }

    expect(tried).toBeGreaterThan(30);
  };

test(
  'the box of a picked file opens around it by Enter, and the file stays in its place, at 1440',
  opensAroundItsFile(WIDE),
);
test(
  'the box of a picked file opens around it by Enter, and the file stays in its place, at 1000',
  opensAroundItsFile(NORMAL),
);

test('a picked file opens with its box by Enter, and the page doesn’t scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1320, height: 400 });
  await showBoxes(page, mapByFolderReview());

  expect(
    await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight),
  ).toBe(true);

  const closed = inFolder(page, file).last();
  const name = await closed.getAttribute('aria-label');
  const path = name?.split(',')[0] ?? '';

  await closed.focus();
  await page.keyboard.press('Enter');
  await panelOf(page).getByRole('button', { name: 'Close', exact: true }).press('Enter');
  await expect(closed).toBeFocused();
  await nextFrames(page);

  const { zoom } = await moveOf(page);
  const scrolled = await page.evaluate(() => window.scrollY);

  await page.keyboard.press('Enter');

  const title = inFolder(page, `${fileTitle}[aria-label^="${path}"]`);

  await expect(title).toBeFocused();
  await nextFrames(page);
  expect(await isWholeInMap(page, title)).toBe(true);
  expect((await moveOf(page)).zoom).toBe(zoom);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
});

test('Tab brings each part of an opened box into sight, and scrolls no page', async ({ page }) => {
  test.slow();
  await page.setViewportSize(WIDE);
  await showBoxes(page, mapByFolderReview());
  await openFolder(page);

  const box = inFolder(page);
  const isInBox = (): Promise<boolean> =>
    box.evaluate((shown) => shown.contains(document.activeElement));
  let stops = 0;

  await page.keyboard.press('Tab');

  while (await isInBox()) {
    await nextFrames(page);
    expect(await isFocusInSight(page), `stop ${String(stops)}`).toBe(true);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    stops += 1;
    await page.keyboard.press('Tab');
  }

  const checkBoxes = await box.locator(SHARED_PARTS.checkBox).count();

  expect(checkBoxes).toBeGreaterThan(5);
  expect(stops).toBeGreaterThan(5 + 68 + checkBoxes);
  expect(stops).toBeLessThanOrEqual(5 + 68 + checkBoxes + 6);
});

test('an opened box shows its files, their cards and the lines between them, which the mouse opens', async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await showBoxes(page, mapByFolderReview());
  await openFolder(page);

  await expect(inFolder(page, fileTitle)).toHaveCount(5);
  await expect(inFolder(page, cardInFile)).toHaveCount(68);
  await expect(inFolder(page, lineOfBoxes)).toHaveCount(8);
  await expect(mapOf(page).locator(lineOfBoxes)).toHaveCount(8 + LINES_BETWEEN_BOXES);

  await button(page, 'Whole map').click();
  await inFolder(page, cardInFile).nth(3).click();
  await expect(panelOf(page)).toBeVisible();
  await panelOf(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(panelOf(page)).toHaveCount(0);
  await inFolder(page, fileTitle).nth(1).click();
  await expect(panelOf(page)).toBeVisible();
});

test('a drag from a card, a title or the round button moves the map, and opens nothing', async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await showBoxes(page, mapByFolderReview());
  await openFolder(page);

  for (const from of [
    inFolder(page, cardInFile).nth(3),
    inFolder(page, fileTitle).nth(1),
    inFolder(page, roundButton),
  ]) {
    await button(page, 'Whole map').click();
    await nextFrames(page);

    const [before, place] = [await moveOf(page), await placeOf(from)];
    const start = { x: place.x + place.width / 2, y: place.y + place.height / 2 };

    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 30, start.y + 20, { steps: 4 });
    await page.mouse.move(start.x + 60, start.y + 40, { steps: 4 });
    await page.mouse.up();
    await nextFrames(page);

    const after = await moveOf(page);

    expect(after.x).not.toBe(before.x);
    expect(after.y).not.toBe(before.y);
    expect(after.zoom).toBe(before.zoom);
    await expect(panelOf(page)).toHaveCount(0);
    await expect(inFolder(page, openedFile)).toHaveCount(5);
  }

  await button(page, 'Whole map').click();
  await nextFrames(page);

  const whole = await moveOf(page);

  await inFolder(page, cardInFile).first().hover();
  await page.mouse.wheel(0, -200);
  await nextFrames(page);
  expect(await moveOf(page)).not.toEqual(whole);

  await button(page, 'Whole map').click();
  await nextFrames(page);
  expect(await moveOf(page)).toEqual(whole);

  for (const shown of await page.locator(group).all()) {
    expect(await isWholeInMap(page, shown)).toBe(true);
  }
});

/** The words of a card or a title that end before they are whole, and have no tooltip that says them. */
function cutWords(page: Page): Promise<string[]> {
  return page.locator(viewport).evaluate(
    (map, parts) =>
      Array.from(map.querySelectorAll<HTMLElement>(parts))
        .flatMap((part) => [part, ...Array.from(part.querySelectorAll<HTMLElement>('*'))])
        .filter(
          (shown) =>
            shown.clientWidth > 0 &&
            shown.scrollWidth > shown.clientWidth + 1 &&
            getComputedStyle(shown).overflowX !== 'visible' &&
            shown.closest('[title]') === null,
        )
        .map(({ textContent }) => textContent),
    `${cardInFile}, ${fileTitle}`,
  );
}

test('an opened box is accessible, with whole words, in light, dark and high contrast', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize(WIDE);

  for (const media of [
    { colorScheme: 'light' },
    { colorScheme: 'dark' },
    { forcedColors: 'active' },
  ] as const) {
    await page.emulateMedia({ colorScheme: 'light', forcedColors: 'none', ...media });
    await showBoxes(page, mapByFolderReview());
    await openFolder(page);

    for (const press of ['Detailed', 'Compact']) {
      await pressTool(page, press);
      await nextFrames(page);
      expect(await cutWords(page)).toEqual([]);

      const { violations } = await new AxeBuilder({ page }).analyze();

      expect({
        media,
        press,
        violations: violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
      }).toEqual({ media, press, violations: [] });
    }
  }
});

test('the round button keeps its color in a dimmed box, in high contrast colors', async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await page.emulateMedia({ forcedColors: 'active' });
  await showBoxes(page, mapByFolderReview());
  await openFolder(page);

  const colors = (): Promise<string[]> =>
    page
      .locator(`${roundButton} svg`)
      .evaluateAll((signs) => signs.map((sign) => getComputedStyle(sign).stroke));
  const before = await colors();

  await button(page, 'Whole map').click();
  await inFolder(page, cardInFile).last().click();
  await expect(page.locator(`${group}[data-is-dimmed="true"]`).first()).toBeVisible();
  expect(new Set(before).size).toBe(1);
  expect(await colors()).toEqual(before);
});

for (const width of [WIDE.width, 860, 480, 360]) {
  test(`the button for lines behind boxes comes and goes with a box, and moves nothing, at ${String(width)}`, async ({
    page,
  }) => {
    const users = Array.from({ length: 30 }, (_, index) => `user${String(index + 1)}`);
    const [first = '', ...rest] = ['core', ...users].map((name) => `${name}/${name}`);

    const codeOf = (name: string): ReturnType<typeof modified> => {
      const [path = '', symbol = ''] = name.split('/');

      return modified(symbolAt(`src/${path}.ts`, symbol));
    };

    await page.setViewportSize({ ...WIDE, width });
    await showBoxes(
      page,
      packageOf({
        stories: [story(codeOf(first), ...rest.map((name) => fullStep(codeOf(name), 1)))],
        edgeUses: linked(...rest.map((name) => `${name} > ${first}`)),
      }),
    );

    await closeBoxes(page);

    const round = page.locator(roundButton);

    await expect(round).toHaveCount(1);
    await expect(page.locator(lineOfBoxes)).toHaveCount(0);
    await expect(button(page, LIST_BUTTON)).toHaveCount(0);

    const box = page.locator(group);
    const before = await heldBy(page, box);

    await round.click();
    await expect(button(page, LIST_BUTTON)).toBeVisible();
    expectSame(await heldBy(page, box), before, 'open');

    await round.press('Enter');
    await expect(button(page, LIST_BUTTON)).toHaveCount(0);
    expectSame(await heldBy(page, box), before, 'closed');
  });
}

test('a small change starts with every card in sight', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await showBoxes(page, smallChange());

  await expect(page.locator(file)).toHaveCount(0);

  const cards = await page.locator(cardInFile).all();

  expect(cards.length).toBeGreaterThan(3);

  for (const card of cards) {
    expect(await isWholeInMap(page, card)).toBe(true);
  }

  expect(await cutWords(page)).toEqual([]);
  expect(await cutOrCovered(page)).toEqual([]);

  const { violations } = await new AxeBuilder({ page }).analyze();

  expect(violations).toEqual([]);
});

/** The opened boxes of the small change can be read in a map that is 495 wide and 336 high, frame not counted. */
for (const { width, isOpen, withCode } of [
  { width: 1440, isOpen: true, withCode: false },
  { width: 880, isOpen: true, withCode: true },
  { width: 480, isOpen: false, withCode: false },
  { width: 480, isOpen: false, withCode: true },
]) {
  const beside = withCode ? 'with code open' : 'without code';

  test(`the boxes start ${isOpen ? 'open' : 'closed'} in a window ${String(width)} pixels wide, ${beside}, and stay so in another`, async ({
    page,
  }) => {
    const closedNow = page.getByRole('button', { name: /^Open / }).and(page.locator(roundButton));
    const openNow = page.getByRole('button', { name: /^Close / }).and(page.locator(roundButton));

    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await answerWith(page, smallChange());

    if (withCode) {
      await page.goto(served.address);
      await page.getByRole('link', { name: /^Story 1 / }).click();
      await page.locator(SHARED_PARTS.card).first().press('Enter');
      await expect(panelOf(page)).toBeVisible();
      await button(page, 'Back to Files').press('Enter');
    } else {
      await showMap(page, served);
    }

    await expect(isOpen ? openNow : closedNow).toHaveCount(2);
    await nextFrames(page);

    if (withCode) {
      await expect(panelOf(page)).toBeVisible();
      expect((await placeOf(mapOf(page))).width).toBeLessThan(width === 880 ? 495 : width);
    } else {
      expect(await isWholeInMap(page, page.locator(group).first())).toBe(true);
      expect(await isWholeInMap(page, page.locator(group).last())).toBe(true);
    }

    const [shown, inIt] = await page
      .getByRole('region', { name: 'What the marks mean' })
      .evaluate((legend) => {
        const { height } = legend.getBoundingClientRect();

        legend.style.minHeight = '0';

        return [height, legend.getBoundingClientRect().height];
      });

    expect(shown, 'as high as what is in it').toBe(inIt);

    await page.setViewportSize({ width: isOpen ? 480 : 1440, height: 900 });
    await nextFrames(page);
    await expect(isOpen ? openNow : closedNow).toHaveCount(2);

    for (const map of ['Folders', 'Stories']) {
      await pressTool(page, map);
      await expect(page.locator(group)).toHaveCount(0);
      await pressTool(page, 'Files');
      await expect(isOpen ? openNow : closedNow).toHaveCount(2);
    }
  });
}

/** A little more than the room beside the name of a file, which comes into sight with it. */
const BESIDE_NAME = 12;

test('a press on a line between two files lists its links, and keeps both files in sight', async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await showBoxes(page, mapByFolderReview());
  await openFolder(page);
  await button(page, 'Whole map').click();
  await nextFrames(page);

  const lines = inFolder(page, '.pressable-line');
  const status = page.getByRole('main').getByRole('status');
  let listed = 0;
  let pressed = 0;
  /** How often the file further right wasn’t under the panel, so that the map stayed. */
  let still = 0;

  await expect(lines).toHaveCount(8);

  for (let index = 0; index < 8; index += 1) {
    const { x, y } = await middleOfLine(lines.nth(index));
    const isOnLine = await lines
      .nth(index)
      .evaluate((line, at) => document.elementFromPoint(at.x, at.y) === line, { x, y });

    if (!isOnLine) {
      continue;
    }

    const before = await moveOf(page);

    await page.mouse.click(x, y);
    await expect(panelOf(page)).toBeVisible();
    await nextFrames(page);
    pressed += 1;
    expect((await moveOf(page)).zoom).toBe(before.zoom);

    if ((await status.innerText()).endsWith(' links')) {
      listed += 1;
      expect(await panelOf(page).getByRole('listitem').count()).toBeGreaterThan(1);

      const names = page.locator(`${openedFile}[data-is-end="true"] ${fileTitle}`);

      await expect(names).toHaveCount(2);

      const [map, now] = [await placeOf(mapOf(page)), await moveOf(page)];
      const words = await Promise.all((await names.all()).map(placeOfWords));
      const farthest = Math.max(...words.map(({ x, width }) => x + width));

      const slid = before.x - now.x;

      expect(farthest).toBeLessThanOrEqual(map.x + map.width);
      expect(Math.min(...words.map(({ x }) => x))).toBeGreaterThan(map.x);
      expect(now.y).toBe(before.y);

      if (farthest + BESIDE_NAME + slid <= map.x + map.width) {
        expect(slid).toBe(0);
        still += 1;
      }
    }

    await panelOf(page).getByRole('button', { name: 'Close', exact: true }).click();
    await button(page, 'Clear').click();
    await button(page, 'Whole map').click();
    await nextFrames(page);
  }

  expect(pressed).toBe(8);
  expect(still).toBeGreaterThan(1);
  expect(listed - still).toBeGreaterThan(1);

  const { violations } = await new AxeBuilder({ page }).analyze();

  expect(violations).toEqual([]);
});
