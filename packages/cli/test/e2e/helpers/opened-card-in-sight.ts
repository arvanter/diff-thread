import type { Page } from '@playwright/test';
import { SHARED_PARTS } from '../../../../web/test/helpers/parts.js';
import { boxOf, mapOf, nextFrames } from './open-change.js';

/** Whether all of the card whose code is open is in the window of the map. */
export async function isOpenedCardInSight(page: Page): Promise<boolean> {
  await nextFrames(page);

  const card = await boxOf(page.locator(`${SHARED_PARTS.card}[aria-current="true"]`));
  const map = await boxOf(mapOf(page));

  return (
    card.x >= map.x &&
    card.y >= map.y &&
    card.x + card.width <= map.x + map.width &&
    card.y + card.height <= map.y + map.height
  );
}
