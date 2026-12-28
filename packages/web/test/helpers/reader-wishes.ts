import { act } from '@testing-library/react';

/** What a reader can ask their system for, as a style asks for it. */
export const ReaderWish = {
  lessMotion: '(prefers-reduced-motion: reduce)',
  highContrast: '(forced-colors: active)',
} as const;

export type ReaderWish = (typeof ReaderWish)[keyof typeof ReaderWish];

const NARROW = '(max-width: 879px)';

let wishes: readonly ReaderWish[] | undefined;
let isNarrow = false;
const listeners = new Set<() => void>();

const askedFor = (query: string): boolean => {
  if (query === NARROW) {
    return isNarrow;
  }

  const all: readonly string[] = Object.values(ReaderWish);
  const parts = query.split(', ');

  if (!parts.every((part) => all.includes(part))) {
    throw new Error(`The stand-in for the browser doesn't know ${query}.`);
  }

  return wishes?.some((wish) => parts.includes(wish)) === true;
};

function tellListeners(): void {
  act(() => {
    listeners.forEach((listener) => {
      listener();
    });
  });
}

/** Of all that the page asks the browser for, in place of what a test said before. */
export function readerWishes(...next: readonly ReaderWish[]): void {
  wishes = next;

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      get matches() {
        return askedFor(query);
      },
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    }),
  });

  tellListeners();
}

/** Under 880 pixels wide, or wider again. */
export function narrowWindow(next: boolean): void {
  isNarrow = next;
  tellListeners();
}

/** jsdom can't be asked. So that nothing moves in a test that doesn't say so, it asks for less motion. */
export function standInForReaderWishes(): void {
  if (wishes === undefined) {
    readerWishes(ReaderWish.lessMotion);
  }
}
