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
