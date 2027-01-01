import { within } from '@testing-library/react';

export function textOf(element: Element): string {
  return element.textContent.replace(/\s+/g, ' ').trim();
}

/** The part of the page a heading or a summary with this text opens. */
export function partNamed(title: string | RegExp): HTMLElement {
  const page = within(document.body);
  const named =
    page.queryByRole('heading', { name: title }) ??
    page
      .getAllByRole('group')
      .map((group) => group.querySelector('summary'))
      .find((summary) => summary !== null && matches(textOf(summary), title));
  const part = named?.closest('details, section');

  if (!(part instanceof HTMLElement)) {
    throw new Error(`no part of the page is named ${String(title)}`);
  }

  return part;
}

function matches(text: string, title: string | RegExp): boolean {
  return typeof title === 'string' ? text === title : title.test(text);
}

/** The items of a part's lists, without the items of a list inside an item. */
export function itemsOf(part: HTMLElement): string[] {
  const items = within(part).getAllByRole('listitem', { hidden: true });

  return items
    .filter((item) => !items.some((other) => other !== item && other.contains(item)))
    .map(textOf);
}

/** As a screen reader hears it, without the words that only keep room. */
export function nameOfButton(button: HTMLElement): string {
  const heard = button.cloneNode(true) as HTMLElement;

  heard.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => {
    hidden.remove();
  });

  return button.getAttribute('aria-label') ?? textOf(heard);
}
