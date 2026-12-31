/// <reference lib="dom" />
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { bigChange } from '../../../web/test/helpers/big-change.js';
import { changeInFolders } from '../../../web/test/helpers/change-in-folders.js';
import { linksBetween } from '../../../web/test/helpers/linked.js';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import { modified, packageOf, story, symbolIn } from '../../../web/test/helpers/review-package.js';
import {
  HIGH,
  button,
  closeChanges,
  litCards,
  mapOf,
  nextFrames,
  openChange,
  panelOf,
  showMapOf,
  statusOf,
  type OpenChange,
} from './helpers/open-change.js';
import { isFocusInSight } from './helpers/focus-in-sight.js';
import { middleOfLine } from './helpers/middle-of-line.js';
import { isOpenedCardInSight } from './helpers/opened-card-in-sight.js';
import { logOf, refuseOthers } from './helpers/page-log.js';
import { tabTo } from './helpers/tab-to.js';
import { textsTooLarge } from './helpers/texts-too-large.js';

/** What the command serves; the tests give the page the data of made-up changes. */
let served: OpenChange;

test.beforeAll(async () => {
  served = await openChange('signature-change');
});

test.afterAll(closeChanges);

const CHECKOUT = 'packages/storefront-application/src/features/checkout/components';

function changeWithLongPaths(): ReviewPackage {
  const [amount, transfer, round] = [
    `${CHECKOUT}/payment-methods/credit-card-form/fields/amountInTheCurrencyOfTheCustomer`,
    `${CHECKOUT}/payment-methods/bank-transfer-form/transferToTheAccountOfTheStorefront`,
    'packages/shared-between-all-of-the-applications-of-the-storefront/roundToWholeCents',
  ] as const;

  return packageOf({
    stories: [amount, transfer, round].map((path) => story(modified(symbolIn(path)))),
    edgeUses: linksBetween(symbolIn)(
      `${amount} > ${round}`,
      `${amount} > ${transfer}`,
      `${transfer} - ${amount}`,
      `${transfer} > ${round}`,
    ),
  });
}

async function showFolders(page: Page, reviewPackage: ReviewPackage): Promise<void> {
  await showMapOf(page, served, reviewPackage);
  await button(page, 'By folder').click();
  await expect(page.locator(SHARED_PARTS.folderBox).first()).toBeVisible();
}

/** Each two that share room on the screen, of the boxes of folders or of what is in one. */
function overlaps(page: Page): Promise<string[]> {
  const { folderBox, warning, folderLink, card } = SHARED_PARTS;

  return page.locator('.stories').evaluate(
    (map, { folderBox, inside }) => {
      const isApart = (one: DOMRect, other: DOMRect): boolean =>
        one.right <= other.left + 1 ||
        other.right <= one.left + 1 ||
        one.bottom <= other.top + 1 ||
        other.bottom <= one.top + 1;
      const overlapsOf = (elements: readonly Element[]): string[] =>
        elements.flatMap((one, index) =>
          elements
            .slice(index + 1)
            .filter((other) => !isApart(one.getBoundingClientRect(), other.getBoundingClientRect()))
            .map((other) => `${one.textContent} and ${other.textContent}`),
        );
      const boxes = Array.from(map.querySelectorAll(folderBox));

      return [
        ...overlapsOf(boxes),
        ...boxes.flatMap((box) => overlapsOf(Array.from(box.querySelectorAll(inside)))),
      ];
    },
    { folderBox, inside: `h2, .story-size, ${warning}, ${folderLink}, ${card}` },
  );
}

