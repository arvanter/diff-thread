import type { MouseEvent } from 'react';

/** The second press of a double click, which would undo what the first one did. */
export function isSecondPress({ detail }: Pick<MouseEvent, 'detail'>): boolean {
  return detail > 1;
}

/** Where the first press moved the map, the second one is over something else. */
export function keepFocusOnSecondPress(event: MouseEvent): void {
  if (isSecondPress(event)) {
    event.preventDefault();
  }
}
