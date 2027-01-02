/// <reference lib="dom" />
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ReviewPackage } from '@diffthread/core/types';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { FileState, OpenAnswer } from '../../../web/src/host/review-host.js';
import { aroundAPick } from '../../../web/test/helpers/around-a-pick.js';
import { bigChange } from '../../../web/test/helpers/big-change.js';
import { laidOver, ratioOf, type Rgb } from '../../../web/test/helpers/contrast.js';
import { everyKind } from '../../../web/test/helpers/every-kind.js';
import { mapByFolderReview } from '../../../web/test/helpers/map-by-folder-change.js';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import { smallChange } from '../../../web/test/helpers/small-change.js';
import { standInEditor, type StandIn } from '../helpers/stand-in-editor.js';
import {
  boxOf,
  button,
  closeChanges,
  goToMap,
  HIGH,
  mapOf,
  mapRowOf,
  nextFrames,
  nextInPanel,
  openChange,
  openView,
  panelOf,
  pressTool,
  showMapOf,
  showStories,
  showStoriesOf,
  viewButton,
  type Box,
  type OpenChange,
} from './helpers/open-change.js';
import { closeBoxes } from './helpers/close-boxes.js';
import { logOf, refuseOthers } from './helpers/page-log.js';
import { tabTo } from './helpers/tab-to.js';
import { pixelsOf } from './helpers/picture.js';
import { textsTooLarge } from './helpers/texts-too-large.js';

const PRICE = 'src/price.ts';

let folder: string;
let editor: StandIn;
let signatureChange: OpenChange;

test.beforeAll(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), 'diffthread-marks-'));
  editor = await standInEditor(folder);
  signatureChange = await openChange('signature-change', {
    env: { LAUNCH_EDITOR: editor.command },
  });
});

test.afterAll(async () => {
  await closeChanges();
  await rm(folder, { recursive: true, force: true });
});

function markButton(page: Page): Locator {
  return panelOf(page).getByRole('button', { name: 'Reviewed', exact: true });
}

function editorButton(page: Page): Locator {
  return panelOf(page).getByRole('button', { name: /^Open in editor/ });
}

function signs(page: Page): Locator {
  return page.locator(SHARED_PARTS.tick);
}

async function openCard(page: Page, name: RegExp): Promise<void> {
  await button(page, name).first().click();
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toHaveText(name);
}

async function markFirstCard(page: Page): Promise<void> {
  await page.locator(SHARED_PARTS.card).first().press('Enter');
  await markButton(page).click();
  await expect(signs(page).first()).toBeVisible();
}

test('the editor opens the file at the line that the panel shows, also when the file changed', async ({
  page,
}) => {
  const change = await openChange('signature-change', { env: { LAUNCH_EDITOR: editor.command } });
  const { requests } = logOf(page);

  await showStories(page, change);

  const file = await realpath(path.join(change.repoRoot, PRICE));

  await openCard(page, /^Money/);
  await expect(panelOf(page)).toContainText(`${PRICE}:3`);
  await editorButton(page).click();
  await expect.poll(editor.given).toEqual([file, '3', '1']);

  await openCard(page, /^price/);
  await expect(panelOf(page)).toContainText(`${PRICE}:5`);
  await editorButton(page).click();
  await expect.poll(editor.given).toEqual([file, '5', '1']);
  await expect(panelOf(page)).toContainText(`Your editor was asked to open ${PRICE} at line 5.`);
  await expect(panelOf(page)).not.toContainText('may be off');

  await writeFile(file, 'export const other = 1;\n');
  await editorButton(page).click();
  await expect.poll(editor.given).toEqual([file, '5', '1']);
  await expect(panelOf(page)).toContainText('so the line may be off');

  await rm(file);
  await editorButton(page).click();
  await expect(panelOf(page)).toContainText('This file is not in your copy of the repository');
  await expect(editorButton(page)).toBeDisabled();

  await page.reload();
  await goToMap(page, 'Stories');
  await openCard(page, /^Money/);
  await expect(editorButton(page)).toBeDisabled();

  const before = requests.length;

  await editorButton(page).press('Enter');
  await nextFrames(page);
  expect(requests.slice(before)).toEqual([]);
  expect(await editor.given()).toBeUndefined();
});

