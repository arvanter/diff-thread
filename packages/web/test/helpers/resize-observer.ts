import { vi } from 'vitest';

/** jsdom has no `ResizeObserver`. Nothing changes size there, so this one never calls back. */
export function standInForResizeObserver(): void {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
}