test('the map by folder is used with the keyboard alone, and by story all is as it was', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, served, changeInFolders());
  await tabTo(page, button(page, /^Story 2: refund/));
  await page.keyboard.press('Enter');
  await expect(button(page, /^Story 2: refund/)).toHaveAttribute('aria-expanded', 'false');

  await tabTo(page, button(page, 'By folder'), 'Shift+Tab');
  await page.keyboard.press('Space');
  await expect(button(page, 'By folder')).toHaveAttribute('aria-pressed', 'true');

  await tabTo(page, button(page, 'Level down'));
  await page.keyboard.press('Enter');
  await expect(page.getByText('Level 2 of 3')).toBeVisible();
  await expect(button(page, 'Level down')).toBeFocused();

  await tabTo(page, button(page, 'Folder src/pay/form'));
  await page.keyboard.press('Enter');
  await expect(button(page, 'Folder src/pay/form')).toHaveAttribute('aria-expanded', 'false');

  await tabTo(page, button(page, 'Uses src/lib: 2 links'), 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(statusOf(page)).toHaveText(/^2 links from src\/pay to src\/lib: /);
  await expect(litCards(page)).toHaveCount(3);
  await page.keyboard.press('Enter');
  await expect(statusOf(page)).toBeEmpty();

  await tabTo(page, button(page, /^tax(,|$)/), 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(statusOf(page)).toHaveText(/^Path of tax/);
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toHaveText('tax');
  await tabTo(page, panelOf(page).getByRole('button', { name: 'Close' }));
  await page.keyboard.press('Enter');
  await expect(button(page, /^tax(,|$)/)).toBeFocused();

  await tabTo(page, button(page, 'By folder'), 'Shift+Tab');
  await page.keyboard.press('Space');
  await expect(button(page, /^Story 1: pay/)).toHaveAttribute('aria-expanded', 'true');
  await expect(button(page, /^Story 2: refund/)).toHaveAttribute('aria-expanded', 'false');
  await expect(statusOf(page)).toHaveText(/^Path of tax/);
});

test('code opened from its second story has its one card by folder, which gets the focus back', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, served, changeInFolders());
  await page.locator(SHARED_PARTS.box).nth(1).getByRole('button', { name: /^log/ }).click();
  await expect(panelOf(page)).toBeVisible();
  await button(page, 'By folder').click();

  const card = button(page, /^log/).and(page.locator(SHARED_PARTS.card));

  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('aria-current', 'true');
  await panelOf(page).getByRole('button', { name: 'Close' }).click();
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
});

test('the card whose code is open stays in sight when the map gets smaller', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showFolders(page, changeInFolders());

  const card = button(page, /^tax/).and(page.locator(SHARED_PARTS.card));

  await card.click();
  await expect(panelOf(page)).toBeVisible();
  await expect(card).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1000, height: 640 });
  await expect.poll(() => isOpenedCardInSight(page)).toBe(true);
});

test('what has the focus comes into sight, on a small map too', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 620 });
  await showFolders(page, changeInFolders());
  await mapOf(page).focus();

  const stops = page.locator(`${SHARED_PARTS.folderBox} button`);

  for (let count = await stops.count(); count > 0; count -= 1) {
    await page.keyboard.press('Tab');

    const focused = page.locator(`${SHARED_PARTS.folderBox} button:focus`);

    await expect(focused).toHaveCSS('outline-style', 'solid');
    await expect
      .poll(() => isFocusInSight(page), (await focused.getAttribute('aria-label')) ?? '')
      .toBe(true);
  }
});

for (const { name, change } of [
  { name: 'three levels', change: changeInFolders },
  { name: 'long paths', change: changeWithLongPaths },
  { name: '135 changed pieces', change: bigChange },
]) {
  test(`no box, card or text overlaps or is cut off: ${name}`, async ({ page }) => {
    await page.setViewportSize(HIGH);
    await showFolders(page, change());

    const levels = Number(/\d+$/u.exec(await page.getByText(/^Level 1 of/).innerText())?.[0]);

    for (let level = 1; level <= levels; level += 1) {
      await expect(page.getByText(`Level ${String(level)} of ${String(levels)}`)).toBeVisible();

      for (const press of ['Open all', 'Detailed', 'Compact', 'Close all']) {
        await button(page, press).click();
        await nextFrames(page);

        expect({ level, press, overlaps: await overlaps(page) }).toEqual({
          level,
          press,
          overlaps: [],
        });
        expect(await textsTooLarge(page)).toEqual([]);
      }

      if (level < levels) {
        await button(page, 'Level down').click();
      }
    }

    expect(levels).toBeGreaterThan(0);
  });
}