test('no answer to the page names the folder of the repository', async ({ page }) => {
  const answers: Promise<string>[] = [];

  page.on('response', (response) => answers.push(response.text()));
  await showStories(page, signatureChange);
  await openCard(page, /^Money/);
  await editorButton(page).click();
  await expect(page.locator('.editor-words')).toContainText('Your editor was asked to open');

  const texts = await Promise.all(answers);
  const { repoRoot } = signatureChange;

  expect(texts.length).toBeGreaterThan(4);
  expect(texts.some((text) => text.includes(PRICE))).toBe(true);

  for (const folderName of [repoRoot, await realpath(repoRoot)]) {
    expect(texts.filter((text) => text.includes(folderName))).toHaveLength(0);
  }
});

test('the focus is seen on the code when the reviewer comes back to a full screen', async ({
  page,
}) => {
  await showStoriesOf(page, signatureChange, smallChange());
  await page.locator(SHARED_PARTS.card).first().click();
  await button(page, 'Full screen').click();
  await page.getByRole('link', { name: /^Gaps/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/couldn’t work out/);

  const mapLink = page.getByRole('link', { name: 'Map', exact: true });

  await tabTo(page, mapLink, 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(panelOf(page)).toHaveCSS('outline-style', 'solid');
});

test('a mark moves neither the map nor the code', async ({ page }) => {
  await showStoriesOf(page, signatureChange, smallChange());

  for (const width of [1320, 1000, 560]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator(SHARED_PARTS.card).first().click();
    await expect(markButton(page)).toHaveAttribute('aria-pressed', 'false');

    const places = async (): Promise<Box[]> => {
      await nextFrames(page);

      return Promise.all(
        [
          mapOf(page),
          page.locator(SHARED_PARTS.card).first(),
          page.locator('.code-table').first(),
        ].map(boxOf),
      );
    };

    const before = await places();

    await markButton(page).click();
    await expect(page.getByText('1 of 5 pieces of code reviewed')).toBeVisible();
    expect({ width, places: await places() }).toEqual({ width, places: before });

    await markButton(page).click();
    await expect(page.getByText('pieces of code reviewed')).toHaveCount(0);
    expect({ width, places: await places() }).toEqual({ width, places: before });
  }
});

test('code is marked and unmarked with the keyboard alone', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showStoriesOf(page, signatureChange, smallChange());
  await mapOf(page).focus();

  await tabTo(page, button(page, /^log(,|$)/));
  await page.keyboard.press('Enter');
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toBeFocused();

  await tabTo(page, markButton(page));
  await page.keyboard.press('Enter');
  await expect(markButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(markButton(page)).toBeFocused();
  await expect(button(page, /^log, reviewed/).first()).toBeVisible();

  await page.keyboard.press('Space');
  await expect(markButton(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(signs(page)).toHaveCount(0);

  await tabTo(page, editorButton(page));
});

test('marks stay when the reviewer goes to another section, and are gone after a reload', async ({
  page,
}) => {
  await showStoriesOf(page, signatureChange, smallChange());
  await markFirstCard(page);

  await page.getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByText('1 of 5 pieces of code reviewed')).toBeVisible();
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(signs(page).first()).toBeVisible();

  await page.reload();
  await goToMap(page, 'Stories');
  await expect(page.locator(SHARED_PARTS.card).first()).toBeVisible();
  await expect(signs(page)).toHaveCount(0);
  await expect(page.getByText('pieces of code reviewed')).toHaveCount(0);
});

async function violationsIn(page: Page, state: string): Promise<unknown[]> {
  const found: unknown[] = [];

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });

    const { violations } = await new AxeBuilder({ page }).analyze();

    found.push(
      ...violations.map(({ id, nodes }) => [state, colorScheme, id, nodes.map(({ html }) => html)]),
    );
  }

  return found;
}

