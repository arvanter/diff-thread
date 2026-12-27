/// <reference lib="dom" />
import type { Page } from '@playwright/test';
import { SHARED_PARTS } from '../../../../web/test/helpers/parts.js';

/** How far the map is moved and zoomed. */
export async function moveOf(page: Page): Promise<{ x: number; y: number; zoom: number }> {
  return page.locator(SHARED_PARTS.viewport).evaluate((moving) => {
    const { e: x, f: y, a: zoom } = new DOMMatrixReadOnly(getComputedStyle(moving).transform);

    return { x, y, zoom };
  });
}
