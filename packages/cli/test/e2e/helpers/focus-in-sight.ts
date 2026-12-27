/// <reference lib="dom" />
import type { Page } from '@playwright/test';
import { SHARED_PARTS } from '../../../../web/test/helpers/parts.js';

/** Whether nothing hides the stop of the map that has the focus, or the name in the title of a box. */
export function isFocusInSight(page: Page): Promise<boolean> {
  return page.locator(':focus').evaluate((focused, { group, groupName }) => {
    const shown = focused.matches(group)
      ? focused.querySelector(groupName)
      : (focused.querySelector('h2 .name-line') ?? focused);

    if (shown === null) {
      throw new Error('The box with the focus has no name.');
    }

    const { left, right, top, bottom } = shown.getBoundingClientRect();
    const corners = [left + 8, right - 8].flatMap((x) => [top + 8, bottom - 8].map((y) => [x, y]));

    return corners.every(([x = 0, y = 0]) => focused.contains(document.elementFromPoint(x, y)));
  }, SHARED_PARTS);
}