test('marks are accessible on the map and in the overview, in light and dark', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await refuseOthers(page, signatureChange.address);
  await showStoriesOf(page, signatureChange, smallChange());
  await markFirstCard(page);
  expect(await violationsIn(page, 'compact')).toEqual([]);

  await pressTool(page, 'Detailed');
  await button(page, 'Path of story 2').click();
  expect(await violationsIn(page, 'detailed, off the path')).toEqual([]);

  await panelOf(page).getByRole('button', { name: 'Reading order' }).click();
  expect(await violationsIn(page, 'reading order')).toEqual([]);

  await page.getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByText('1 of 5 pieces of code reviewed')).toBeVisible();
  expect(await violationsIn(page, 'overview')).toEqual([]);
});

const NO_ANSWER = 'none';

const ANSWERS = [
  { answer: OpenAnswer.opened, says: /^Your editor was asked to open/ },
  { answer: OpenAnswer.openedOther, says: /so the line may be off\.$/ },
  { answer: OpenAnswer.openedWithoutLine, says: /doesn’t know how to give this editor a line/ },
  { answer: OpenAnswer.noEditor, says: /^No editor was found\. To choose one, stop/ },
  { answer: OpenAnswer.inTerminal, says: /^The editor that was found runs in a terminal/ },
  { answer: OpenAnswer.failed, says: /^The editor didn’t start\./ },
  { answer: OpenAnswer.busy, says: /^DiffThread is still starting your editor\./ },
  { answer: NO_ANSWER, says: /^DiffThread doesn’t answer\./ },
  { answer: FileState.outside, says: /^This file is a link that leads out of the repository/ },
] as const;

test('every line about the editor is accessible and fits a narrow page, in light and dark', async ({
  page,
}) => {
  let next: string = NO_ANSWER;

  await page.setViewportSize({ width: 480, height: 900 });
  await showStoriesOf(page, signatureChange, smallChange());
  await page.route('**/editor/*/*', async (route) =>
    next === NO_ANSWER ? route.abort() : route.fulfill({ json: next }),
  );
  await page.locator(SHARED_PARTS.card).first().click();

  for (const { answer, says } of ANSWERS) {
    next = answer;
    await editorButton(page).click();
    await expect(page.locator('.editor-words')).toHaveText(says);
    expect(await violationsIn(page, answer)).toEqual([]);
    expect(
      await panelOf(page).evaluate(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth),
    ).toBeLessThanOrEqual(0);
  }
});

test('forced colors show the sign, and which button is on or off', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize(HIGH);
  await showStoriesOf(page, signatureChange, smallChange());
  await page.route('**/editor/*/*', async (route) => route.fulfill({ json: FileState.outside }));

  const colorOf = (element: Locator, name: string): Promise<string> =>
    element.evaluate((found, key) => getComputedStyle(found).getPropertyValue(key), name);

  await page.locator(SHARED_PARTS.card).first().click();

  const square = markButton(page).locator('[data-checked]');
  const off = await colorOf(square, 'background-color');

  await markButton(page).click();
  await expect(signs(page).first()).toHaveCSS('outline-style', 'solid');
  expect(await colorOf(square, 'background-color')).not.toBe(off);

  await editorButton(page).click();
  await expect(editorButton(page)).toBeDisabled();
  await expect
    .poll(async () => colorOf(editorButton(page), 'color'))
    .not.toBe(await colorOf(button(page, 'Full screen'), 'color'));
});

/** The stories whose count covers their title or their button, or leaves their box. */
function badCounts(page: Page): Promise<(string | null)[]> {
  const { reviewedCount, pathButton } = SHARED_PARTS;

  return page.locator(SHARED_PARTS.box).evaluateAll(
    (boxes, { reviewedCount, below }) =>
      boxes
        .filter((box) => {
          const count = box.querySelector(reviewedCount)?.getBoundingClientRect();
          const others = Array.from(box.querySelectorAll(below), (other) =>
            other.getBoundingClientRect(),
          );

          return (
            count === undefined ||
            others.length < 2 ||
            count.right > box.getBoundingClientRect().right ||
            others.some(({ top, left, right }) => {
              const isBeside = count.right <= left || right <= count.left;

              return !isBeside && count.bottom > top;
            })
          );
        })
        .map(({ textContent }) => textContent),
    { reviewedCount, below: `h2 .name-line, ${pathButton}` },
  );
}

