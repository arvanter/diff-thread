import type { KeyboardEvent, MouseEvent } from 'react';

/** The second press of a double click, which would undo what the first one did. */
export function isSecondPress({ detail }: Pick<MouseEvent, 'detail'>): boolean {
  return detail > 1;
}

/** For a button to press again and again: only the second press of a quick series belongs to a double click. */
export function endsDoubleClick({ detail }: Pick<MouseEvent, 'detail'>): boolean {
  return detail === 2;
}

/** Where the first press moved the map, the second one is over something else. */
export function keepFocusOnSecondPress(event: MouseEvent): void {
  if (isSecondPress(event)) {
    event.preventDefault();
  }
}

/** A browser presses a button again and again while this key is held. */
export function pressOnceWhileHeld(event: KeyboardEvent): void {
  if (event.repeat && event.key === 'Enter') {
    event.preventDefault();
  }
}
