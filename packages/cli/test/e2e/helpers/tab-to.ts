/// <reference lib="dom" />
import { expect, type Locator, type Page } from '@playwright/test';
import { SHARED_PARTS } from '../../../../web/test/helpers/parts.js';

/** More than the page has in any of these tests. */
const MOST_STOPS = 100;

/**
 * Presses Tab until the element has the focus, or Shift and Tab when it is before the open one. The
 * button in the title of a box of files has its frame around the whole box, and the unseen one of a
 * line has it along that line.
 */
export async function tabTo(page: Page, element: Locator, key = 'Tab'): Promise<void> {
  const hasFocus = (): Promise<boolean> =>
    element.evaluateAll((found) => found.some((each) => each === document.activeElement));

  for (let presses = 0; presses < MOST_STOPS && !(await hasFocus()); presses += 1) {
    await page.keyboard.press(key);
  }

  await expect(element).toBeFocused();

  if ((await element.locator('xpath=parent::*[@role="toolbar"]').count()) > 0) {
    await expect(page.locator(SHARED_PARTS.lineWithFocus)).toHaveCount(1);

    return;
  }

  const isTitle = (await element.getAttribute('data-picks-box')) !== null;
  const framed = isTitle ? element.locator('xpath=ancestor::*[@data-kind="group"]') : element;

  await expect(framed).toHaveCSS('outline-style', 'solid');
  await expect(element).toBeInViewport();
}
