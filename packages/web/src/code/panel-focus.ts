import { useEffect, useLayoutEffect, useRef, type MouseEvent, type RefObject } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { SPOT_ID, boxAround } from './code-place.js';
import { giveFocus, openStep } from './panel-state.js';

function isWithin(element: Element, top: number, bottom: number): boolean {
  const box = element.getBoundingClientRect();

  return box.top >= top && box.bottom <= bottom;
}

/** Leaves the code at its place, and moves the page only when part of the panel is out of the window. */
function focusOn(element: HTMLElement, panel: Element): void {
  element.tabIndex = -1;
  element.focus({ preventScroll: true });

  if (!isWithin(panel, 0, window.innerHeight)) {
    panel.scrollIntoView({ block: 'nearest' });
  }
}

/** On the way back the title can be out of sight, in a window so low that all of the panel scrolls. */
function titleOrPanel(title: HTMLElement, panel: HTMLElement): HTMLElement {
  const { top, bottom } = boxAround(title).getBoundingClientRect();

  return isWithin(title, top, bottom) ? title : panel;
}

/**
 * When the title and the code don't fit the panel together, it shows the place of a link with the
 * bar above it, and otherwise the title. In a window where all of the panel scrolls, that has a
 * place of its own.
 */
function showCode(panel: HTMLElement, { isAtPlace }: { isAtPlace: boolean }): void {
  const body = panel.querySelector('.panel-body');

  if (body?.parentElement && getComputedStyle(body).overflowY === 'auto') {
    const box = boxAround(body.parentElement);

    box.scrollTop = isAtPlace ? box.scrollHeight : 0;
  }
}

interface PanelFocus {
  panelRef: RefObject<HTMLElement | null>;
  titleRef: RefObject<HTMLHeadingElement | null>;
}

/** Gives the focus to what opens: the place it is opened for, but on the way back only its title. */
export function usePanelFocus({
  panel,
  changePanel,
}: Pick<PageMemory, 'panel' | 'changePanel'>): PanelFocus {
  const panelRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const step = openStep(panel);
  const isForSpot = step?.spot !== undefined && step.placeRef.current === undefined;
  const { code, link, spot } = step ?? {};

  useLayoutEffect(() => {
    if (panelRef.current !== null) {
      showCode(panelRef.current, { isAtPlace: link !== undefined && spot !== undefined });
    }
  }, [code, link, spot]);

  useEffect(() => {
    if (panel.isFocusDue && panelRef.current !== null && titleRef.current !== null) {
      const spot = isForSpot ? document.getElementById(SPOT_ID) : null;

      focusOn(spot ?? titleOrPanel(titleRef.current, panelRef.current), panelRef.current);
      changePanel(giveFocus);
    }
  }, [panel.isFocusDue, step]);

  return { panelRef, titleRef };
}

/** What to do before a click: the second one of a double click on a card isn't meant for the panel. */
export function useOwnClicks(): (event: MouseEvent) => void {
  const isClickedRef = useRef(false);

  return (event) => {
    if (event.detail === 1) {
      isClickedRef.current = true;
    } else if (event.detail > 1 && !isClickedRef.current) {
      event.stopPropagation();
    }
  };
}