test('every text on the map fits its place with marks, and the count covers nothing', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);

  for (const reviewPackage of [everyKind(), bigChange()]) {
    await page.goto('about:blank');
    await showStoriesOf(page, signatureChange, reviewPackage);
    await button(page, 'Open all').click();
    await markFirstCard(page);

    for (const press of ['Detailed', 'Compact', 'Close all']) {
      await pressTool(page, press);
      expect({ press, tooLarge: await textsTooLarge(page) }).toEqual({ press, tooLarge: [] });
      expect({ press, bad: await badCounts(page) }).toEqual({ press, bad: [] });
    }

    await page.unrouteAll();
  }
});

async function showBoxes(page: Page, reviewPackage: ReviewPackage): Promise<void> {
  await showMapOf(page, signatureChange, reviewPackage);
  await expect(page.locator(SHARED_PARTS.group).first()).toBeVisible();
}

/** Of the map with boxes of files, of all on it, and of the buttons above it. */
async function placesWithBoxes(page: Page): Promise<string[]> {
  await nextFrames(page);

  const { mapRow, viewport, group, file, openedFile, card, square, checkBox } = SHARED_PARTS;
  const parts = [viewport, group, file, openedFile, card, square, checkBox, '[role="application"]'];

  return page.locator([...parts, `${mapRow} button`].join(', ')).evaluateAll((all) =>
    all.map((each) => {
      const { x, y, width, height } = each.getBoundingClientRect();

      return [x, y + scrollY, width, height].map((at) => at.toFixed(2)).join(' ');
    }),
  );
}

interface MapToMarkOn {
  boxes: 'open' | 'closed';
  cards: 'Compact' | 'Detailed';
}

async function expectMarksMoveNothing(page: Page, { boxes, cards }: MapToMarkOn): Promise<void> {
  await page.setViewportSize(HIGH);
  await showBoxes(page, smallChange());

  if (boxes === 'closed') {
    await closeBoxes(page);
  }

  await pressTool(page, cards);
  await page.locator(`${SHARED_PARTS.file}, ${SHARED_PARTS.cardInFile}`).first().press('Enter');
  await expect(markButton(page)).toBeVisible();

  const before = await placesWithBoxes(page);

  expect(before.length).toBeGreaterThan(10);

  for (const isMarked of ['true', 'false']) {
    await markButton(page).press('Enter');
    await expect(markButton(page)).toHaveAttribute('aria-pressed', isMarked);
    expect(await placesWithBoxes(page), isMarked).toEqual(before);
  }

  if (boxes === 'open') {
    for (const checkBox of await page.locator(SHARED_PARTS.checkBox).all()) {
      await checkBox.dispatchEvent('click');
    }

    expect(await placesWithBoxes(page), 'all').toEqual(before);
  }
}

test('a mark moves nothing on the map with open boxes of files, Compact', async ({ page }) => {
  await expectMarksMoveNothing(page, { boxes: 'open', cards: 'Compact' });
});

test('a mark moves nothing on the map with open boxes of files, Detailed', async ({ page }) => {
  await expectMarksMoveNothing(page, { boxes: 'open', cards: 'Detailed' });
});

test('a mark moves nothing on the map with closed boxes of files, Compact', async ({ page }) => {
  await expectMarksMoveNothing(page, { boxes: 'closed', cards: 'Compact' });
});

test('a mark moves nothing on the map with closed boxes of files, Detailed', async ({ page }) => {
  await expectMarksMoveNothing(page, { boxes: 'closed', cards: 'Detailed' });
});

