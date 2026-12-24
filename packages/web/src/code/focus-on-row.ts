import { useLayoutEffect, useRef, type RefObject } from 'react';
import { lineOfRow } from './code-place.js';

/** After a press that takes away the pressed button: the focus goes to the code that is there now. */
export function useFocusOnRow(box: RefObject<HTMLElement | null>): (row: number) => void {
  const goal = useRef<number>(undefined);

  useLayoutEffect(() => {
    if (goal.current === undefined) {
      return;
    }

    const found = lineOfRow(goal.current, box.current);

    goal.current = undefined;

    if (found !== null && document.activeElement === document.body) {
      found.tabIndex = -1;
      found.focus({ preventScroll: true });
    }
  });

  return (row) => {
    goal.current = row;
  };
}
