import type { Page } from '@playwright/test';

export function textsTooLarge(page: Page): Promise<(string | null)[]> {
  return page
    .locator('.story-box, .story-box :not(svg, svg *, .visually-hidden)')
    .evaluateAll((all) =>
      all
        .filter(
          ({ clientHeight, clientWidth, scrollHeight, scrollWidth }) =>
            clientWidth > 0 && (scrollWidth > clientWidth + 2 || scrollHeight > clientHeight + 2),
        )
        .map(({ textContent }) => textContent),
    );
}