test('no square is cut off, lies on another one or covers words, compact and detailed', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);

  for (const reviewPackage of [aroundAPick(), mapByFolderReview()]) {
    await page.goto('about:blank');
    await page.unrouteAll();
    await showBoxes(page, reviewPackage);
    await closeBoxes(page);

    for (const cards of ['Compact', 'Detailed']) {
      await pressTool(page, cards);
      await nextFrames(page);

      const { seen, wrong } = await page.locator(SHARED_PARTS.file).evaluateAll((files, square) => {
        const wrong: string[] = [];
        let seen = 0;

        const isOnEachOther = (one: DOMRect, other: DOMRect): boolean =>
          Math.min(one.right, other.right) - Math.max(one.left, other.left) > 0.1 &&
          Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > 0.1;

        for (const file of files) {
          const around = file.getBoundingClientRect();
          const squares = Array.from(file.querySelectorAll(square), (each) =>
            each.getBoundingClientRect(),
          );
          const texts = document.createTreeWalker(file, NodeFilter.SHOW_TEXT);
          const words: DOMRect[] = [];

          while (texts.nextNode() !== null) {
            const range = document.createRange();

            range.selectNodeContents(texts.currentNode);
            words.push(...Array.from(range.getClientRects()));
          }

          seen += squares.length;
          squares.forEach((each, index) => {
            const isInside =
              each.left > around.left &&
              each.right < around.right &&
              each.top > around.top &&
              each.bottom < around.bottom;

            if (
              !isInside ||
              [...squares.slice(index + 1), ...words].some((other) => isOnEachOther(each, other))
            ) {
              wrong.push(`${file.ariaLabel ?? ''}: square ${String(index + 1)}`);
            }
          });
        }

        return { seen, wrong };
      }, SHARED_PARTS.square);

      expect(seen, cards).toBeGreaterThan(20);
      expect(wrong, cards).toEqual([]);
    }
  }
});

test('“✓ Next” ten times keeps the focus and the page, and neither opens nor closes a box', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1320, height: 700 });
  await showBoxes(page, mapByFolderReview());

  const openOnes = (): Promise<(string | null)[]> =>
    page
      .locator(SHARED_PARTS.roundButton)
      .evaluateAll((all) => all.map(({ ariaLabel }) => ariaLabel));
  const before = await openOnes();

  for (const where of ['above the map', 'in the panel']) {
    const next =
      where === 'above the map'
        ? mapRowOf(page).getByRole('button', { name: /^(Start|Next, and mark as reviewed)$/ })
        : nextInPanel(page);

    if (where === 'above the map') {
      await next.press('Enter');
    }

    const scrolled = await page.evaluate(() => scrollY);

    await next.focus();

    for (let press = 1; press <= 10; press += 1) {
      await page.keyboard.press('Enter');
      await expect(next, `${where}, ${String(press)}`).toBeFocused();
      await nextFrames(page);
      expect(await page.evaluate(() => scrollY), `${where}, ${String(press)}`).toBe(scrolled);
    }

    expect(await openOnes(), where).toEqual(before);
    await expect(mapRowOf(page).getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      where === 'above the map' ? '10' : '20',
    );
  }
});

test('marks on boxes, “View” and a tooltip are accessible, also in high contrast', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await refuseOthers(page, signatureChange.address);
  await showBoxes(page, aroundAPick());
  await closeBoxes(page);

  const next = mapRowOf(page).getByRole('button', { name: /^(Start|Next, and mark as reviewed)$/ });

  await next.press('Enter');
  await next.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');

  const expectAccessible = async (state: string): Promise<void> => {
    for (const forcedColors of ['none', 'active'] as const) {
      await page.emulateMedia({ forcedColors });
      expect(await violationsIn(page, `${state}, ${forcedColors}`)).toEqual([]);
    }

    await page.emulateMedia({ forcedColors: 'none' });
  };

  await expect(page.locator(SHARED_PARTS.tooltip)).toBeVisible();
  await expectAccessible('closed boxes with a tooltip');

  await openView(page);
  await expectAccessible('View');
  await page.keyboard.press('Escape');

  await page.locator(SHARED_PARTS.roundButton).last().press('Enter');
  await page.locator(SHARED_PARTS.checkBox).first().press('Enter');
  await expectAccessible('an open box');
});

/** As seen through what dims it: the colors of a square or a check box, its frame and the sign on it. */
interface Look {
  ground: Rgb;
  edge: Rgb;
  sign?: Rgb;
}

const SCHEMES = [
  { colorScheme: 'light', forcedColors: 'none' },
  { colorScheme: 'dark', forcedColors: 'none' },
  { colorScheme: 'light', forcedColors: 'active' },
] as const;

