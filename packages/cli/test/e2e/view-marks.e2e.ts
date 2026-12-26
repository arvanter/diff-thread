/// <reference lib="dom" />
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { FileState, OpenAnswer } from '../../../web/src/host/review-host.js';
import { bigChange } from '../../../web/test/helpers/big-change.js';
import { everyKind } from '../../../web/test/helpers/every-kind.js';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import { smallChange } from '../../../web/test/helpers/small-change.js';
import { standInEditor, type StandIn } from '../helpers/stand-in-editor.js';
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
  return panelOf(page).getByRole('button', { name: 'Mark as reviewed' });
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

  await showMap(page, change);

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
  await showMap(page, signatureChange);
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
  await showMapOf(page, signatureChange, smallChange());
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
  await showMapOf(page, signatureChange, smallChange());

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
  await showMapOf(page, signatureChange, smallChange());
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
  await showMapOf(page, signatureChange, smallChange());
  await markFirstCard(page);

  await page.getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByText('1 of 5 pieces of code reviewed')).toBeVisible();
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(signs(page).first()).toBeVisible();

  await page.reload();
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
  await showMapOf(page, signatureChange, smallChange());
  await markFirstCard(page);
  expect(await violationsIn(page, 'compact')).toEqual([]);

  await button(page, 'Detailed').click();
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
  await showMapOf(page, signatureChange, smallChange());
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
  await showMapOf(page, signatureChange, smallChange());
  await page.route('**/editor/*/*', async (route) => route.fulfill({ json: FileState.outside }));

  const colorOf = (element: Locator, name: string): Promise<string> =>
    element.evaluate((found, key) => getComputedStyle(found).getPropertyValue(key), name);

  await page.locator(SHARED_PARTS.card).first().click();

  const off = await colorOf(markButton(page), 'background-color');

  await markButton(page).click();
  await expect(signs(page).first()).toHaveCSS('outline-style', 'solid');
  expect(await colorOf(markButton(page), 'background-color')).not.toBe(off);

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
    await showMapOf(page, signatureChange, reviewPackage);
    await button(page, 'Open all').click();
    await markFirstCard(page);

    for (const press of ['Detailed', 'Compact', 'Close all']) {
      await button(page, press).click();
      expect({ press, tooLarge: await textsTooLarge(page) }).toEqual({ press, tooLarge: [] });
      expect({ press, bad: await badCounts(page) }).toEqual({ press, bad: [] });
    }

    await page.unrouteAll();
  }
});
