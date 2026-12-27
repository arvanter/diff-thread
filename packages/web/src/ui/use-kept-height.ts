import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Keeps an element as high as it has been, for as long as it is as wide: at the end of the page,
 * one that gets shorter moves all that is above it.
 */
export function useKeptHeight(): RefObject<HTMLElement | null> {
  const elementRef = useRef<HTMLElement>(null);
  const widthRef = useRef(0);

  useLayoutEffect(() => {
    const element = elementRef.current;

    if (element === null) {
      return;
    }

    if (element.offsetWidth !== widthRef.current) {
      widthRef.current = element.offsetWidth;
      element.style.minHeight = '';
    }

    element.style.minHeight = `${String(element.getBoundingClientRect().height)}px`;
  });

  return elementRef;
}