async function lookOn(square: Locator): Promise<Look> {
  const { strength, behind, colors } = await square.evaluate((element) => {
    const around = element.closest('[data-kind]') ?? element;
    let strength = 1;

    for (let each: Element | null = element; each !== null; each = each.parentElement) {
      strength *= Number(getComputedStyle(each).opacity);
    }

    return {
      strength,
      behind: getComputedStyle(around).backgroundColor,
      colors: [
        getComputedStyle(element).backgroundColor,
        getComputedStyle(element).borderTopColor,
        ...Array.from(element.children, (child) => getComputedStyle(child).color),
      ],
    };
  });
  const numbersIn = (color: string): Rgb => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  const [ground = [], edge = [], sign] = colors.map((color) =>
    laidOver(numbersIn(color), numbersIn(behind), strength),
  );

  return { ground, edge, ...(sign === undefined ? {} : { sign }) };
}

test('the picked square can be told from the others in high contrast', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await page.emulateMedia({ forcedColors: 'active' });
  await showBoxes(page, aroundAPick());
  await closeBoxes(page);
  await mapRowOf(page).getByRole('button', { name: 'Start' }).press('Enter');

  const lookOf = (square: Locator): Promise<string[]> =>
    square.evaluate((element) => {
      const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(element);

      return [outlineStyle, outlineWidth, outlineColor];
    });
  const picked = page.locator(SHARED_PARTS.pickedSquare);

  await expect(picked).toHaveCount(1);

  const [style, width] = await lookOf(picked);

  expect(style).toBe('solid');
  expect(parseFloat(width ?? '')).toBeGreaterThanOrEqual(2);
  expect(
    await lookOf(page.locator(`${SHARED_PARTS.square}:not([data-is-picked="true"])`).first()),
  ).not.toEqual(await lookOf(picked));
});

/** How far the middle of the sign on a square is drawn from that of the square, in pixels of the map. */
async function signOffMiddle(
  reader: Page,
  square: Locator,
  scale: number,
): Promise<{ x: number; y: number }> {
  const { ground, sign = ground } = await lookOn(square);
  const { x, y, width } = await boxOf(square);
  const drawn = await pixelsOf(reader, await square.page().screenshot());

  return drawn.evaluate(
    (picture, { colors, middle, side }) => {
      const farFrom = (at: number, color: readonly number[]): number =>
        color.reduce(
          (sum, part, index) => sum + Math.abs(part - (picture.data[at + index] ?? NaN)),
          0,
        );
      const inside = Math.ceil(side * 0.33);
      const ofSign = Array.from({ length: (2 * inside) ** 2 }, (_, index) => ({
        x: Math.round(middle.x) - inside + (index % (2 * inside)),
        y: Math.round(middle.y) - inside + Math.floor(index / (2 * inside)),
      })).map((place) => {
        const at = 4 * (place.y * picture.width + place.x);
        const [toSign, toGround] = [farFrom(at, colors.sign), farFrom(at, colors.ground)];

        return { ...place, share: toGround / (toSign + toGround) };
      });
      const all = ofSign.reduce((sum, { share }) => sum + share, 0);
      const offAlong = (along: 'x' | 'y'): number =>
        ofSign.reduce((sum, pixel) => sum + (pixel[along] + 0.5) * pixel.share, 0) / all -
        middle[along];

      return { x: (9 * offAlong('x')) / side, y: (9 * offAlong('y')) / side };
    },
    {
      colors: { ground, sign },
      middle: { x: (x + width / 2) * scale, y: (y + width / 2) * scale },
      side: width * scale,
    },
  );
}

test('the dot of a warning is drawn in the middle of its square', async ({ browser }) => {
  const scale = 4;
  const context = await browser.newContext({ viewport: HIGH, deviceScaleFactor: scale });
  const [page, reader] = [await context.newPage(), await context.newPage()];

  await showBoxes(page, bigChange());

  const warned = page.locator(`${SHARED_PARTS.square}[data-has-warning="true"]`);

  for (const square of [warned.first(), warned.nth(5), warned.nth(9)]) {
    const { x, y } = await signOffMiddle(reader, square, scale);

    expect(Math.abs(x)).toBeLessThan(0.2);
    expect(Math.abs(y)).toBeLessThan(0.2);
  }

  await context.close();
});

