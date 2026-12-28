/// <reference lib="dom" />
import type { Locator, Page } from '@playwright/test';

/** As the browser writes it, such as that of `Highlight` or of `var(--path)`. */
export async function colorNamed(page: Page, name: string): Promise<string> {
  return page.evaluate((color) => {
    const probe = document.body.appendChild(document.createElement('span'));

    probe.style.color = color;

    const { color: found } = getComputedStyle(probe);

    probe.remove();

    return found;
  }, name);
}

/** Of an element with all that is around it. */
export async function strengthOf(element: Locator): Promise<number> {
  return element.evaluate((found) => {
    const strengthFrom = (each: Element | null): number =>
      each === null ? 1 : Number(getComputedStyle(each).opacity) * strengthFrom(each.parentElement);

    return strengthFrom(found);
  });
}
