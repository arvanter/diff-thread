import { useEffect, useLayoutEffect, useRef, type MouseEvent, type RefObject } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { SPACE } from '../ui/values.js';
import { SPOT_ID, boxAround } from './code-place.js';
import { giveFocus, openStep } from './panel-state.js';

const TO_SPARE = SPACE.part;

function isWithin(element: Element, top: number, bottom: number): boolean {
  const box = element.getBoundingClientRect();

  return box.top >= top && box.bottom <= bottom;
}

/** Leaves the code at its place. */
function focusOn(element: HTMLElement): void {
  if (!element.hasAttribute('tabindex')) {
    element.tabIndex = -1;
  }

  element.focus({ preventScroll: true });
}

/** The label of the next place of a link starts where this one does, and can be a line longer. */
function isInWindow(element: HTMLElement): boolean {
  return isWithin(element, 0, window.innerHeight - TO_SPARE);
}

function bringIntoWindow(panel: Element): void {
  if (!isWithin(panel, 0, window.innerHeight)) {
    panel.scrollIntoView({ block: 'nearest' });
  }
}

/**
 * On the way back the title can be out of sight, in a window so low that it scrolls with the code.
 * Then the focus goes to where the keys scroll that: the panel, or the code beside a list.
 */
function titleOrPanel(title: HTMLElement, panel: HTMLElement): HTMLElement {
  const box = boxAround(title);
  const { top, bottom } = box.getBoundingClientRect();

  if (isWithin(title, top, bottom)) {
    return title;
  }

  return (box === panel ? null : box.querySelector<HTMLElement>('.panel-body')) ?? panel;
}

/**
 * When the title and the code don't fit the panel together, it shows the place of a link with the
 * bar above it, and otherwise the title. In a window where the title scrolls with the code, both
 * have a place of their own.
 */
function showCode(panel: HTMLElement, { isAtPlace }: { isAtPlace: boolean }): void {
  const body = panel.querySelector('.panel-body');

  if (body?.parentElement && getComputedStyle(body).overflowY === 'auto') {
    const box = boxAround(body.parentElement);

    box.scrollTop = isAtPlace ? box.scrollHeight : 0;
  }
}

interface StepGoal {
  isForSpot: boolean;
  isPageStill: boolean;
}

/** The button stays under the pointer, unless not even the title is in sight then. */
function showList(title: HTMLElement, panel: HTMLElement): void {
  const { top, bottom } = title.getBoundingClientRect();

  focusOn(top < 0 ? panel : title);

  if (bottom > window.innerHeight) {
    title.scrollIntoView({ block: 'nearest' });
  }
}

function showStep(title: HTMLElement, panel: HTMLElement, goal: StepGoal): void {
  const spot = goal.isForSpot ? document.getElementById(SPOT_ID) : null;

  focusOn(spot ?? titleOrPanel(title, panel));

  if (!goal.isPageStill && !isInWindow(spot ?? title)) {
    bringIntoWindow(panel);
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
      if (panel.list === undefined) {
        showStep(titleRef.current, panelRef.current, {
          isForSpot,
          isPageStill: panel.isPageStill === true,
        });
      } else {
        showList(titleRef.current, panelRef.current);
      }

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
