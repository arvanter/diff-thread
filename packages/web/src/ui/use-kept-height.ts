import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Keeps an element as high as it has been, for as long as it is as wide: one that gets shorter
 * moves all that is below it, or at the end of the page all that is above it.
 * One above others also has its new height as soon as the window has another width.
 */
export function useKeptHeight<Kept extends HTMLElement>(
  isAboveOthers = false,
): RefObject<Kept | null> {
  const elementRef = useRef<Kept>(null);
  const widthRef = useRef(0);

  const keep = (): void => {
    const element = elementRef.current;

    if (element === null) {
      return;
    }

    if (element.offsetWidth !== widthRef.current) {
      widthRef.current = element.offsetWidth;
      element.style.minHeight = '';
    }

    const { height, minHeight } = getComputedStyle(element);

    if (height !== minHeight) {
      element.style.minHeight = height;
    }
  };

  useLayoutEffect(keep);
  useEffect(() => {
    if (!isAboveOthers) {
      return undefined;
    }

    window.addEventListener('resize', keep);

    return () => {
      window.removeEventListener('resize', keep);
    };
  }, []);

  return elementRef;
}
