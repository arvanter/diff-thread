import type { Page } from '@playwright/test';
import { SHARED_PARTS } from '../../../../web/test/helpers/parts.js';

export function textsTooLarge(page: Page): Promise<(string | null)[]> {
  const { box, unseenWords } = SHARED_PARTS;

  return page
    .locator(`${box}, ${box} :not(svg, svg *, ${unseenWords})`)
    .evaluateAll((all) =>
      all
        .filter(
          ({ clientHeight, clientWidth, scrollHeight, scrollWidth }) =>
            clientWidth > 0 && (scrollWidth > clientWidth + 2 || scrollHeight > clientHeight + 2),
        )
        .map(({ textContent }) => textContent),
    );
}
