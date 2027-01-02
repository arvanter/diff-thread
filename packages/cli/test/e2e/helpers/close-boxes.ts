import type { Page } from '@playwright/test';
import { SHARED_PARTS } from '../../../../web/test/helpers/parts.js';
import { button, MapName } from './open-change.js';

/**
 * Closes the boxes that a small change starts with, for what a test asks of closed ones. Then it
 * leaves the map and comes back, so that nothing of the page remembers them.
 */
export async function closeBoxes(page: Page): Promise<void> {
  const signs = page.locator(SHARED_PARTS.group).getByRole('button', { name: /^Close / });

  if ((await signs.count()) === 0) {
    return;
  }

  while ((await signs.count()) > 0) {
    await signs.first().press('Enter');
  }

  await button(page, 'Whole map').click();
  await page.getByRole('link', { name: /^Overview/ }).click();
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await page.locator(SHARED_PARTS.group).first().waitFor();
}

/** For a list of presses, of which one shows the boxes. */
export async function closeBoxesAfter(page: Page, press: string | RegExp): Promise<void> {
  if (press === MapName.files) {
    await closeBoxes(page);
  }
}
