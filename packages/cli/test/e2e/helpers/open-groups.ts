import { expect, type Page } from '@playwright/test';

/** Opens every group of a list by keyboard, and says how many there are. */
export async function openGroups(page: Page): Promise<number> {
  const groups = page.locator('summary');
  const count = await groups.count();

  for (let index = 0; index < count; index += 1) {
    await groups.nth(index).press('Enter');
  }

  await expect(page.locator('details:not([open])')).toHaveCount(0);

  return count;
}

/** Opens all that the list of a section can open. */
export async function openAllIn(page: Page, link: RegExp): Promise<void> {
  await page.getByRole('link', { name: link }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

  await openGroups(page);

  const entries = page.locator('main button[aria-expanded]');

  for (let index = 0; index < (await entries.count()); index += 1) {
    await entries.nth(index).click();
  }

  await expect(page.locator('main [aria-expanded="false"]')).toHaveCount(0);
}
