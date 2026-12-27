import { act } from '@testing-library/react';

/** What a reader can ask their system for, as a style asks for it. */
export const ReaderWish = {
  lessMotion: '(prefers-reduced-motion: reduce)',
  highContrast: '(forced-colors: active)',
} as const;

export type ReaderWish = (typeof ReaderWish)[keyof typeof ReaderWish];

let wishes: readonly ReaderWish[] | undefined;
const listeners = new Set<() => void>();

const askedFor = (query: string): boolean => {
  const all: readonly string[] = Object.values(ReaderWish);
  const parts = query.split(', ');

  if (!parts.every((part) => all.includes(part))) {
    throw new Error(`The stand-in for the browser doesn't know ${query}.`);
  }

  return wishes?.some((wish) => parts.includes(wish)) === true;
};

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

  act(() => {
    listeners.forEach((listener) => {
      listener();
    });
  });
}

/** jsdom can't be asked. So that nothing moves in a test that doesn't say so, it asks for less motion. */
export function standInForReaderWishes(): void {
  if (wishes === undefined) {
    readerWishes(ReaderWish.lessMotion);
  }
}
