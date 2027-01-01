/// <reference lib="dom" />
import type { Page } from '@playwright/test';
import { SHARED_PARTS } from '../../../../web/test/helpers/parts.js';

/**
 * Whether nothing hides the stop of the map that has the focus, or the end of the line that has it.
 * Of a title that can be wider than the window it is the name. The check box of a card lies over it.
 */
export function isFocusInSight(page: Page): Promise<boolean> {
  return page.locator(':focus').evaluate((focused, { lineWithFocus, fileTitle, checkBox }) => {
    if (focused.parentElement?.role === 'toolbar') {
      const { x, y } = focused.getBoundingClientRect();
      const there = document.elementFromPoint(x, y);
      const line = document.querySelector<SVGPathElement>(`${lineWithFocus} > g > path`);
      const matrix = line?.getScreenCTM();

      if (!line || !matrix || !there?.closest('[role="application"]')) {
        return false;
      }

      const distances = [0, line.getTotalLength()].map((along) => {
        const end = line.getPointAtLength(along).matrixTransform(matrix);

        return Math.hypot(end.x - x, end.y - y) / matrix.a;
      });

      return Math.min(...distances) < 12;
    }

    const name = focused.matches(fileTitle)
      ? focused.firstElementChild
      : focused.querySelector('h2 .name-line');
    const shown = name ?? focused;
    const { left, right, top, bottom } = shown.getBoundingClientRect();
    const corners = [left + 8, right - 8].flatMap((x) => [top + 8, bottom - 8].map((y) => [x, y]));

    const over = document.querySelector(`:focus + ${checkBox}`);

    return corners.every(([x = 0, y = 0]) => {
      const there = document.elementFromPoint(x, y);

      return [focused, over].some((each) => there !== null && each?.contains(there));
    });
  }, SHARED_PARTS);
}
