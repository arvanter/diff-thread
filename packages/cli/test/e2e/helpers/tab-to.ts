/// <reference lib="dom" />
import { expect, type Locator, type Page } from '@playwright/test';

/** More than the page has in any of these tests. */
const MOST_STOPS = 100;

/** Presses Tab until the element has the focus, or Shift and Tab when it is before the open one. */
export async function tabTo(page: Page, element: Locator, key = 'Tab'): Promise<void> {
  const hasFocus = (): Promise<boolean> =>
    element.evaluateAll((found) => found.some((each) => each === document.activeElement));

  for (let presses = 0; presses < MOST_STOPS && !(await hasFocus()); presses += 1) {
    await page.keyboard.press(key);
  }

  await expect(element).toBeFocused();
  await expect(element).toHaveCSS('outline-style', 'solid');
  await expect(element).toBeInViewport();
}
