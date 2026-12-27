import { vi } from 'vitest';
import { standInForReaderWishes } from './reader-wishes.js';

/**
 * jsdom has no `ResizeObserver`. Nothing changes size there, so this one never calls back. Each test
 * that opens the page needs it, and with it an answer to what the reader asked their system for.
 */
export function standInForResizeObserver(): void {
  standInForReaderWishes();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
}
