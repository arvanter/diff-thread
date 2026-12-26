/// <reference lib="dom" />
import type { Page } from '@playwright/test';
import { SHARED_PARTS } from '../../../../web/test/helpers/parts.js';

const PRESSED_OR_TITLE = 'button, a, summary, h1, h2, h3, h4';

/** The map scrolls and zooms, so it is asked about in another way. A tick says nothing alone. */
const ELSEWHERE = `[role="application"], [aria-hidden="true"], ${SHARED_PARTS.unseenWords}`;

/** Words that leave a frame or the window without a tooltip, things that cover each other, and a page that is too wide. */
export function cutOrCovered(page: Page): Promise<string[]> {
  return page.evaluate(
    ({ pressedOrTitle, elsewhere }) => {
      interface Thing {
        element: Element;
        place: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;
      }

      const isShown = (element: Element): boolean =>
        element.closest(elsewhere) === null && element.checkVisibility();

      const named = ({ element }: Thing): string =>
        `“${(element.getAttribute('aria-label') ?? element.textContent).slice(0, 60)}”`;

      const hides = (element: Element): boolean =>
        getComputedStyle(element).overflowX !== 'visible' && element !== document.body;

      const around = (element: Element): Element[] =>
        element.parentElement === null
          ? [element]
          : [element, ...around(element.parentElement)].filter((each) => each !== document.body);

      const seenPart = (element: Element): Thing['place'] => {
        const edges = [element, ...around(element).filter(hides)].map((each) =>
          each.getBoundingClientRect(),
        );

        return {
          left: Math.max(...edges.map(({ left }) => left)),
          right: Math.min(...edges.map(({ right }) => right)),
          top: Math.max(...edges.map(({ top }) => top)),
          bottom: Math.min(...edges.map(({ bottom }) => bottom)),
        };
      };

      const wordsIn = (element: Element): Thing[] =>
        Array.from(element.childNodes)
          .filter((node) => node instanceof Text && node.data.trim() !== '')
          .flatMap((node) => {
            const words = document.createRange();

            words.selectNodeContents(node);

            return Array.from(words.getClientRects(), (place) => ({ element, place }));
          });

      const edgesOf = (frames: Element[]): DOMRect[] =>
        frames.map((frame) => frame.getBoundingClientRect());

      const isCut = ({ element, place }: Thing): boolean => {
        const frames = around(element).filter(
          (each) => hides(each) || parseFloat(getComputedStyle(each).borderLeftWidth) > 0,
        );
        const scrolling = frames.findIndex((frame) =>
          ['auto', 'scroll'].includes(getComputedStyle(frame).overflowY),
        );
        const isWider = edgesOf([...frames, document.documentElement]).some(
          ({ left, right }) => place.left < left - 1 || place.right > right + 1,
        );
        const isHigher = edgesOf(scrolling === -1 ? frames : frames.slice(0, scrolling)).some(
          ({ top, bottom }) => place.top < top - 1 || place.bottom > bottom + 1,
        );

        return (isWider || isHigher) && element.closest('[title]') === null;
      };

      const shared = ({ place }: Thing, { place: other }: Thing): number =>
        Math.min(
          Math.min(place.right, other.right) - Math.max(place.left, other.left),
          Math.min(place.bottom, other.bottom) - Math.max(place.top, other.top),
        );

      const shown = Array.from(document.body.querySelectorAll('*')).filter(isShown);

      const things: Thing[] = shown
        .filter((element) => element.matches(pressedOrTitle))
        .map((element) => ({ element, place: seenPart(element) }));

      const { scrollWidth, clientWidth } = document.documentElement;

      return [
        ...(scrollWidth > clientWidth ? ['the page is wider than the window'] : []),
        ...shown
          .flatMap(wordsIn)
          .filter(isCut)
          .map((words) => `${named(words)} leaves its place`),
        ...things.flatMap((thing, index) =>
          things
            .slice(index + 1)
            .filter(({ element }) => !thing.element.contains(element))
            .filter((other) => shared(thing, other) > 1)
            .map((other) => `${named(thing)} and ${named(other)} cover each other`),
        ),
      ];
    },
    { pressedOrTitle: PRESSED_OR_TITLE, elsewhere: ELSEWHERE },
  );
}
