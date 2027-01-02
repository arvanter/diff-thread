import type { RefObject } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { openStep } from '../code/panel-state.js';
import { MapKind, keepInSight, showGroups } from './map-state.js';

export type GoBackToFiles = (pressed: Element) => void;

/** With the card of the open code in sight. “View” takes the focus over from what was pressed. */
export function useGoBackToFiles(
  { change, panel, placesRef }: Pick<PageMemory, 'change' | 'panel' | 'placesRef'>,
  isFocusDueRef: RefObject<boolean>,
): GoBackToFiles {
  return (pressed) => {
    isFocusDueRef.current = pressed === document.activeElement;

    change((before) => {
      const state = showGroups(before);

      return placesRef.current.has(MapKind.group)
        ? keepInSight(state, openStep(panel)?.card)
        : state;
    });
  };
}