test('a line between two folders is followed with a press on it, and a lit one opens its code', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showFolders(page, changeInFolders());

  const counted = page.locator('.stories > .story-lines .pressable-line');
  const { x, y } = await middleOfLine(counted.first());

  await page.mouse.click(x, y);
  await expect(statusOf(page)).toHaveText(/^2 links from src\/lib to src\/money: /);

  const lit = page.locator('.path-on-top .pressable-line');

  await expect(lit).toHaveCount(2);

  const middle = await middleOfLine(lit.first());

  await page.mouse.click(middle.x, middle.y);
  await expect(statusOf(page)).toHaveText(/^log references (book|tax): /);
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toHaveText('log');
});

test('between closed folders the lit line goes behind the boxes, and is as strong as others', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showFolders(page, changeInFolders());
  await button(page, 'Close all').click();
  await button(page, 'Uses src/lib: 2 links').click();

  const behind = page.locator('.stories > .path-svg:not(.path-on-top) .line');

  await expect(behind).toHaveCount(1);
  await expect(behind).toHaveCSS('opacity', '1');
  await expect(page.locator('.path-on-top .line')).toHaveCount(0);
  await expect(page.locator(`${SHARED_PARTS.folderBox}[data-is-on-path="true"]`)).toHaveCount(2);
  expect(
    await behind.evaluate((line, folderBox) => {
      const box = document.querySelector(folderBox);

      return box === null
        ? undefined
        : line.compareDocumentPosition(box) === Node.DOCUMENT_POSITION_FOLLOWING;
    }, SHARED_PARTS.folderBox),
  ).toBe(true);
});

test('the zoom buttons are in the window, by story and by folder, however wide that is', async ({
  page,
}) => {
  await showMapOf(page, served, changeInFolders());

  for (const width of [1320, 1050, 1024, 960, 900]) {
    await page.setViewportSize({ width, height: 900 });

    for (const isByFolder of [true, false]) {
      await button(page, 'By folder').click();
      await expect(page.locator(SHARED_PARTS.folderBox)).toHaveCount(isByFolder ? 3 : 0);

      const zoom = await button(page, 'Whole map').boundingBox();

      expect({ width, isByFolder, isIn: (zoom?.y ?? NaN) + (zoom?.height ?? NaN) <= 900 }).toEqual({
        width,
        isByFolder,
        isIn: true,
      });
    }
  }
});

test('forced colors tell apart the row that is picked and the folders on its path', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await showFolders(page, changeInFolders());
  await button(page, 'Close all').click();

  const [picked, other] = [
    button(page, 'Uses src/lib: 2 links'),
    button(page, 'Used src/money: 1 old link'),
  ];
  const lookOf = async (row: Locator): Promise<string> =>
    row.evaluate((element) => getComputedStyle(element).backgroundColor);

  expect(await lookOf(picked)).toBe(await lookOf(other));
  await picked.click();
  await page.mouse.move(0, 0);
  expect(await lookOf(picked)).not.toBe(await lookOf(other));
  await expect(page.locator(`${SHARED_PARTS.folderBox}[data-is-on-path="true"]`).first()).toHaveCSS(
    'border-top-width',
    '3px',
  );
  await expect(page.locator(`${SHARED_PARTS.folderBox}[data-is-on-path="false"]`)).toHaveCSS(
    'border-top-width',
    '1px',
  );
});

test('the map by folder is accessible and offline in every state, in light and dark', async ({
  page,
}) => {
  const { messages, requests } = logOf(page);

  await refuseOthers(page, served.address);

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await showMapOf(page, served, changeInFolders());
    await page.reload();

    for (const press of [
      'By folder',
      'Detailed',
      'Level down',
      /^Gap \(/,
      'Close all',
      'Uses src/lib: 2 links',
      'Open all',
      /^refund/,
    ]) {
      await button(page, press).first().click();

      const { violations } = await new AxeBuilder({ page }).analyze();

      expect({
        colorScheme,
        press,
        violations: violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
      }).toEqual({ colorScheme, press, violations: [] });
    }
  }

  expect(requests.filter((url) => !url.startsWith(served.address))).toEqual([]);
  expect(messages).toEqual([]);
});