test('a press outside “View” gives it the focus back, unless what is pressed takes the focus', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, aroundAPick());

  const view = await openView(page);
  const map = await boxOf(mapOf(page));
  const pressesOnNothing = [
    () => mapRowOf(page).getByText('Nothing selected').click(),
    () => page.mouse.click(map.x + 5, map.y + map.height - 5),
  ];

  for (const press of pressesOnNothing) {
    await openView(page);
    await press();
    await expect(view).toBeHidden();
    await expect(viewButton(page)).toBeFocused();
  }

  await openView(page);
  await button(page, 'Zoom in').click();
  await expect(view).toBeHidden();
  await expect(button(page, 'Zoom in')).toBeFocused();
});

test('Escape closes “View” after a press beside its buttons', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, aroundAPick());

  const view = await openView(page);

  await view.getByText('Cards', { exact: true }).click();
  await expect(view).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(view).toBeHidden();
  await expect(viewButton(page)).toBeFocused();
});

test('what is reviewed, what isn’t and a warning differ, in light, dark and high contrast, also when dimmed', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, bigChange());

  const row = mapRowOf(page);
  const next = row.getByRole('button', { name: /^(Start|Next, and mark as reviewed)$/ });

  for (let press = 1; press <= 4; press += 1) {
    await next.press('Enter');
  }

  let files: string = SHARED_PARTS.file;

  const lookOf = (isReviewed: boolean, hasWarning: boolean): Promise<Look> =>
    lookOn(
      page
        .locator(
          `${files} ${SHARED_PARTS.square}[data-is-reviewed="${String(isReviewed)}"][data-has-warning="${String(hasWarning)}"]`,
        )
        .first(),
    );

  const expectToDiffer = async (state: string): Promise<void> => {
    for (const media of SCHEMES) {
      const what = `${state}, ${JSON.stringify(media)}`;

      await page.emulateMedia(media);

      const [reviewed, left] = [await lookOf(true, false), await lookOf(false, false)];

      expect((await lookOf(true, true)).ground, what).toEqual(reviewed.ground);
      expect(ratioOf(reviewed.edge, left.ground), what).toBeGreaterThanOrEqual(3);
      expect(ratioOf(reviewed.ground, left.ground), what).toBeGreaterThan(
        state === 'dimmed' ? 1.6 : 1.9,
      );
      expect([reviewed.sign, left.sign], what).toEqual([undefined, undefined]);

      for (const isReviewed of [true, false]) {
        const { ground, sign = ground } = await lookOf(isReviewed, true);
        const isFainterOnPurpose = state === 'dimmed' && isReviewed && media === SCHEMES[0];

        expect(ratioOf(sign, ground), what).toBeGreaterThanOrEqual(isFainterOnPurpose ? 2.8 : 3);
      }
    }
  };

  await expectToDiffer('lit');
  await page.locator(SHARED_PARTS.file).last().press('Enter');
  files = `${SHARED_PARTS.file}[data-is-dimmed="true"]`;
  await expectToDiffer('dimmed');

  await page.locator(SHARED_PARTS.roundButton).first().press('Enter');
  await expect(page.locator('[data-is-below]')).toHaveCount(0);

  const some = page.locator(`[data-is-dimmed="true"] [data-checked="some"]`).first();

  for (const media of SCHEMES) {
    await page.emulateMedia(media);

    const { ground, sign = ground } = await lookOn(some);

    expect(ratioOf(sign, ground), JSON.stringify(media)).toBeGreaterThanOrEqual(3);
  }
});

test('the focus is seen above the map when the section with boxes opens by keyboard', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showBoxes(page, aroundAPick());
  await page.getByRole('link', { name: 'Overview' }).click();

  const mapLink = page.getByRole('link', { name: 'Map', exact: true });

  await tabTo(page, mapLink, 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(mapRowOf(page)).toHaveCSS('outline-style', 'solid');
});
