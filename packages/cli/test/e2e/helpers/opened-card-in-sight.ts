import type { Page } from '@playwright/test';
import { boxOf, mapOf } from './open-change.js';

/** Whether all of the card whose code is open is in the window of the map. */
export async function isOpenedCardInSight(page: Page): Promise<boolean> {
  const card = await boxOf(page.locator('.card[aria-current="true"]'));
  const map = await boxOf(mapOf(page));

  return (
    card.x >= map.x &&
    card.y >= map.y &&
    card.x + card.width <= map.x + map.width &&
    card.y + card.height <= map.y + map.height
  );
}
