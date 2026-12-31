import { shareOf } from './curve.js';
import { LINES_ARE_GONE, LINES_COME_BACK, NEW_LOOK_IS_THERE } from './pieces.js';

/** How much of an element is seen between two parts of the way. */
export interface Fade {
  element: HTMLElement;
  from: number;
  to: number;
  begin: number;
  end: number;
}

export function seenOf({ from, to, begin, end }: Fade, way: number): number {
  return from + (to - from) * shareOf(way, begin, end);
}

export function showFade(fade: Fade, way: number): void {
  fade.element.style.opacity = String(seenOf(fade, way));
}

export const comesIn = (element: HTMLElement): Fade => ({
  ...{ element, from: 0, to: 1 },
  ...{ begin: 0, end: NEW_LOOK_IS_THERE },
});

export const comesBack = (element: HTMLElement): Fade => ({
  ...{ element, from: 0, to: 1 },
  ...{ begin: LINES_COME_BACK, end: 1 },
});

export const goesOut = (element: HTMLElement, from = 1): Fade => ({
  ...{ element, from, to: 0 },
  ...{ begin: 0, end: LINES_ARE_GONE },
});

/** Stays until something else covers it, so that the map is never seen through it. */
export const isCovered = (element: HTMLElement, from = 1): Fade => ({
  ...{ element, from, to: 0 },
  ...{ begin: NEW_LOOK_IS_THERE, end: LINES_COME_BACK },
});
