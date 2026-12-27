/// <reference lib="dom" />
import type { Page } from '@playwright/test';

/** Whether nothing hides the stop of the map that has the focus, or the end of the line that has it. */
export function isFocusInSight(page: Page): Promise<boolean> {
  return page.locator(':focus').evaluate((focused) => {
    if (focused.parentElement?.role === 'toolbar') {
      const { x, y } = focused.getBoundingClientRect();
      const there = document.elementFromPoint(x, y);

      return (
        Boolean(there?.closest('[role="application"]')) &&
        document.querySelector('[data-stands-out="focus"]') !== null
      );
    }

    const shown = focused.querySelector('h2 .name-line') ?? focused;
    const { left, right, top, bottom } = shown.getBoundingClientRect();
    const corners = [left + 8, right - 8].flatMap((x) => [top + 8, bottom - 8].map((y) => [x, y]));

    return corners.every(([x = 0, y = 0]) => focused.contains(document.elementFromPoint(x, y)));
  });
}
